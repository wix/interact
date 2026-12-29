import { hashJs } from '../codegen/helpers';
import type { CoreOp, EmitContext, PortSpec, Vector } from './types';

const gen = (name: string, extra: Partial<PortSpec> = {}): PortSpec => ({
  name,
  type: 'gen',
  ...extra,
});

const broadcast = (args: Vector[]) => {
  const width = Math.max(...args.map((a) => a.length));
  return args.map((a) => (a.length === 1 ? Array.from({ length: width }, () => a[0]) : a));
};

const map =
  (f: (...values: number[]) => number) =>
  (...args: Vector[]): Vector => {
    const wide = broadcast(args);
    return wide[0].map((_, i) => f(...wide.map((a) => a[i])));
  };

const dotJs = (a: Vector, b: Vector) => a.reduce((sum, x, i) => sum + x * b[i], 0);

const clamp = (x: number, lo: number, hi: number) => Math.min(Math.max(x, lo), hi);

const smoothstep = (lo: number, hi: number, x: number) => {
  const t = clamp((x - lo) / (hi - lo), 0, 1);
  return t * t * (3 - 2 * t);
};

const fract = (x: number) => x - Math.floor(x);

const floorMod = (a: number, b: number) => a - b * Math.floor(a / b);

export const splat = (ctx: EmitContext, value: string) =>
  ctx.types.width === 1 ? value : `${ctx.vec(ctx.types.width)}(${value})`;

type Emit = (a: Record<string, string>, ctx: EmitContext) => string;

type Simple = {
  name: string;
  category: string;
  doc: string;
  inputs: PortSpec[];
  emit: Emit;
  js: (...args: Vector[]) => Vector;
  result?: CoreOp['result'];
};

const pure = ({ name, category, doc, inputs, emit, js, result = 'gen' }: Simple): CoreOp => ({
  kind: 'core',
  name,
  category,
  doc,
  inputs,
  result,
  eval: 'pure',
  emit,
  js: (args) => js(...inputs.map((p) => args[p.name])),
});

const call =
  (fn: string | ((ctx: EmitContext) => string), ...ports: string[]): Emit =>
  (a, ctx) =>
    `${typeof fn === 'string' ? fn : fn(ctx)}(${ports.map((p) => a[p]).join(', ')})`;

const unary = (
  name: string,
  category: string,
  doc: string,
  f: (x: number) => number,
  emit: Emit = call(name, 'x'),
) => pure({ name, category, doc, inputs: [gen('x')], emit, js: map(f) });

const binary = (
  name: string,
  category: string,
  doc: string,
  f: (a: number, b: number) => number,
  emit: Emit,
) => pure({ name, category, doc, inputs: [gen('a'), gen('b')], emit, js: map(f) });

const builtin = (
  name: string,
  doc: string,
  result: CoreOp['result'],
  emit: Emit,
  js: CoreOp['js'],
): CoreOp => ({
  kind: 'core',
  name,
  category: 'input',
  doc,
  inputs: [],
  result,
  eval: 'builtin',
  emit,
  js,
});

const COMPARE = ['lt', 'le', 'gt', 'ge', 'eq', 'ne'] as const;

type CompareMode = (typeof COMPARE)[number];

const compareEmit: Record<CompareMode, (a: string, b: string) => string> = {
  lt: (a, b) => `(1.0 - step(${b}, ${a}))`,
  le: (a, b) => `step(${a}, ${b})`,
  gt: (a, b) => `(1.0 - step(${a}, ${b}))`,
  ge: (a, b) => `step(${b}, ${a})`,
  eq: (a, b) => `(step(${b}, ${a}) * step(${a}, ${b}))`,
  ne: (a, b) => `(1.0 - step(${b}, ${a}) * step(${a}, ${b}))`,
};

const compareJs: Record<CompareMode, (a: number, b: number) => boolean> = {
  lt: (a, b) => a < b,
  le: (a, b) => a <= b,
  gt: (a, b) => a > b,
  ge: (a, b) => a >= b,
  eq: (a, b) => a === b,
  ne: (a, b) => a !== b,
};

export const WRAP_MODES = ['transparent', 'clamp', 'repeat', 'mirror'] as const;

export const wrapJs = (uv: Vector, wrap: string): Vector | null => {
  if (wrap === 'transparent') {
    return uv.some((v) => v < 0 || v > 1) ? null : uv;
  }
  if (wrap === 'clamp') {
    return uv.map((v) => clamp(v, 0, 1));
  }
  if (wrap === 'repeat') {
    return uv.map(fract);
  }
  return uv.map((v) => 1 - Math.abs(floorMod(v, 2) - 1));
};

const constructor = (width: 2 | 3 | 4): CoreOp => {
  const names = ['x', 'y', 'z', 'w'].slice(0, width);
  return {
    kind: 'core',
    name: `vec${width}`,
    category: 'join',
    doc: `Builds a vec${width} from parts in port order (${names.join(', ')}). A part may be wider than one component as long as the widths add up to ${width}: { "x": "@rgb", "y": 1 } makes a vec4.`,
    inputs: names.map((name) => ({ name, type: 'gen' as const, optional: true })),
    result: `vec${width}`,
    eval: 'pure',
    parts: width,
    emit: (a, ctx) =>
      `${ctx.vec(width)}(${names
        .filter((n) => a[n] !== undefined)
        .map((n) => a[n])
        .join(', ')})`,
    js: (args) => names.flatMap((n) => args[n] ?? []),
  };
};

export const CORE_OPS: CoreOp[] = [
  builtin(
    'uv',
    'Surface coordinates: (0, 0) at the top left and (1, 1) at the bottom right. On a full-screen effect, the position on the canvas; on a mesh, its texture coordinates.',
    'vec2',
    (_a, ctx) => ctx.builtin('uv'),
    (_a, _c, ctx) => ctx.uv,
  ),
  builtin(
    'pixel',
    'uv × resolution: the position in device pixels on a full-screen effect',
    'vec2',
    (_a, ctx) => `(${ctx.builtin('uv')} * ${ctx.builtin('resolution')})`,
    (_a, _c, ctx) => [ctx.uv[0] * ctx.resolution[0], ctx.uv[1] * ctx.resolution[1]],
  ),
  builtin(
    'resolution',
    'Size of the drawing buffer in device pixels',
    'vec2',
    (_a, ctx) => ctx.builtin('resolution'),
    (_a, _c, ctx) => ctx.resolution,
  ),
  builtin(
    'aspect',
    'vec2(width / height, 1): multiply UV offsets by it to measure in heights',
    'vec2',
    (_a, ctx) => {
      const res = ctx.builtin('resolution');
      return `${ctx.vec(2)}(${res}.x / ${res}.y, 1.0)`;
    },
    (_a, _c, ctx) => [ctx.resolution[0] / ctx.resolution[1], 1],
  ),
  builtin(
    'time',
    'Seconds since the renderer started',
    'float',
    (_a, ctx) => ctx.builtin('time'),
    (_a, _c, ctx) => [ctx.time],
  ),
  builtin(
    'position',
    'Geometry position before any deformation. On a full-screen effect, x and y run from −1 to 1 (y up) and z is 0; on a mesh, the local vertex position.',
    'vec3',
    (_a, ctx) => ctx.builtin('position'),
    (_a, _c, ctx) => ctx.position,
  ),
  builtin(
    'normal',
    'Geometry normal before any deformation. On a full-screen effect, (0, 0, 1).',
    'vec3',
    (_a, ctx) => ctx.builtin('normal'),
    (_a, _c, ctx) => ctx.normal,
  ),

  constructor(2),
  constructor(3),
  constructor(4),

  binary(
    'add',
    'arithmetic',
    'a + b',
    (a, b) => a + b,
    (a) => `(${a.a} + ${a.b})`,
  ),
  binary(
    'sub',
    'arithmetic',
    'a − b',
    (a, b) => a - b,
    (a) => `(${a.a} - ${a.b})`,
  ),
  binary(
    'mul',
    'arithmetic',
    'a × b, per component',
    (a, b) => a * b,
    (a) => `(${a.a} * ${a.b})`,
  ),
  binary(
    'div',
    'arithmetic',
    'a ÷ b, per component',
    (a, b) => a / b,
    (a) => `(${a.a} / ${a.b})`,
  ),
  binary(
    'mod',
    'arithmetic',
    'Floored modulo: a − b·floor(a / b), with the sign of b',
    floorMod,
    (a, ctx) =>
      ctx.target === 'wgsl' ? `(${a.a} - ${a.b} * floor(${a.a} / ${a.b}))` : `mod(${a.a}, ${a.b})`,
  ),
  binary('min', 'arithmetic', 'Smaller of a and b, per component', Math.min, call('min', 'a', 'b')),
  binary('max', 'arithmetic', 'Larger of a and b, per component', Math.max, call('max', 'a', 'b')),
  unary('abs', 'arithmetic', 'Absolute value', Math.abs),
  unary('sign', 'arithmetic', '−1, 0 or 1', Math.sign),

  unary('floor', 'rounding', 'Largest integer ≤ x', Math.floor),
  unary('ceil', 'rounding', 'Smallest integer ≥ x', Math.ceil),
  unary('fract', 'rounding', 'x − floor(x)', fract),
  unary('trunc', 'rounding', 'Integer part, toward zero', Math.trunc, (a, ctx) =>
    ctx.target === 'glsl100' ? `(sign(${a.x}) * floor(abs(${a.x})))` : `trunc(${a.x})`,
  ),

  binary(
    'pow',
    'power',
    'a to the power b (a must not be negative)',
    Math.pow,
    call('pow', 'a', 'b'),
  ),
  unary('exp', 'power', 'e to the power x', Math.exp),
  unary('exp2', 'power', '2 to the power x', (x) => 2 ** x),
  unary('log', 'power', 'Natural logarithm', Math.log),
  unary('log2', 'power', 'Base-2 logarithm', Math.log2),
  unary('sqrt', 'power', 'Square root', Math.sqrt),
  unary(
    'inversesqrt',
    'power',
    '1 / sqrt(x)',
    (x) => 1 / Math.sqrt(x),
    call((ctx) => (ctx.target === 'wgsl' ? 'inverseSqrt' : 'inversesqrt'), 'x'),
  ),

  unary('sin', 'trigonometry', 'Sine of x radians', Math.sin),
  unary('cos', 'trigonometry', 'Cosine of x radians', Math.cos),
  unary('tan', 'trigonometry', 'Tangent of x radians', Math.tan),
  unary('asin', 'trigonometry', 'Arcsine, in radians', Math.asin),
  unary('acos', 'trigonometry', 'Arccosine, in radians', Math.acos),
  unary('atan', 'trigonometry', 'Arctangent of x, in radians', Math.atan),
  pure({
    name: 'atan2',
    category: 'trigonometry',
    doc: 'Angle of the point (x, y) in radians, from −π to π',
    inputs: [gen('y'), gen('x')],
    emit: call((ctx) => (ctx.target === 'wgsl' ? 'atan2' : 'atan'), 'y', 'x'),
    js: map(Math.atan2),
  }),

  pure({
    name: 'clamp',
    category: 'range',
    doc: 'x limited to [lo, hi]',
    inputs: [gen('x'), gen('lo', { default: 0 }), gen('hi', { default: 1 })],
    emit: call('clamp', 'x', 'lo', 'hi'),
    js: map(clamp),
  }),
  pure({
    name: 'saturate',
    category: 'range',
    doc: 'x limited to [0, 1]',
    inputs: [gen('x')],
    emit: (a, ctx) => `clamp(${a.x}, ${splat(ctx, '0.0')}, ${splat(ctx, '1.0')})`,
    js: map((x) => clamp(x, 0, 1)),
  }),
  pure({
    name: 'mix',
    category: 'range',
    doc: 'Linear interpolation: a at t = 0, b at t = 1',
    inputs: [gen('a'), gen('b'), gen('t')],
    emit: call('mix', 'a', 'b', 't'),
    js: map((a, b, t) => a + (b - a) * t),
  }),
  pure({
    name: 'step',
    category: 'range',
    doc: '0 where x < edge, otherwise 1',
    inputs: [gen('edge'), gen('x')],
    emit: call('step', 'edge', 'x'),
    js: map((edge, x) => (x < edge ? 0 : 1)),
  }),
  pure({
    name: 'smoothstep',
    category: 'range',
    doc: 'Smooth 0 → 1 as x goes from lo to hi. lo must be below hi.',
    inputs: [gen('lo'), gen('hi'), gen('x')],
    emit: call('smoothstep', 'lo', 'hi', 'x'),
    js: map(smoothstep),
  }),

  pure({
    name: 'length',
    category: 'vector',
    doc: 'Length of v',
    inputs: [gen('v')],
    result: 'float',
    emit: call('length', 'v'),
    js: (v) => [Math.hypot(...v)],
  }),
  pure({
    name: 'distance',
    category: 'vector',
    doc: 'Distance between a and b',
    inputs: [gen('a'), gen('b')],
    result: 'float',
    emit: call('distance', 'a', 'b'),
    js: (a, b) => {
      const [x, y] = broadcast([a, b]);
      return [Math.hypot(...x.map((v, i) => v - y[i]))];
    },
  }),
  pure({
    name: 'dot',
    category: 'vector',
    doc: 'Dot product',
    inputs: [gen('a'), gen('b')],
    result: 'float',
    emit: (a, ctx) => (ctx.types.width === 1 ? `(${a.a} * ${a.b})` : `dot(${a.a}, ${a.b})`),
    js: (a, b) => {
      const [x, y] = broadcast([a, b]);
      return [dotJs(x, y)];
    },
  }),
  pure({
    name: 'cross',
    category: 'vector',
    doc: 'Cross product of two vec3',
    inputs: [
      { name: 'a', type: 'vec3' },
      { name: 'b', type: 'vec3' },
    ],
    result: 'vec3',
    emit: call('cross', 'a', 'b'),
    js: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  }),
  pure({
    name: 'normalize',
    category: 'vector',
    doc: 'v scaled to length 1',
    inputs: [gen('v')],
    emit: (a, ctx) => (ctx.types.width === 1 ? `sign(${a.v})` : `normalize(${a.v})`),
    js: (v) => {
      const l = Math.hypot(...v);
      return v.map((x) => x / l);
    },
  }),
  pure({
    name: 'reflect',
    category: 'vector',
    doc: 'Reflects direction i off a surface with normal n (n should be normalized)',
    inputs: [gen('i'), gen('n')],
    emit: (a, ctx) =>
      ctx.types.width === 1
        ? `(${a.i} - 2.0 * ${a.n} * ${a.i} * ${a.n})`
        : `reflect(${a.i}, ${a.n})`,
    js: (i, n) => {
      const [x, y] = broadcast([i, n]);
      const d = 2 * dotJs(y, x);
      return x.map((v, k) => v - d * y[k]);
    },
  }),

  {
    kind: 'core',
    name: 'compare',
    category: 'logic',
    doc: 'Per component: 1 where the comparison holds, otherwise 0',
    inputs: [gen('a'), gen('b'), { name: 'mode', type: 'enum', options: COMPARE }],
    result: 'gen',
    eval: 'pure',
    emit: (a) => compareEmit[a.mode as CompareMode](a.a, a.b),
    js: (args, consts) => {
      const test = compareJs[consts.mode as CompareMode];
      return map((a, b) => (test(a, b) ? 1 : 0))(args.a, args.b);
    },
  },
  {
    kind: 'core',
    name: 'select',
    category: 'logic',
    doc: 'Per component: a where cond ≥ 0.5, otherwise b. Both sides are always evaluated.',
    inputs: [gen('cond'), gen('a'), gen('b')],
    result: 'gen',
    eval: 'pure',
    emit: (a, ctx) => {
      const half = splat(ctx, '0.5');
      if (ctx.target === 'wgsl') {
        return `select(${a.b}, ${a.a}, ${a.cond} >= ${half})`;
      }
      if (ctx.types.width === 1) {
        return `(${a.cond} >= 0.5 ? ${a.a} : ${a.b})`;
      }
      return ctx.target === 'glsl300'
        ? `mix(${a.b}, ${a.a}, greaterThanEqual(${a.cond}, ${half}))`
        : `mix(${a.b}, ${a.a}, step(${half}, ${a.cond}))`;
    },
    js: (args) => map((c, a, b) => (c >= 0.5 ? a : b))(args.cond, args.a, args.b),
  },

  ...(['dFdx', 'dFdy', 'fwidth'] as const).map(
    (name): CoreOp => ({
      kind: 'core',
      name,
      category: 'derivative',
      doc: {
        dFdx: 'Change of x to the next pixel on the right. Fragment stage only.',
        dFdy: 'Change of x to the next pixel below. Fragment stage only.',
        fwidth: '|dFdx(x)| + |dFdy(x)|: how much x changes across one pixel. Fragment stage only.',
      }[name],
      inputs: [gen('x')],
      result: 'gen',
      eval: 'derivative',
      emit: (a, ctx) => {
        ctx.require('derivatives');
        if (ctx.target === 'wgsl') {
          return `${{ dFdx: 'dpdx', dFdy: 'dpdy', fwidth: 'fwidth' }[name]}(${a.x})`;
        }
        return name === 'dFdy' ? `(-dFdy(${a.x}))` : `${name}(${a.x})`;
      },
    }),
  ),

  {
    kind: 'core',
    name: 'sample',
    category: 'sampling',
    doc: 'Color of an image param at uv, as straight (not premultiplied) RGBA, with (0, 0) at the top left of the image. wrap decides what lies outside 0..1.',
    inputs: [
      { name: 'image', type: 'image' },
      { name: 'uv', type: 'vec2' },
      { name: 'wrap', type: 'enum', options: WRAP_MODES, default: 'transparent' },
    ],
    result: 'vec4',
    eval: 'sample',
    emit: (a, ctx) => {
      ctx.helper(`sample_${a.wrap}`);
      return `sg_sample_${a.wrap}(${a.image}, ${a.uv})`;
    },
  },
  {
    kind: 'core',
    name: 'size',
    category: 'sampling',
    doc: 'Size of an image param in texels',
    inputs: [{ name: 'image', type: 'image' }],
    result: 'vec2',
    eval: 'sample',
    emit: (a, ctx) => {
      if (ctx.target === 'wgsl') {
        return `vec2f(textureDimensions(${a.image}))`;
      }
      return ctx.target === 'glsl300' ? `vec2(textureSize(${a.image}, 0))` : ctx.imageSize(a.image);
    },
  },

  {
    kind: 'core',
    name: 'hash',
    category: 'random',
    doc: 'Pseudo-random value in [0, 1) for the integer cell containing p. Bit-identical on every target and in JavaScript, using only float arithmetic that is exact on every GPU (no integers, so it runs on WebGL1). Cells repeat every 4,194,304 per axis. Scale p first: hash(pixel) is per-pixel noise.',
    inputs: [gen('p')],
    result: 'float',
    eval: 'pure',
    emit: (a, ctx) => {
      ctx.helper(`hash${ctx.types.width}`);
      return `sg_hash${ctx.types.width}(${a.p})`;
    },
    js: (args) => [hashJs(args.p)],
  },
];
