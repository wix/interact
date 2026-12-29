import type { LibraryOp } from '../types';
import { library, port, TAU } from './builder';

const uv = port('uv', 'vec2', { doc: 'Coordinates to change, usually the uv input' });
const center = port('center', 'vec2', { default: [0.5, 0.5] });

export const UV: LibraryOp[] = [
  library(
    'uv/transform',
    'Moves, rotates (radians) and scales the content around pivot. Rotation and scale keep their proportions on non-square canvases.',
    [
      uv,
      port('translate', 'vec2', { default: [0, 0] }),
      port('rotate', 'float', { default: 0 }),
      port('scale', ['float', 'vec2'], { default: 1 }),
      port('pivot', 'vec2', { default: [0.5, 0.5] }),
    ],
    'vec2',
    (b) => {
      const moved = b.add('sub', { a: '$uv', b: '$translate' });
      const { aspect, offset } = b.centered(moved, '$pivot');
      const turned = b.rotate(offset, b.add('mul', { a: '$rotate', b: -1 }));
      const scaled = b.add('div', { a: turned, b: '$scale' });
      return b.uncentered(scaled, '$pivot', aspect);
    },
  ),
  library(
    'uv/tile',
    'Repeats the content count times; mirror flips every other tile',
    [
      uv,
      port('count', ['float', 'vec2'], { default: 2 }),
      port('mode', 'enum', { options: ['repeat', 'mirror'], default: 'repeat' }),
    ],
    'vec2',
    (b, { mode }) => {
      const q = b.add('mul', { a: '$uv', b: '$count' });
      if (mode === 'mirror') {
        return b.add('sub', {
          a: 1,
          b: b.add('abs', { x: b.add('sub', { a: b.add('mod', { a: q, b: 2 }), b: 1 }) }),
        });
      }
      return b.add('fract', { x: q });
    },
  ),
  library(
    'uv/polar',
    'Polar coordinates around center: x is the angle as 0..1, y the distance in heights',
    [uv, center],
    'vec2',
    (b) => {
      const { offset } = b.centered('$uv', '$center');
      const angle = b.add('add', {
        a: b.add('div', { a: b.add('atan2', { y: `${offset}.y`, x: `${offset}.x` }), b: TAU }),
        b: 0.5,
      });
      return b.add('vec2', { x: angle, y: b.add('length', { v: offset }) });
    },
  ),
  library(
    'uv/twirl',
    'Twists the content around center by angle radians, fading out at radius (in heights)',
    [uv, center, port('angle', 'float', { default: 1 }), port('radius', 'float', { default: 0.5 })],
    'vec2',
    (b) => {
      const { aspect, offset } = b.centered('$uv', '$center');
      const falloff = b.add('sub', {
        a: 1,
        b: b.add('smoothstep', { lo: 0, hi: '$radius', x: b.add('length', { v: offset }) }),
      });
      const turned = b.rotate(offset, b.add('mul', { a: '$angle', b: falloff }));
      return b.uncentered(turned, '$center', aspect);
    },
  ),
  library(
    'uv/bulge',
    'Magnifies around center (negative strength pinches). The center itself never moves.',
    [
      uv,
      center,
      port('strength', 'float', { default: 0.3 }),
      port('radius', 'float', { default: 0.5 }),
    ],
    'vec2',
    (b) => {
      const { offset } = b.centered('$uv', '$center');
      const edge = b.add('smoothstep', { lo: 0, hi: '$radius', x: b.add('length', { v: offset }) });
      const lens = b.add('mul', { a: '$strength', b: b.add('sub', { a: 1, b: edge }) });
      return b.add('mix', { a: '$uv', b: '$center', t: lens });
    },
  ),
  library(
    'uv/pixelate',
    'Snaps to the centers of square cells; cells counts them across the height',
    [uv, port('cells', 'float', { default: 32 })],
    'vec2',
    (b) => {
      const grid = b.add('mul', { a: b.add('aspect'), b: '$cells' });
      const cell = b.add('floor', { x: b.add('mul', { a: '$uv', b: grid }) });
      return b.add('div', { a: b.add('add', { a: cell, b: 0.5 }), b: grid });
    },
  ),
  library(
    'uv/wave',
    'Sine displacement along one axis: frequency in waves per height, phase in cycles',
    [
      uv,
      port('amplitude', 'float', { default: 0.02 }),
      port('frequency', 'float', { default: 8 }),
      port('phase', 'float', { default: 0 }),
      port('axis', 'enum', { options: ['x', 'y'], default: 'x' }),
    ],
    'vec2',
    (b, { axis }) => {
      const along = axis === 'x' ? '$uv.y' : '$uv.x';
      const cycles = b.add('add', { a: b.add('mul', { a: along, b: '$frequency' }), b: '$phase' });
      const shift = b.add('mul', {
        a: b.add('sin', { x: b.add('mul', { a: cycles, b: TAU }) }),
        b: '$amplitude',
      });
      return axis === 'x'
        ? b.add('vec2', { x: b.add('add', { a: '$uv.x', b: shift }), y: '$uv.y' })
        : b.add('vec2', { x: '$uv.x', y: b.add('add', { a: '$uv.y', b: shift }) });
    },
  ),
  library(
    'uv/displace',
    'Offsets uv by offset × amount. Feed it noise or a color channel.',
    [uv, port('offset', ['float', 'vec2']), port('amount', 'float', { default: 1 })],
    'vec2',
    (b) => b.add('add', { a: '$uv', b: b.add('mul', { a: '$offset', b: '$amount' }) }),
  ),
  library(
    'uv/kaleidoscope',
    'Mirrored wedges around center',
    [
      uv,
      center,
      port('segments', 'int', { default: 6, min: 2, max: 32 }),
      port('rotation', 'float', { default: 0 }),
    ],
    'vec2',
    (b, { segments }) => {
      const wedge = TAU / Number(segments);
      const { aspect, offset } = b.centered('$uv', '$center');
      const angle = b.add('add', {
        a: b.add('atan2', { y: `${offset}.y`, x: `${offset}.x` }),
        b: '$rotation',
      });
      const folded = b.add('abs', {
        x: b.add('sub', { a: b.add('mod', { a: angle, b: wedge }), b: wedge / 2 }),
      });
      const radius = b.add('length', { v: offset });
      const point = b.add('mul', {
        a: b.add('vec2', { x: b.add('cos', { x: folded }), y: b.add('sin', { x: folded }) }),
        b: radius,
      });
      return b.uncentered(point, '$center', aspect);
    },
  ),
];
