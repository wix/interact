import type { Stage, Target } from '../ops/types';

export const HASH = { seed: 1013904, a: 1696693, b: 3083057 } as const;

const LIMB = '0.00048828125';
const WORD = '0.0000002384185791015625';

const hashBody = (width: number, wgsl: boolean): string => {
  const axes = ['x', 'y', 'z', 'w'].slice(0, width);
  const vec = wgsl ? (width === 1 ? 'f32' : `vec${width}f`) : width === 1 ? 'float' : `vec${width}`;
  const steps = axes.map(
    (axis) => `  h = sg_round(sg_mod22(h + sg_mod22(floor(${width === 1 ? 'p' : `p.${axis}`}))));`,
  );
  return wgsl
    ? `fn sg_hash${width}(p: ${vec}) -> f32 {
  var h: f32 = ${HASH.seed}.0;
${steps.join('\n')}
  return h * ${WORD};
}`
    : `float sg_hash${width}(${vec} p) {
  float h = ${HASH.seed}.0;
${steps.join('\n')}
  return h * ${WORD};
}`;
};

const fn = (wgsl: boolean, name: string, args: string, body: string) =>
  wgsl
    ? `fn ${name}(${args.replace(/float (\w+)/g, '$1: f32')}) -> f32 {\n${body.replace(/\bfloat (\w+) =/g, 'let $1 =')}\n}`
    : `float ${name}(${args}) {\n${body}\n}`;

type Helper = { deps?: string[]; code: (target: Target, stage: Stage) => string };

const lookup = (target: Target, stage: Stage, texture: string, uv: string) => {
  if (target === 'wgsl') {
    return `textureSampleLevel(${texture}, sg_sampler, ${uv}, 0.0)`;
  }
  if (target === 'glsl300') {
    return `textureLod(${texture}, ${uv}, 0.0)`;
  }
  return stage === 'vertex'
    ? `texture2DLod(${texture}, ${uv}, 0.0)`
    : `texture2D(${texture}, ${uv})`;
};

const sampler = (wrap: string, uv: (target: Target) => string, mask = false): Helper => ({
  deps: ['unpremultiply'],
  code: (target, stage) => {
    const body = `sg_unpremultiply(${lookup(target, stage, 't', uv(target))})`;
    if (target === 'wgsl') {
      return mask
        ? `fn sg_sample_${wrap}(t: texture_2d<f32>, p: vec2f) -> vec4f {
  let inside = step(vec2f(0.0), p) * step(p, vec2f(1.0));
  return ${body} * inside.x * inside.y;
}`
        : `fn sg_sample_${wrap}(t: texture_2d<f32>, p: vec2f) -> vec4f {
  return ${body};
}`;
    }
    return mask
      ? `vec4 sg_sample_${wrap}(sampler2D t, vec2 p) {
  vec2 inside = step(vec2(0.0), p) * step(p, vec2(1.0));
  return ${body} * inside.x * inside.y;
}`
      : `vec4 sg_sample_${wrap}(sampler2D t, vec2 p) {
  return ${body};
}`;
  },
});

export const HELPERS: Record<string, Helper> = {
  mod22: {
    code: (target) =>
      fn(target === 'wgsl', 'sg_mod22', 'float x', `  return x - 4194304.0 * floor(x * ${WORD});`),
  },
  mulmod: {
    deps: ['mod22'],
    code: (target) =>
      fn(
        target === 'wgsl',
        'sg_mulmod',
        'float v, float m1, float m0',
        [
          `  float v1 = floor(v * ${LIMB});`,
          '  float v0 = v - 2048.0 * v1;',
          '  float mid = v1 * m0 + v0 * m1;',
          `  float wrapped = mid - 2048.0 * floor(mid * ${LIMB});`,
          '  return sg_mod22(v0 * m0 + 2048.0 * wrapped);',
        ].join('\n'),
      ),
  },
  round: {
    deps: ['mulmod'],
    code: (target) => {
      const split = (m: number) => `${Math.floor(m / 2048)}.0, ${m % 2048}.0`;
      return fn(
        target === 'wgsl',
        'sg_round',
        'float v',
        [
          `  float a = sg_mulmod(v, ${split(HASH.a)});`,
          `  float b = sg_mulmod(sg_mod22(a + floor(a * ${LIMB})), ${split(HASH.b)});`,
          `  return sg_mod22(b + floor(b * ${LIMB}));`,
        ].join('\n'),
      );
    },
  },
  ...Object.fromEntries(
    [1, 2, 3, 4].map((w) => [
      `hash${w}`,
      { deps: ['round'], code: (target: Target) => hashBody(w, target === 'wgsl') },
    ]),
  ),
  unpremultiply: {
    code: (target) =>
      target === 'wgsl'
        ? 'fn sg_unpremultiply(c: vec4f) -> vec4f {\n  return vec4f(c.rgb / max(c.a, 0.000001), c.a);\n}'
        : 'vec4 sg_unpremultiply(vec4 c) {\n  return vec4(c.rgb / max(c.a, 0.000001), c.a);\n}',
  },
  sample_transparent: sampler('transparent', () => 'p', true),
  sample_clamp: sampler('clamp', (t) =>
    t === 'wgsl' ? 'clamp(p, vec2f(0.0), vec2f(1.0))' : 'clamp(p, 0.0, 1.0)',
  ),
  sample_repeat: sampler('repeat', () => 'fract(p)'),
  sample_mirror: sampler('mirror', (t) =>
    t === 'wgsl' ? '(1.0 - abs(p - 2.0 * floor(p / 2.0) - 1.0))' : '(1.0 - abs(mod(p, 2.0) - 1.0))',
  ),
};

export const collectHelpers = (names: Iterable<string>, target: Target, stage: Stage): string[] => {
  const ordered: string[] = [];
  const visit = (name: string) => {
    if (ordered.includes(name)) {
      return;
    }
    HELPERS[name].deps?.forEach(visit);
    ordered.push(name);
  };
  for (const name of names) {
    visit(name);
  }
  return ordered.map((name) => HELPERS[name].code(target, stage));
};

const mod22 = (x: number) => x - 4194304 * Math.floor(x / 4194304);

const mulmod = (v: number, m: number) => {
  const v1 = Math.floor(v / 2048);
  const v0 = v - 2048 * v1;
  const m1 = Math.floor(m / 2048);
  const m0 = m - 2048 * m1;
  const mid = v1 * m0 + v0 * m1;
  return mod22(v0 * m0 + 2048 * (mid - 2048 * Math.floor(mid / 2048)));
};

const round = (v: number) => {
  const a = mulmod(v, HASH.a);
  const b = mulmod(mod22(a + Math.floor(a / 2048)), HASH.b);
  return mod22(b + Math.floor(b / 2048));
};

export const hashJs = (p: number[]): number => {
  let h: number = HASH.seed;
  for (const c of p) {
    h = round(mod22(h + mod22(Math.floor(c))));
  }
  return h / 4194304;
};
