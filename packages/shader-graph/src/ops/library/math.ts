import type { LibraryOp } from '../types';
import { library, port, TAU } from './builder';

const EASINGS = [
  'linear',
  'smooth',
  'inQuad',
  'outQuad',
  'inOutQuad',
  'inCubic',
  'outCubic',
  'inOutCubic',
  'inSine',
  'outSine',
  'inOutSine',
] as const;

export const MATH: LibraryOp[] = [
  library(
    'math/remap',
    'Maps x from [inMin, inMax] to [outMin, outMax], without clamping',
    [
      port('x', 'gen'),
      port('inMin', 'gen', { default: 0 }),
      port('inMax', 'gen', { default: 1 }),
      port('outMin', 'gen', { default: 0 }),
      port('outMax', 'gen', { default: 1 }),
    ],
    'gen',
    (b) => {
      const t = b.add('div', {
        a: b.add('sub', { a: '$x', b: '$inMin' }),
        b: b.add('sub', { a: '$inMax', b: '$inMin' }),
      });
      return b.add('mix', { a: '$outMin', b: '$outMax', t });
    },
  ),
  library(
    'math/inverseLerp',
    'Where x lies between a (0) and b (1), without clamping',
    [port('a', 'gen'), port('b', 'gen'), port('x', 'gen')],
    'gen',
    (b) =>
      b.add('div', {
        a: b.add('sub', { a: '$x', b: '$a' }),
        b: b.add('sub', { a: '$b', b: '$a' }),
      }),
  ),
  library(
    'math/oscillate',
    'A 0..1 wave with one cycle per unit of x, starting at 0',
    [
      port('x', 'gen'),
      port('shape', 'enum', { options: ['sine', 'triangle', 'saw', 'square'], default: 'sine' }),
    ],
    'gen',
    (b, { shape }) => {
      const f = b.add('fract', { x: '$x' });
      if (shape === 'saw') {
        return f;
      }
      if (shape === 'square') {
        return b.add('step', { edge: 0.5, x: f });
      }
      if (shape === 'triangle') {
        return b.add('sub', {
          a: 1,
          b: b.add('abs', { x: b.add('sub', { a: b.add('mul', { a: f, b: 2 }), b: 1 }) }),
        });
      }
      const c = b.add('cos', { x: b.add('mul', { a: '$x', b: TAU }) });
      return b.add('sub', { a: 0.5, b: b.add('mul', { a: c, b: 0.5 }) });
    },
  ),
  library(
    'math/pingpong',
    'Goes from 0 up to length and back down, repeatedly',
    [port('x', 'gen'), port('length', 'gen', { default: 1 })],
    'gen',
    (b) => {
      const m = b.add('mod', { a: '$x', b: b.add('mul', { a: '$length', b: 2 }) });
      return b.add('sub', {
        a: '$length',
        b: b.add('abs', { x: b.add('sub', { a: m, b: '$length' }) }),
      });
    },
  ),
  library(
    'math/snap',
    'Rounds x down to a multiple of step',
    [port('x', 'gen'), port('step', 'gen')],
    'gen',
    (b) =>
      b.add('mul', { a: b.add('floor', { x: b.add('div', { a: '$x', b: '$step' }) }), b: '$step' }),
  ),
  library(
    'math/aastep',
    'step(edge, x) with a one-pixel anti-aliased transition',
    [port('edge', 'gen'), port('x', 'gen')],
    'gen',
    (b) => {
      const w = b.add('max', {
        a: b.add('mul', { a: b.add('fwidth', { x: '$x' }), b: 0.7071 }),
        b: 0.00001,
      });
      return b.add('smoothstep', {
        lo: b.add('sub', { a: '$edge', b: w }),
        hi: b.add('add', { a: '$edge', b: w }),
        x: '$x',
      });
    },
  ),
  library(
    'math/ease',
    'Easing curve applied to x, which is clamped to 0..1 first',
    [port('x', 'gen'), port('curve', 'enum', { options: EASINGS, default: 'smooth' })],
    'gen',
    (b, { curve }) => {
      const x = b.add('saturate', { x: '$x' });
      const sq = (v: string) => b.add('mul', { a: v, b: v });
      const cube = (v: string) => b.add('mul', { a: sq(v), b: v });
      const flip = (v: string) => b.add('sub', { a: 1, b: v });
      const halves = (lo: string, hi: string) =>
        b.add('select', { cond: b.add('compare', { a: x, b: 0.5, mode: 'lt' }), a: lo, b: hi });
      switch (curve) {
        case 'linear':
          return x;
        case 'inQuad':
          return sq(x);
        case 'outQuad':
          return flip(sq(flip(x)));
        case 'inOutQuad': {
          const tail = b.add('sub', { a: b.add('mul', { a: x, b: -2 }), b: -2 });
          return halves(
            b.add('mul', { a: sq(x), b: 2 }),
            flip(b.add('mul', { a: sq(tail), b: 0.5 })),
          );
        }
        case 'inCubic':
          return cube(x);
        case 'outCubic':
          return flip(cube(flip(x)));
        case 'inOutCubic': {
          const tail = b.add('sub', { a: b.add('mul', { a: x, b: -2 }), b: -2 });
          return halves(
            b.add('mul', { a: cube(x), b: 4 }),
            flip(b.add('mul', { a: cube(tail), b: 0.5 })),
          );
        }
        case 'inSine':
          return flip(b.add('cos', { x: b.add('mul', { a: x, b: Math.PI / 2 }) }));
        case 'outSine':
          return b.add('sin', { x: b.add('mul', { a: x, b: Math.PI / 2 }) });
        case 'inOutSine':
          return b.add('mul', {
            a: flip(b.add('cos', { x: b.add('mul', { a: x, b: Math.PI }) })),
            b: 0.5,
          });
        default:
          return b.add('smoothstep', { lo: 0, hi: 1, x });
      }
    },
  ),
];
