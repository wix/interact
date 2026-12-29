import type { LibraryOp } from '../types';
import type { GraphBuilder } from './builder';
import { library, port } from './builder';

const color = port('color', 'vec4', { doc: 'Straight (not premultiplied) RGBA' });

const LUMA = [0.2126, 0.7152, 0.0722];

const IDENTITY = [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0];

const luma = (b: GraphBuilder, rgb: string) => b.add('dot', { a: rgb, b: LUMA });

const HUE = {
  base: [
    [0.213, 0.715, 0.072],
    [0.213, 0.715, 0.072],
    [0.213, 0.715, 0.072],
  ],
  cos: [
    [0.787, -0.715, -0.072],
    [-0.213, 0.285, -0.072],
    [-0.213, -0.715, 0.928],
  ],
  sin: [
    [-0.213, -0.715, 0.928],
    [0.143, 0.14, -0.283],
    [-0.787, 0.715, 0.072],
  ],
};

export const COLOR: LibraryOp[] = [
  library(
    'color/luma',
    'Relative luminance (Rec. 709) of a color',
    [port('color', ['vec3', 'vec4'])],
    'float',
    (b) => luma(b, '$color.rgb'),
  ),
  library(
    'color/grayscale',
    'Moves toward gray by amount, like CSS grayscale()',
    [color, port('amount', 'float', { default: 1 })],
    'vec4',
    (b) =>
      b.withAlpha(
        b.add('mix', { a: '$color.rgb', b: luma(b, '$color.rgb'), t: '$amount' }),
        '$color',
      ),
  ),
  library(
    'color/brightnessContrast',
    'Like CSS brightness() then contrast(): 1 leaves the color as it is',
    [color, port('brightness', 'float', { default: 1 }), port('contrast', 'float', { default: 1 })],
    'vec4',
    (b) => {
      const bright = b.add('mul', { a: '$color.rgb', b: '$brightness' });
      const rgb = b.add('add', {
        a: b.add('mul', { a: b.add('sub', { a: bright, b: 0.5 }), b: '$contrast' }),
        b: 0.5,
      });
      return b.withAlpha(rgb, '$color');
    },
  ),
  library(
    'color/saturation',
    'Like CSS saturate(): 0 is gray, 1 leaves the color as it is, above 1 is more vivid',
    [color, port('amount', 'float', { default: 1 })],
    'vec4',
    (b) =>
      b.withAlpha(
        b.add('mix', { a: luma(b, '$color.rgb'), b: '$color.rgb', t: '$amount' }),
        '$color',
      ),
  ),
  library(
    'color/hueShift',
    'Like CSS hue-rotate(), with the angle in radians',
    [color, port('angle', 'float', { default: 0 })],
    'vec4',
    (b) => {
      const c = b.add('cos', { x: '$angle' });
      const s = b.add('sin', { x: '$angle' });
      const [r, g, bl] = [0, 1, 2].map((row) => {
        const weights = b.add('add', {
          a: b.add('add', { a: HUE.base[row], b: b.add('mul', { a: HUE.cos[row], b: c }) }),
          b: b.add('mul', { a: HUE.sin[row], b: s }),
        });
        return b.add('dot', { a: weights, b: '$color.rgb' });
      });
      return b.add('vec4', { x: r, y: g, z: bl, w: '$color.a' });
    },
  ),
  library(
    'color/invert',
    'Like CSS invert()',
    [color, port('amount', 'float', { default: 1 })],
    'vec4',
    (b) =>
      b.withAlpha(
        b.add('mix', { a: '$color.rgb', b: b.add('sub', { a: 1, b: '$color.rgb' }), t: '$amount' }),
        '$color',
      ),
  ),
  library(
    'color/posterize',
    'Rounds each channel to one of `levels` values, 0 and 1 included',
    [color, port('levels', 'float', { default: 4 })],
    'vec4',
    (b) => {
      const steps = b.add('sub', { a: '$levels', b: 1 });
      const rgb = b.add('div', {
        a: b.add('floor', {
          x: b.add('add', { a: b.add('mul', { a: '$color.rgb', b: steps }), b: 0.5 }),
        }),
        b: steps,
      });
      return b.withAlpha(rgb, '$color');
    },
  ),
  library(
    'color/threshold',
    'Black below level, white above, by luminance; softness widens the edge',
    [color, port('level', 'float', { default: 0.5 }), port('softness', 'float', { default: 0 })],
    'vec4',
    (b) => {
      const w = b.add('mul', { a: b.add('max', { a: '$softness', b: 0.0001 }), b: 0.5 });
      const t = b.add('smoothstep', {
        lo: b.add('sub', { a: '$level', b: w }),
        hi: b.add('add', { a: '$level', b: w }),
        x: luma(b, '$color.rgb'),
      });
      return b.add('vec4', { x: t, y: t, z: t, w: '$color.a' });
    },
  ),
  library(
    'color/duotone',
    'Maps luminance onto a ramp from dark to light',
    [
      color,
      port('dark', 'vec3', { default: [0, 0, 0] }),
      port('light', 'vec3', { default: [1, 1, 1] }),
    ],
    'vec4',
    (b) =>
      b.withAlpha(b.add('mix', { a: '$dark', b: '$light', t: luma(b, '$color.rgb') }), '$color'),
  ),
  library(
    'color/colorMatrix',
    'A 4×5 matrix in row order, as in SVG feColorMatrix. CSS filter functions are defined this way.',
    [color, port('matrix', 'numbers', { length: 20, default: IDENTITY })],
    'vec4',
    (b, { matrix }) => {
      const m = matrix as number[];
      const [r, g, bl, a] = [0, 1, 2, 3].map((row) =>
        b.add('add', {
          a: b.add('dot', { a: '$color', b: m.slice(row * 5, row * 5 + 4) }),
          b: m[row * 5 + 4],
        }),
      );
      return b.add('vec4', { x: r, y: g, z: bl, w: a });
    },
  ),
];
