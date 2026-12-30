import type { ShaderGraph } from '../src';

export const lens: ShaderGraph = {
  params: [
    { id: 'source', type: 'image' },
    { id: 'pointer', type: 'vec2', default: [0.5, 0.5] },
    { id: 'strength', type: 'float', default: 0.45, min: 0, max: 0.6 },
  ],
  nodes: [
    { id: 'uv', op: 'uv' },
    {
      id: 'warped',
      op: 'uv/bulge',
      in: { uv: '@uv', center: '$pointer', strength: '$strength', radius: 0.4 },
    },
    { id: 'color', op: 'sample', in: { image: '$source', uv: '@warped' } },
  ],
  output: '@color',
};

export const liquid: ShaderGraph = {
  params: [
    { id: 'source', type: 'image' },
    { id: 'amount', type: 'float', default: 0.05 },
  ],
  nodes: [
    { id: 'uv', op: 'uv' },
    { id: 'clock', op: 'time' },
    { id: 'p', op: 'mul', in: { a: '@uv', b: 3 } },
    { id: 'drift', op: 'vec2', in: { x: '@clock', y: 0 } },
    { id: 'q', op: 'add', in: { a: '@p', b: '@drift' } },
    { id: 'nx', op: 'noise/fbm', in: { p: '@q', octaves: 3 } },
    { id: 'ny', op: 'noise/fbm', in: { p: '@q', octaves: 3, basis: 'value' } },
    { id: 'offset', op: 'vec2', in: { x: '@nx', y: '@ny' } },
    { id: 'centered', op: 'sub', in: { a: '@offset', b: 0.5 } },
    { id: 'warped', op: 'uv/displace', in: { uv: '@uv', offset: '@centered', amount: '$amount' } },
    { id: 'split', op: 'stylize/rgbSplit', in: { image: '$source', uv: '@warped' } },
    { id: 'graded', op: 'color/saturation', in: { color: '@split', amount: 1.2 } },
  ],
  output: '@graded',
};

export const wave3d: ShaderGraph = {
  params: [{ id: 'height', type: 'float', default: 0.2 }],
  nodes: [
    { id: 'uv', op: 'uv' },
    { id: 'p', op: 'position' },
    { id: 'clock', op: 'time' },
    { id: 'px', op: 'mul', in: { a: '@p.x', b: 6 } },
    { id: 'phase', op: 'add', in: { a: '@px', b: '@clock' } },
    { id: 'wave', op: 'sin', in: { x: '@phase' } },
    { id: 'dz', op: 'mul', in: { a: '@wave', b: '$height' } },
    { id: 'lift', op: 'vec3', in: { x: 0, y: 0, z: '@dz' } },
    { id: 'moved', op: 'add', in: { a: '@p', b: '@lift' } },
    { id: 'shade', op: 'vec4', in: { x: '@uv', y: 0.5, z: 1 } },
  ],
  outputs: { position: '@moved', color: '@shade' },
};

export const curl: ShaderGraph = {
  params: [
    { id: 'source', type: 'image' },
    { id: 'progress', type: 'float', default: 0.4, min: 0, max: 1 },
  ],
  nodes: [
    { id: 'p', op: 'position' },
    { id: 'uv', op: 'uv' },
    { id: 'dir', op: 'normalize', in: { v: [1, 0.45] } },
    { id: 'axis', op: 'mix', in: { a: 1.5, b: -2.2, t: '$progress' } },
    { id: 'along', op: 'dot', in: { a: '@p.xy', b: '@dir' } },
    { id: 'beyond', op: 'sub', in: { a: '@along', b: '@axis' } },
    { id: 'past', op: 'max', in: { a: '@beyond', b: 0 } },
    { id: 'turnRaw', op: 'div', in: { a: '@past', b: 0.25 } },
    { id: 'turn', op: 'min', in: { a: '@turnRaw', b: 3.14159265 } },
    { id: 'sinTurn', op: 'sin', in: { x: '@turn' } },
    { id: 'onRoll', op: 'mul', in: { a: '@sinTurn', b: 0.25 } },
    { id: 'flat', op: 'sub', in: { a: 0.785398, b: '@past' } },
    { id: 'rolling', op: 'compare', in: { a: '@past', b: 0.785398, mode: 'lt' } },
    { id: 'rolled', op: 'select', in: { cond: '@rolling', a: '@onRoll', b: '@flat' } },
    { id: 'shift', op: 'sub', in: { a: '@rolled', b: '@past' } },
    { id: 'move', op: 'mul', in: { a: '@dir', b: '@shift' } },
    { id: 'xy', op: 'add', in: { a: '@p.xy', b: '@move' } },
    { id: 'cosTurn', op: 'cos', in: { x: '@turn' } },
    { id: 'lift', op: 'sub', in: { a: 1, b: '@cosTurn' } },
    { id: 'height', op: 'mul', in: { a: '@lift', b: 0.25 } },
    { id: 'moved', op: 'vec3', in: { x: '@xy', y: '@height' } },
    { id: 'page', op: 'sample', in: { image: '$source', uv: '@uv' } },
    { id: 'back', op: 'step', in: { edge: 1.5707963, x: '@turn' } },
    { id: 'shadow', op: 'mul', in: { a: '@sinTurn', b: 0.35 } },
    { id: 'light', op: 'sub', in: { a: 1, b: '@shadow' } },
    { id: 'front', op: 'mul', in: { a: '@page.rgb', b: '@light' } },
    { id: 'paper', op: 'mix', in: { a: [0.94, 0.94, 0.94], b: '@page.rgb', t: 0.12 } },
    { id: 'rgb', op: 'mix', in: { a: '@front', b: '@paper', t: '@back' } },
    { id: 'color', op: 'vec4', in: { x: '@rgb', y: '@page.a' } },
  ],
  outputs: { position: '@moved', color: '@color' },
};

export const lit: ShaderGraph = {
  params: [{ id: 'tint', type: 'vec3', default: [0.9, 0.3, 0.2] }],
  nodes: [
    { id: 'uv', op: 'uv' },
    { id: 'p', op: 'mul', in: { a: '@uv', b: 8 } },
    { id: 'n', op: 'noise/gradient', in: { p: '@p' } },
    { id: 'rgb', op: 'mul', in: { a: '$tint', b: '@n' } },
    { id: 'color', op: 'vec4', in: { x: '@rgb', y: 1 } },
    { id: 'rough', op: 'mix', in: { a: 0.2, b: 0.9, t: '@n' } },
  ],
  outputs: { color: '@color', roughness: '@rough', metalness: 0 },
};

export const hashGrid: ShaderGraph = {
  nodes: [
    { id: 'pixel', op: 'pixel' },
    { id: 'cell', op: 'div', in: { a: '@pixel', b: 2 } },
    { id: 'a', op: 'hash', in: { p: '@cell' } },
    { id: 'shifted', op: 'add', in: { a: '@cell', b: [-300, 1000] } },
    { id: 'b', op: 'hash', in: { p: '@shifted' } },
    { id: 'c3', op: 'vec3', in: { x: '@cell', y: 7 } },
    { id: 'c', op: 'hash', in: { p: '@c3' } },
    { id: 'color', op: 'vec4', in: { x: '@a', y: '@b', z: '@c', w: 1 } },
  ],
  output: '@color',
};

export const mathMix: ShaderGraph = {
  params: [{ id: 'k', type: 'float', default: 2.5 }],
  nodes: [
    { id: 'uv', op: 'uv' },
    { id: 'polar', op: 'uv/polar', in: { uv: '@uv' } },
    { id: 'twirled', op: 'uv/twirl', in: { uv: '@uv', angle: 2 } },
    { id: 'grad', op: 'gen/gradient', in: { p: '@twirled', mode: 'conic' } },
    { id: 'wave', op: 'math/oscillate', in: { x: '@polar.y', shape: 'triangle' } },
    { id: 'eased', op: 'math/ease', in: { x: '@uv.x', curve: 'inOutCubic' } },
    { id: 'md', op: 'mod', in: { a: '@uv.y', b: 0.3 } },
    { id: 'pw', op: 'pow', in: { a: '@uv.x', b: '$k' } },
    { id: 'circle', op: 'sdf/circle', in: { p: '@uv' } },
    { id: 'inside', op: 'compare', in: { a: '@circle', b: 0, mode: 'lt' } },
    { id: 'picked', op: 'select', in: { cond: '@inside', a: '@grad', b: '@wave' } },
    { id: 'scaled', op: 'mul', in: { a: '@uv.x', b: -3.7 } },
    { id: 'tr', op: 'trunc', in: { x: '@scaled' } },
    { id: 'trn', op: 'div', in: { a: '@tr', b: -4 } },
    { id: 'blue', op: 'mix', in: { a: '@eased', b: '@trn', t: '@md' } },
    { id: 'color', op: 'vec4', in: { x: '@picked', y: '@pw', z: '@blue', w: 1 } },
  ],
  output: '@color',
};

export const derivatives: ShaderGraph = {
  nodes: [
    { id: 'uv', op: 'uv' },
    { id: 'res', op: 'resolution' },
    { id: 'dx', op: 'dFdx', in: { x: '@uv.x' } },
    { id: 'dy', op: 'dFdy', in: { x: '@uv.y' } },
    { id: 'line', op: 'add', in: { a: '@uv.x', b: '@uv.y' } },
    { id: 'width', op: 'fwidth', in: { x: '@line' } },
    { id: 'rx', op: 'mul', in: { a: '@dx', b: '@res.x' } },
    { id: 'ry', op: 'mul', in: { a: '@dy', b: '@res.y' } },
    { id: 'r', op: 'mul', in: { a: '@rx', b: 0.5 } },
    { id: 'g', op: 'mul', in: { a: '@ry', b: 0.5 } },
    { id: 'b', op: 'mul', in: { a: '@width', b: 4 } },
    { id: 'color', op: 'vec4', in: { x: '@r', y: '@g', z: '@b', w: 1 } },
  ],
  output: '@color',
};
