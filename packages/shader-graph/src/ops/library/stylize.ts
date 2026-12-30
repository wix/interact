import type { LibraryOp } from '../types';
import { library, port } from './builder';

export const STYLIZE: LibraryOp[] = [
  library(
    'stylize/vignette',
    'Darkens toward the corners: radius and softness in half-diagonals',
    [
      port('color', 'vec4'),
      port('uv', 'vec2'),
      port('amount', 'float', { default: 0.5 }),
      port('radius', 'float', { default: 0.75 }),
      port('softness', 'float', { default: 0.45 }),
    ],
    'vec4',
    (b) => {
      const d = b.add('mul', {
        a: b.add('length', { v: b.add('sub', { a: '$uv', b: 0.5 }) }),
        b: Math.SQRT2,
      });
      const lit = b.add('sub', {
        a: 1,
        b: b.add('smoothstep', {
          lo: b.add('sub', { a: '$radius', b: '$softness' }),
          hi: '$radius',
          x: d,
        }),
      });
      return b.withAlpha(
        b.add('mul', { a: '$color.rgb', b: b.add('mix', { a: 1, b: lit, t: '$amount' }) }),
        '$color',
      );
    },
  ),
  library(
    'stylize/grain',
    'Per-pixel film grain; change seed (for example with time) to animate it',
    [
      port('color', 'vec4'),
      port('amount', 'float', { default: 0.08 }),
      port('seed', 'float', { default: 0 }),
    ],
    'vec4',
    (b) => {
      const pixel = b.add('pixel');
      const frame = b.add('floor', { x: b.add('mul', { a: '$seed', b: 24 }) });
      const n = b.add('hash', { p: b.add('vec3', { x: pixel, y: frame }) });
      const rgb = b.add('add', {
        a: '$color.rgb',
        b: b.add('mul', { a: b.add('sub', { a: n, b: 0.5 }), b: '$amount' }),
      });
      return b.withAlpha(rgb, '$color');
    },
  ),
  library(
    'stylize/rgbSplit',
    'Samples red and blue offset in opposite directions (chromatic aberration)',
    [port('image', 'image'), port('uv', 'vec2'), port('offset', 'vec2', { default: [0.004, 0] })],
    'vec4',
    (b) => {
      const r = b.add('sample', { image: '$image', uv: b.add('add', { a: '$uv', b: '$offset' }) });
      const g = b.add('sample', { image: '$image', uv: '$uv' });
      const bl = b.add('sample', { image: '$image', uv: b.add('sub', { a: '$uv', b: '$offset' }) });
      const alpha = b.add('max', { a: b.add('max', { a: `${r}.a`, b: `${g}.a` }), b: `${bl}.a` });
      return b.add('vec4', { x: `${r}.r`, y: `${g}.g`, z: `${bl}.b`, w: alpha });
    },
  ),
];
