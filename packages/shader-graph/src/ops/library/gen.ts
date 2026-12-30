import type { LibraryOp } from '../types';
import { library, port, TAU } from './builder';

const p = port('p', 'vec2', { doc: 'Position, usually the uv input' });
const center = port('center', 'vec2', { default: [0.5, 0.5] });

export const GEN: LibraryOp[] = [
  library(
    'gen/gradient',
    'A 0..1 ramp from `from` to `to`: linear along the line, radial outward from `from`, or conic around it starting toward `to`',
    [
      p,
      port('mode', 'enum', { options: ['linear', 'radial', 'conic'], default: 'linear' }),
      port('from', 'vec2', { default: [0, 0.5] }),
      port('to', 'vec2', { default: [1, 0.5] }),
    ],
    'float',
    (b, { mode }) => {
      const aspect = b.add('aspect');
      const start = b.add('mul', { a: '$from', b: aspect });
      const dir = b.add('sub', { a: b.add('mul', { a: '$to', b: aspect }), b: start });
      const d = b.add('sub', { a: b.add('mul', { a: '$p', b: aspect }), b: start });
      if (mode === 'radial') {
        return b.add('saturate', {
          x: b.add('div', { a: b.add('length', { v: d }), b: b.add('length', { v: dir }) }),
        });
      }
      if (mode === 'conic') {
        const turn = b.add('sub', {
          a: b.add('atan2', { y: `${d}.y`, x: `${d}.x` }),
          b: b.add('atan2', { y: `${dir}.y`, x: `${dir}.x` }),
        });
        return b.add('fract', { x: b.add('div', { a: turn, b: TAU }) });
      }
      return b.add('saturate', {
        x: b.add('div', { a: b.add('dot', { a: d, b: dir }), b: b.add('dot', { a: dir, b: dir }) }),
      });
    },
  ),
  library(
    'gen/checker',
    'Alternating 0 and 1 squares; cells counts them across the height',
    [p, port('cells', 'float', { default: 8 })],
    'float',
    (b) => {
      const grid = b.add('floor', {
        x: b.add('mul', { a: b.add('mul', { a: '$p', b: b.add('aspect') }), b: '$cells' }),
      });
      return b.add('mod', { a: b.add('add', { a: `${grid}.x`, b: `${grid}.y` }), b: 2 });
    },
  ),
  library(
    'sdf/circle',
    'Signed distance to a circle, in heights: negative inside',
    [p, center, port('radius', 'float', { default: 0.25 })],
    'float',
    (b) => {
      const { offset } = b.centered('$p', '$center');
      return b.add('sub', { a: b.add('length', { v: offset }), b: '$radius' });
    },
  ),
  library(
    'sdf/rect',
    'Signed distance to a rectangle of size (in uv) with rounded corners (radius in heights): negative inside',
    [
      p,
      center,
      port('size', 'vec2', { default: [0.5, 0.5] }),
      port('radius', 'float', { default: 0 }),
    ],
    'float',
    (b) => {
      const { aspect, offset } = b.centered('$p', '$center');
      const half = b.add('sub', {
        a: b.add('mul', { a: b.add('mul', { a: '$size', b: aspect }), b: 0.5 }),
        b: '$radius',
      });
      const q = b.add('sub', { a: b.add('abs', { x: offset }), b: half });
      const outside = b.add('length', { v: b.add('max', { a: q, b: 0 }) });
      const inside = b.add('min', { a: b.add('max', { a: `${q}.x`, b: `${q}.y` }), b: 0 });
      return b.add('sub', { a: b.add('add', { a: outside, b: inside }), b: '$radius' });
    },
  ),
  library(
    'sdf/fill',
    'Coverage 0..1 of a signed distance: 1 inside, with an anti-aliased or softened edge',
    [port('distance', 'float'), port('softness', 'float', { default: 0 })],
    'float',
    (b) => {
      const w = b.add('max', {
        a: b.add('mul', { a: b.add('fwidth', { x: '$distance' }), b: 0.7071 }),
        b: b.add('add', { a: '$softness', b: 0.00001 }),
      });
      return b.add('sub', {
        a: 1,
        b: b.add('smoothstep', { lo: b.add('mul', { a: w, b: -1 }), hi: w, x: '$distance' }),
      });
    },
  ),
  library(
    'sdf/stroke',
    'Coverage 0..1 of a line of the given width along a signed distance',
    [
      port('distance', 'float'),
      port('width', 'float', { default: 0.01 }),
      port('softness', 'float', { default: 0 }),
    ],
    'float',
    (b) => {
      const band = b.add('sub', {
        a: b.add('abs', { x: '$distance' }),
        b: b.add('mul', { a: '$width', b: 0.5 }),
      });
      return b.add('sdf/fill', { distance: band, softness: '$softness' });
    },
  ),
];
