import type { LibraryOp } from '../types';
import type { GraphBuilder } from './builder';
import { library, port, TAU } from './builder';

const p = port('p', 'vec2', { doc: 'Position; one noise cell per unit' });

const CORNERS = [
  [0, 0],
  [1, 0],
  [0, 1],
  [1, 1],
];

const bilinear = (b: GraphBuilder, corners: string[], u: string) =>
  b.add('mix', {
    a: b.add('mix', { a: corners[0], b: corners[1], t: `${u}.x` }),
    b: b.add('mix', { a: corners[2], b: corners[3], t: `${u}.x` }),
    t: `${u}.y`,
  });

export const NOISE: LibraryOp[] = [
  library('noise/value', 'Smooth value noise in 0..1', [p], 'float', (b) => {
    const i = b.add('floor', { x: '$p' });
    const f = b.add('fract', { x: '$p' });
    const u = b.add('mul', {
      a: b.add('mul', { a: f, b: f }),
      b: b.add('sub', { a: 3, b: b.add('mul', { a: f, b: 2 }) }),
    });
    const corners = CORNERS.map((o) => b.add('hash', { p: b.add('add', { a: i, b: o }) }));
    return bilinear(b, corners, u);
  }),
  library('noise/gradient', 'Gradient (Perlin) noise in 0..1', [p], 'float', (b) => {
    const i = b.add('floor', { x: '$p' });
    const f = b.add('fract', { x: '$p' });
    const fade = b.add('add', {
      a: b.add('mul', { a: f, b: b.add('sub', { a: b.add('mul', { a: f, b: 6 }), b: 15 }) }),
      b: 10,
    });
    const u = b.add('mul', { a: b.add('mul', { a: b.add('mul', { a: f, b: f }), b: f }), b: fade });
    const corners = CORNERS.map((o) => {
      const angle = b.add('mul', { a: b.add('hash', { p: b.add('add', { a: i, b: o }) }), b: TAU });
      const g = b.add('vec2', { x: b.add('cos', { x: angle }), y: b.add('sin', { x: angle }) });
      return b.add('dot', { a: g, b: b.add('sub', { a: f, b: o }) });
    });
    return b.add('add', { a: b.add('mul', { a: bilinear(b, corners, u), b: 0.7071 }), b: 0.5 });
  }),
  library(
    'noise/voronoi',
    'Distance to the nearest of one random point per cell (Worley F1), about 0..1',
    [p, port('jitter', 'float', { default: 1 })],
    'float',
    (b) => {
      const i = b.add('floor', { x: '$p' });
      const f = b.add('fract', { x: '$p' });
      let nearest: string | null = null;
      for (let y = -1; y <= 1; y++) {
        for (let x = -1; x <= 1; x++) {
          const cell = b.add('add', { a: i, b: [x, y] });
          const random = b.add('vec2', {
            x: b.add('hash', { p: cell }),
            y: b.add('hash', { p: b.add('add', { a: cell, b: [57, 113] }) }),
          });
          const point = b.add('add', {
            a: [x + 0.5, y + 0.5],
            b: b.add('mul', { a: b.add('sub', { a: random, b: 0.5 }), b: '$jitter' }),
          });
          const d = b.add('distance', { a: point, b: f });
          nearest = nearest ? b.add('min', { a: nearest, b: d }) : d;
        }
      }
      return nearest as string;
    },
  ),
  library(
    'noise/fbm',
    'Fractal noise: octaves of a basis noise, each lacunarity times finer and gain times weaker, normalized to 0..1',
    [
      p,
      port('octaves', 'int', { default: 4, min: 1, max: 8 }),
      port('lacunarity', 'float', { default: 2 }),
      port('gain', 'float', { default: 0.5 }),
      port('basis', 'enum', { options: ['gradient', 'value'], default: 'gradient' }),
    ],
    'float',
    (b, { octaves, basis }) => {
      let sum: string | null = null;
      let total: string | number = 0;
      for (let k = 0; k < Number(octaves); k++) {
        const scale = k === 0 ? 1 : b.add('pow', { a: '$lacunarity', b: k });
        const weight = k === 0 ? 1 : b.add('pow', { a: '$gain', b: k });
        const q = b.add('add', { a: b.add('mul', { a: '$p', b: scale }), b: [k * 19, k * 47] });
        const n = b.add('mul', { a: b.add(`noise/${basis}`, { p: q }), b: weight });
        sum = sum ? b.add('add', { a: sum, b: n }) : n;
        total = k === 0 ? 1 : b.add('add', { a: total, b: weight });
      }
      return b.add('div', { a: sum as string, b: total });
    },
  ),
];
