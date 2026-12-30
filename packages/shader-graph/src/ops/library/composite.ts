import type { LibraryOp } from '../types';
import type { GraphBuilder } from './builder';
import { library, port } from './builder';

export const BLEND_MODES = [
  'normal',
  'multiply',
  'screen',
  'overlay',
  'darken',
  'lighten',
  'colorDodge',
  'colorBurn',
  'hardLight',
  'softLight',
  'difference',
  'exclusion',
  'add',
  'subtract',
] as const;

const EPSILON = 0.000001;

const screen = (b: GraphBuilder, cb: string, cs: string) =>
  b.add('sub', { a: b.add('add', { a: cb, b: cs }), b: b.add('mul', { a: cb, b: cs }) });

const hardLight = (b: GraphBuilder, cb: string, cs: string) => {
  const twice = b.add('mul', { a: cs, b: 2 });
  return b.add('select', {
    cond: b.add('compare', { a: cs, b: 0.5, mode: 'le' }),
    a: b.add('mul', { a: cb, b: twice }),
    b: screen(b, cb, b.add('sub', { a: twice, b: 1 })),
  });
};

const blendFunction = (b: GraphBuilder, mode: string, cb: string, cs: string): string => {
  switch (mode) {
    case 'multiply':
      return b.add('mul', { a: cb, b: cs });
    case 'screen':
      return screen(b, cb, cs);
    case 'overlay':
      return hardLight(b, cs, cb);
    case 'darken':
      return b.add('min', { a: cb, b: cs });
    case 'lighten':
      return b.add('max', { a: cb, b: cs });
    case 'colorDodge': {
      const ratio = b.add('min', {
        a: 1,
        b: b.add('div', {
          a: cb,
          b: b.add('max', { a: b.add('sub', { a: 1, b: cs }), b: EPSILON }),
        }),
      });
      const full = b.add('select', {
        cond: b.add('compare', { a: cs, b: 1, mode: 'ge' }),
        a: 1,
        b: ratio,
      });
      return b.add('select', {
        cond: b.add('compare', { a: cb, b: 0, mode: 'le' }),
        a: 0,
        b: full,
      });
    }
    case 'colorBurn': {
      const ratio = b.add('sub', {
        a: 1,
        b: b.add('min', {
          a: 1,
          b: b.add('div', {
            a: b.add('sub', { a: 1, b: cb }),
            b: b.add('max', { a: cs, b: EPSILON }),
          }),
        }),
      });
      const none = b.add('select', {
        cond: b.add('compare', { a: cs, b: 0, mode: 'le' }),
        a: 0,
        b: ratio,
      });
      return b.add('select', {
        cond: b.add('compare', { a: cb, b: 1, mode: 'ge' }),
        a: 1,
        b: none,
      });
    }
    case 'hardLight':
      return hardLight(b, cb, cs);
    case 'softLight': {
      const low = b.add('mul', {
        a: b.add('mul', { a: b.add('add', { a: b.add('mul', { a: cb, b: 16 }), b: -12 }), b: cb }),
        b: cb,
      });
      const d = b.add('select', {
        cond: b.add('compare', { a: cb, b: 0.25, mode: 'le' }),
        a: b.add('add', { a: low, b: b.add('mul', { a: cb, b: 4 }) }),
        b: b.add('sqrt', { x: cb }),
      });
      const twice = b.add('sub', { a: b.add('mul', { a: cs, b: 2 }), b: 1 });
      const darker = b.add('add', {
        a: cb,
        b: b.add('mul', { a: twice, b: b.add('mul', { a: cb, b: b.add('sub', { a: 1, b: cb }) }) }),
      });
      const lighter = b.add('add', {
        a: cb,
        b: b.add('mul', { a: twice, b: b.add('sub', { a: d, b: cb }) }),
      });
      return b.add('select', {
        cond: b.add('compare', { a: cs, b: 0.5, mode: 'le' }),
        a: darker,
        b: lighter,
      });
    }
    case 'difference':
      return b.add('abs', { x: b.add('sub', { a: cb, b: cs }) });
    case 'exclusion':
      return b.add('sub', {
        a: b.add('add', { a: cb, b: cs }),
        b: b.add('mul', { a: b.add('mul', { a: cb, b: cs }), b: 2 }),
      });
    case 'add':
      return b.add('min', { a: b.add('add', { a: cb, b: cs }), b: 1 });
    case 'subtract':
      return b.add('max', { a: b.add('sub', { a: cb, b: cs }), b: 0 });
    default:
      return cs;
  }
};

const sourceOver = (b: GraphBuilder, cs: string, as: string, cb: string, ab: string) => {
  const rest = b.add('mul', { a: ab, b: b.add('sub', { a: 1, b: as }) });
  const alpha = b.add('add', { a: as, b: rest });
  const premultiplied = b.add('add', {
    a: b.add('mul', { a: cs, b: as }),
    b: b.add('mul', { a: cb, b: rest }),
  });
  const rgb = b.add('div', { a: premultiplied, b: b.add('max', { a: alpha, b: EPSILON }) });
  return b.add('vec4', { x: rgb, y: alpha });
};

export const COMPOSITE: LibraryOp[] = [
  library(
    'composite/blend',
    'Blends top onto base with a CSS mix-blend-mode, then composites with source-over at opacity',
    [
      port('base', 'vec4'),
      port('top', 'vec4'),
      port('mode', 'enum', { options: BLEND_MODES, default: 'normal' }),
      port('opacity', 'float', { default: 1 }),
    ],
    'vec4',
    (b, { mode }) => {
      const alpha = b.add('mul', { a: '$top.a', b: '$opacity' });
      const mixed = b.add('mix', {
        a: '$top.rgb',
        b: blendFunction(b, String(mode), '$base.rgb', '$top.rgb'),
        t: '$base.a',
      });
      return sourceOver(b, mixed, alpha, '$base.rgb', '$base.a');
    },
  ),
  library(
    'composite/over',
    'Porter-Duff source-over: top drawn over base',
    [port('top', 'vec4'), port('base', 'vec4')],
    'vec4',
    (b) => sourceOver(b, '$top.rgb', '$top.a', '$base.rgb', '$base.a'),
  ),
  library(
    'composite/mask',
    'Multiplies the alpha of color by mask',
    [port('color', 'vec4'), port('mask', 'float')],
    'vec4',
    (b) => b.add('vec4', { x: '$color.rgb', y: b.add('mul', { a: '$color.a', b: '$mask' }) }),
  ),
];
