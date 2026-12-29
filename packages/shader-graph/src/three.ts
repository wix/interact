import { HASH } from './codegen/helpers';
import { getCoreOp } from './ops';
import { isLiteral, literalWidth, normalizeSwizzle, parseRef, toVector, WIDTH } from './refs';
import type { RenderValues } from './renderers/shared';
import type { CompiledGraph, InputValue, OutputName, ProgramNode, ValueType } from './types';

export type TSLNode = any;

export type TSLModule = Record<string, any>;

type VectorClass = new (...values: number[]) => { set(...values: number[]): unknown };

export type ThreeNodesOptions = {
  tsl: TSLModule;
  three: { Vector2: VectorClass; Vector3: VectorClass; Vector4: VectorClass };
  images?: Record<string, unknown>;
};

export type ThreeNodes = {
  outputs: Partial<Record<OutputName, TSLNode>>;
  uniforms: Record<string, TSLNode>;
  update(values: RenderValues): void;
  applyTo(material: Record<string, unknown>): void;
};

type Args = Record<string, TSLNode>;

type Mapping = (args: Args, tsl: TSLModule, node: ProgramNode, helpers: Helpers) => TSLNode;

type Helpers = {
  uv(): TSLNode;
  sample(image: string, uv: TSLNode, wrap: string): TSLNode;
  size(image: string): TSLNode;
  vec(width: number, value: TSLNode): TSLNode;
};

const fn =
  (name: string, ...ports: string[]): Mapping =>
  (a, tsl) =>
    tsl[name](...ports.map((p) => a[p]));

const COMPARE: Record<string, (a: TSLNode, b: TSLNode, tsl: TSLModule) => TSLNode> = {
  lt: (a, b, t) => t.step(b, a).oneMinus(),
  le: (a, b, t) => t.step(a, b),
  gt: (a, b, t) => t.step(a, b).oneMinus(),
  ge: (a, b, t) => t.step(b, a),
  eq: (a, b, t) => t.step(b, a).mul(t.step(a, b)),
  ne: (a, b, t) => t.step(b, a).mul(t.step(a, b)).oneMinus(),
};

const LIMB = 1 / 2048;
const WORD = 1 / 4194304;

const mod22 = (x: TSLNode, tsl: TSLModule) => x.sub(tsl.floor(x.mul(WORD)).mul(4194304));

const mulmod = (v: TSLNode, m: number, tsl: TSLModule) => {
  const m1 = Math.floor(m / 2048);
  const m0 = m - m1 * 2048;
  const v1 = tsl.floor(v.mul(LIMB));
  const v0 = v.sub(v1.mul(2048));
  const mid = v1.mul(m0).add(v0.mul(m1));
  const wrapped = mid.sub(tsl.floor(mid.mul(LIMB)).mul(2048));
  return mod22(v0.mul(m0).add(wrapped.mul(2048)), tsl);
};

const round = (v: TSLNode, tsl: TSLModule) => {
  const a = mulmod(v, HASH.a, tsl);
  const b = mulmod(mod22(a.add(tsl.floor(a.mul(LIMB))), tsl), HASH.b, tsl);
  return mod22(b.add(tsl.floor(b.mul(LIMB))), tsl);
};

const hash = (p: TSLNode, width: number, tsl: TSLModule) => {
  const axes = width === 1 ? [p] : ['x', 'y', 'z', 'w'].slice(0, width).map((axis) => p[axis]);
  let h: TSLNode = tsl.float(HASH.seed);
  for (const c of axes) {
    h = round(mod22(h.add(mod22(tsl.floor(c), tsl)), tsl), tsl);
  }
  return h.mul(WORD);
};

export const THREE_MAPPINGS: Record<string, Mapping> = {
  uv: (_a, _t, _n, h) => h.uv(),
  pixel: (_a, t, _n, h) => h.uv().mul(t.screenSize),
  resolution: (_a, t) => t.screenSize,
  aspect: (_a, t) => t.vec2(t.screenSize.x.div(t.screenSize.y), 1),
  time: (_a, t) => t.time,
  position: (_a, t) => t.positionGeometry,
  normal: (_a, t) => t.normalGeometry,
  vec2: (a, t) => t.vec2(...['x', 'y'].filter((k) => a[k] !== undefined).map((k) => a[k])),
  vec3: (a, t) => t.vec3(...['x', 'y', 'z'].filter((k) => a[k] !== undefined).map((k) => a[k])),
  vec4: (a, t) =>
    t.vec4(...['x', 'y', 'z', 'w'].filter((k) => a[k] !== undefined).map((k) => a[k])),
  add: fn('add', 'a', 'b'),
  sub: fn('sub', 'a', 'b'),
  mul: fn('mul', 'a', 'b'),
  div: fn('div', 'a', 'b'),
  mod: (a, t) => a.a.sub(a.b.mul(t.floor(a.a.div(a.b)))),
  min: fn('min', 'a', 'b'),
  max: fn('max', 'a', 'b'),
  abs: fn('abs', 'x'),
  sign: fn('sign', 'x'),
  floor: fn('floor', 'x'),
  ceil: fn('ceil', 'x'),
  fract: fn('fract', 'x'),
  trunc: fn('trunc', 'x'),
  pow: fn('pow', 'a', 'b'),
  exp: fn('exp', 'x'),
  exp2: fn('exp2', 'x'),
  log: fn('log', 'x'),
  log2: fn('log2', 'x'),
  sqrt: fn('sqrt', 'x'),
  inversesqrt: fn('inverseSqrt', 'x'),
  sin: fn('sin', 'x'),
  cos: fn('cos', 'x'),
  tan: fn('tan', 'x'),
  asin: fn('asin', 'x'),
  acos: fn('acos', 'x'),
  atan: fn('atan', 'x'),
  atan2: fn('atan', 'y', 'x'),
  clamp: fn('clamp', 'x', 'lo', 'hi'),
  saturate: fn('saturate', 'x'),
  mix: fn('mix', 'a', 'b', 't'),
  step: fn('step', 'edge', 'x'),
  smoothstep: fn('smoothstep', 'lo', 'hi', 'x'),
  length: fn('length', 'v'),
  distance: fn('distance', 'a', 'b'),
  dot: (a, t, n) =>
    n.inputs.a === 'float' && n.inputs.b === 'float' ? a.a.mul(a.b) : t.dot(a.a, a.b),
  cross: fn('cross', 'a', 'b'),
  normalize: (a, t, n) => (n.width === 1 ? t.sign(a.v) : t.normalize(a.v)),
  reflect: fn('reflect', 'i', 'n'),
  compare: (a, t, n) => COMPARE[String(n.in.mode)](a.a, a.b, t),
  select: (a, t, n, h) =>
    n.width === 1
      ? t.select(a.cond.greaterThanEqual(0.5), a.a, a.b)
      : t.mix(a.b, a.a, t.step(h.vec(n.width, 0.5), a.cond)),
  dFdx: fn('dFdx', 'x'),
  dFdy: (a, t) => t.dFdy(a.x).negate(),
  fwidth: fn('fwidth', 'x'),
  sample: (a, _t, n, h) =>
    h.sample(String(parseRef(String(n.in.image))?.id), a.uv, String(n.in.wrap ?? 'transparent')),
  size: (_a, _t, n, h) => h.size(String(parseRef(String(n.in.image))?.id)),
  hash: (a, t, n) => hash(a.p, WIDTH[n.inputs.p as ValueType], t),
};

export function createThreeNodes(
  compiled: CompiledGraph,
  { tsl, three, images = {} }: ThreeNodesOptions,
): ThreeNodes {
  const { program } = compiled;
  const params = new Map(program.params.map((p) => [p.id, p]));
  const vectors: Record<number, VectorClass> = {
    2: three.Vector2,
    3: three.Vector3,
    4: three.Vector4,
  };
  const uniforms: Record<string, TSLNode> = {};
  for (const param of program.params) {
    if (param.type === 'image') {
      continue;
    }
    const value = toVector(param.default ?? 0, WIDTH[param.type]);
    uniforms[param.id] = tsl.uniform(
      value.length === 1 ? value[0] : new vectors[value.length](...value),
    );
  }
  const imageFor = (id: string) => {
    const image = images[id];
    if (!image) {
      throw new Error(`shader-graph: pass a three.js texture for image param "${id}"`);
    }
    return image;
  };
  const helpers: Helpers = {
    uv: () => tsl.vec2(tsl.uv().x, tsl.uv().y.oneMinus()),
    vec: (width, value) => (width === 1 ? tsl.float(value) : tsl[`vec${width}`](value)),
    sample: (image, uv, wrap) => {
      const zero = tsl.vec2(0, 0);
      const one = tsl.vec2(1, 1);
      const p =
        wrap === 'clamp'
          ? tsl.clamp(uv, zero, one)
          : wrap === 'repeat'
            ? tsl.fract(uv)
            : wrap === 'mirror'
              ? tsl.abs(uv.sub(tsl.floor(uv.div(2)).mul(2)).sub(1)).oneMinus()
              : uv;
      const color = tsl.texture(imageFor(image), tsl.vec2(p.x, p.y.oneMinus()));
      if (wrap !== 'transparent') {
        return color;
      }
      const inside = tsl.step(zero, uv).mul(tsl.step(uv, one));
      return color.mul(inside.x).mul(inside.y);
    },
    size: (image) => tsl.vec2(tsl.textureSize(tsl.texture(imageFor(image)), 0)),
  };

  const nodes = new Map<string, TSLNode>();
  const index = new Map(program.nodes.map((n) => [n.id, n]));
  const value = (input: InputValue, promote = 1): TSLNode => {
    let node: TSLNode;
    let width: number;
    if (isLiteral(input)) {
      width = literalWidth(input);
      node = Array.isArray(input) ? tsl[`vec${width}`](...input) : tsl.float(input);
    } else {
      const ref = parseRef(input);
      if (!ref) {
        return input;
      }
      const base = ref.kind === 'node' ? nodes.get(ref.id) : uniforms[ref.id];
      const type = ref.kind === 'node' ? index.get(ref.id)?.type : params.get(ref.id)?.type;
      node = ref.swizzle ? base[normalizeSwizzle(ref.swizzle)] : base;
      width = ref.swizzle ? ref.swizzle.length : WIDTH[(type ?? 'float') as ValueType];
    }
    return promote > 1 && width === 1 ? helpers.vec(promote, node) : node;
  };

  const live = new Set([...program.stages.vertex, ...program.stages.fragment]);
  for (const node of program.nodes) {
    if (!live.has(node.id)) {
      continue;
    }
    const op = getCoreOp(node.op);
    const mapping = THREE_MAPPINGS[node.op];
    if (!op || !mapping) {
      throw new Error(`shader-graph: no three.js mapping for ${node.op}`);
    }
    const args: Args = {};
    for (const port of op.inputs) {
      const input = node.in[port.name];
      if (
        input === undefined ||
        port.type === 'enum' ||
        port.type === 'int' ||
        port.type === 'numbers' ||
        port.type === 'image'
      ) {
        continue;
      }
      args[port.name] = value(input, port.type === 'gen' && !op.parts ? node.width : 1);
    }
    nodes.set(node.id, mapping(args, tsl, node, helpers));
  }

  const outputs: Partial<Record<OutputName, TSLNode>> = {};
  for (const [name, input] of Object.entries(program.outputs) as [OutputName, InputValue][]) {
    outputs[name] = value(input);
  }

  return {
    outputs,
    uniforms,
    update(values: RenderValues) {
      for (const [id, uniform] of Object.entries(uniforms)) {
        const next = values[id];
        if (next === undefined) {
          continue;
        }
        if (typeof uniform.value === 'number') {
          uniform.value = Array.isArray(next) ? next[0] : next;
        } else {
          uniform.value.set(...toVector(next, WIDTH[params.get(id)?.type as ValueType]));
        }
      }
    },
    applyTo(material: Record<string, unknown>) {
      if (outputs.color) {
        material.colorNode = outputs.color;
      }
      if (outputs.position) {
        material.positionNode = outputs.position;
      }
      if (outputs.normal) {
        material.normalNode = tsl.transformNormalToView
          ? tsl.transformNormalToView(outputs.normal)
          : outputs.normal;
      }
      if (outputs.roughness) {
        material.roughnessNode = outputs.roughness;
      }
      if (outputs.metalness) {
        material.metalnessNode = outputs.metalness;
      }
      if (outputs.emissive) {
        material.emissiveNode = outputs.emissive;
      }
    },
  };
}
