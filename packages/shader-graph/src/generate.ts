import { collectHelpers } from './codegen/helpers';
import { getCoreOp } from './ops';
import type { Builtin, ConstArgs, EmitContext, Stage } from './ops/types';
import {
  isLiteral,
  literalWidth,
  normalizeSwizzle,
  parseRef,
  toVector,
  TYPE_BY_WIDTH,
  WIDTH,
} from './refs';
import type {
  CompiledGraph,
  Diagnostic,
  GeneratedShader,
  ImageBinding,
  InputValue,
  OutputName,
  ShaderTarget,
  UniformBinding,
  ValueType,
} from './types';

const ALIGN: Record<ValueType, number> = { float: 4, vec2: 8, vec3: 16, vec4: 16 };

const SIZE: Record<ValueType, number> = { float: 4, vec2: 8, vec3: 12, vec4: 16 };

const formatNumber = (n: number): string => {
  const text = Number.isInteger(n) && Math.abs(n) < 1e15 ? n.toFixed(1) : String(n);
  return n < 0 ? `(${text})` : text;
};

const typeName = (target: ShaderTarget, width: number): string => {
  if (target === 'wgsl') {
    return width === 1 ? 'f32' : `vec${width}f`;
  }
  return TYPE_BY_WIDTH[width];
};

const BUILTINS: Record<'glsl' | 'wgsl', Record<Stage, Record<Builtin, string>>> = {
  glsl: {
    vertex: {
      uv: 'sg_uv',
      resolution: 'sg_resolution',
      time: 'sg_time',
      position: 'vec3(sg_position, 0.0)',
      normal: 'vec3(0.0, 0.0, 1.0)',
    },
    fragment: {
      uv: 'sg_uv',
      resolution: 'sg_resolution',
      time: 'sg_time',
      position: 'vec3(sg_uv.x * 2.0 - 1.0, 1.0 - sg_uv.y * 2.0, 0.0)',
      normal: 'vec3(0.0, 0.0, 1.0)',
    },
  },
  wgsl: {
    vertex: {
      uv: 'sg_uv',
      resolution: 'sg.resolution',
      time: 'sg.time',
      position: 'vec3f(sg_position, 0.0)',
      normal: 'vec3f(0.0, 0.0, 1.0)',
    },
    fragment: {
      uv: 'sg_uv',
      resolution: 'sg.resolution',
      time: 'sg.time',
      position: 'vec3f(sg_uv.x * 2.0 - 1.0, 1.0 - sg_uv.y * 2.0, 0.0)',
      normal: 'vec3f(0.0, 0.0, 1.0)',
    },
  },
};

export function generate(compiled: CompiledGraph, target: ShaderTarget): GeneratedShader {
  const { program } = compiled;
  const wgsl = target === 'wgsl';
  const warnings: Diagnostic[] = [];
  for (const name of Object.keys(program.outputs) as OutputName[]) {
    if (name !== 'color' && name !== 'position') {
      warnings.push({
        code: 'target',
        port: name,
        message: `output "${name}" only applies to lit three.js materials; ${target} ignores it`,
      });
    }
  }
  const color = program.outputs.color;
  if (color === undefined) {
    throw new Error(
      `${target} needs a "color" output; graphs with only surface outputs are for three.js materials`,
    );
  }

  const index = new Map(program.nodes.map((n) => [n.id, n]));
  const names = new Map<string, string>();
  program.nodes.forEach((n, i) => names.set(n.id, n.id.includes('__') ? `v${i}` : `v${i}_${n.id}`));
  const params = new Map(program.params.map((p) => [p.id, p]));
  const extensions = new Set<string>();
  const vec = (width: number) => typeName(target, width);

  const expr = (value: InputValue, promote = 1): string => {
    let text: string;
    let width: number;
    if (isLiteral(value)) {
      width = literalWidth(value);
      text = Array.isArray(value)
        ? `${vec(width)}(${value.map(formatNumber).join(', ')})`
        : formatNumber(value);
    } else {
      const ref = parseRef(value);
      if (!ref) {
        return value;
      }
      let base: string;
      let type: ValueType;
      if (ref.kind === 'node') {
        base = names.get(ref.id) as string;
        type = index.get(ref.id)?.type ?? 'float';
      } else {
        const param = params.get(ref.id);
        if (param?.type === 'image') {
          return `t_${ref.id}`;
        }
        base = wgsl ? `sg.u_${ref.id}` : `u_${ref.id}`;
        type = (param?.type ?? 'float') as ValueType;
      }
      text = ref.swizzle ? `${base}.${normalizeSwizzle(ref.swizzle)}` : base;
      width = ref.swizzle ? ref.swizzle.length : WIDTH[type];
    }
    return promote > 1 && width === 1 ? `${vec(promote)}(${text})` : text;
  };

  const emitStage = (stage: Stage) => {
    const helpers = new Set<string>();
    const lines: string[] = [];
    for (const id of program.stages[stage]) {
      const node = index.get(id);
      const op = node && getCoreOp(node.op);
      if (!node || !op) {
        continue;
      }
      const types = { result: node.type, width: node.width, inputs: node.inputs };
      const context: EmitContext = {
        target,
        stage,
        types,
        vec,
        builtin: (name) => BUILTINS[wgsl ? 'wgsl' : 'glsl'][stage][name],
        imageSize: (texture) => `s_${texture.replace(/^t_/, '')}`,
        helper: (name) => helpers.add(name),
        require: () => {
          if (target === 'glsl100') {
            extensions.add('OES_standard_derivatives');
          }
        },
      };
      const consts: ConstArgs = {};
      const args: Record<string, string> = {};
      for (const port of op.inputs) {
        const value = node.in[port.name];
        if (value === undefined) {
          continue;
        }
        if (port.type === 'enum' || port.type === 'int' || port.type === 'numbers') {
          consts[port.name] = value as string | number | number[];
          args[port.name] = String(value);
        } else {
          args[port.name] = expr(value, port.type === 'gen' && !op.parts ? node.width : 1);
        }
      }
      const code = op.emit(args, context);
      const name = names.get(id);
      const declared = vec(WIDTH[node.type]);
      lines.push(
        wgsl ? `  let ${name}: ${declared} = ${code};` : `  ${declared} ${name} = ${code};`,
      );
    }
    return { helpers, lines };
  };

  const vertex = emitStage('vertex');
  const fragment = emitStage('fragment');
  const position = program.outputs.position;
  const deforms = position !== undefined;
  const positionExpr = deforms
    ? expr(position)
    : wgsl
      ? 'vec3f(sg_position, 0.0)'
      : 'vec3(sg_position, 0.0)';

  const valueParams = program.params.filter((p) => p.type !== 'image');
  const imageParams = program.params.filter((p) => p.type === 'image');
  let offset = 12;
  const uniforms: UniformBinding[] = valueParams.map((p) => {
    const type = p.type as ValueType;
    offset = Math.ceil(offset / ALIGN[type]) * ALIGN[type];
    const binding: UniformBinding = {
      param: p.id,
      name: `u_${p.id}`,
      type,
      default: toVector(p.default ?? 0, WIDTH[type]),
      ...(wgsl ? { offset } : {}),
    };
    offset += SIZE[type];
    return binding;
  });
  const images: ImageBinding[] = imageParams.map((p, i) => ({
    param: p.id,
    name: `t_${p.id}`,
    ...(wgsl ? { binding: i + 2 } : {}),
    ...(target === 'glsl100' ? { sizeUniform: `s_${p.id}` } : {}),
  }));

  if (wgsl) {
    const code = [
      'struct SgUniforms {',
      '  resolution: vec2f,',
      '  time: f32,',
      ...uniforms.map((u) => `  ${u.name}: ${vec(WIDTH[u.type])},`),
      '}',
      '@group(0) @binding(0) var<uniform> sg: SgUniforms;',
      '@group(0) @binding(1) var sg_sampler: sampler;',
      ...images.map(
        (img) => `@group(0) @binding(${img.binding}) var ${img.name}: texture_2d<f32>;`,
      ),
      'struct SgVaryings {',
      '  @builtin(position) clip: vec4f,',
      '  @location(0) uv: vec2f,',
      '}',
      ...collectHelpers(new Set([...vertex.helpers, ...fragment.helpers]), target, 'fragment'),
      '@vertex',
      'fn sg_vertex(@location(0) sg_position: vec2f) -> SgVaryings {',
      '  let sg_uv = vec2f(sg_position.x * 0.5 + 0.5, 0.5 - sg_position.y * 0.5);',
      ...vertex.lines,
      `  let sg_p: vec3f = ${positionExpr};`,
      '  var o: SgVaryings;',
      '  o.clip = vec4f(sg_p.xy, 0.5 - sg_p.z * 0.25, 1.0);',
      '  o.uv = sg_uv;',
      '  return o;',
      '}',
      '@fragment',
      'fn sg_fragment(v: SgVaryings) -> @location(0) vec4f {',
      '  let sg_uv = v.uv;',
      ...fragment.lines,
      `  let sg_out: vec4f = ${expr(color)};`,
      '  return vec4f(sg_out.rgb * sg_out.a, sg_out.a);',
      '}',
    ].join('\n');
    return {
      target,
      vertex: code,
      fragment: code,
      uniforms,
      images,
      uniformBufferSize: Math.ceil(offset / 16) * 16,
      extensions: [],
      deforms,
      warnings,
    };
  }

  const legacy = target === 'glsl100';
  const declarations = [
    'uniform vec2 sg_resolution;',
    'uniform float sg_time;',
    ...uniforms.map((u) => `uniform ${u.type} ${u.name};`),
    ...images.map((img) => `uniform sampler2D ${img.name};`),
    ...images.filter((img) => img.sizeUniform).map((img) => `uniform vec2 ${img.sizeUniform};`),
  ];
  const vertexSource = [
    ...(legacy ? [] : ['#version 300 es']),
    'precision highp float;',
    legacy ? 'attribute vec2 sg_position;' : 'in vec2 sg_position;',
    legacy ? 'varying vec2 sg_uv;' : 'out vec2 sg_uv;',
    ...declarations,
    ...collectHelpers(vertex.helpers, target, 'vertex'),
    'void main() {',
    '  sg_uv = vec2(sg_position.x * 0.5 + 0.5, 0.5 - sg_position.y * 0.5);',
    ...vertex.lines,
    `  vec3 sg_p = ${positionExpr};`,
    '  gl_Position = vec4(sg_p.xy, -sg_p.z * 0.5, 1.0);',
    '}',
  ].join('\n');
  const fragmentSource = [
    ...(legacy ? [] : ['#version 300 es']),
    ...(extensions.has('OES_standard_derivatives')
      ? ['#extension GL_OES_standard_derivatives : enable']
      : []),
    ...(legacy
      ? [
          '#ifdef GL_FRAGMENT_PRECISION_HIGH',
          'precision highp float;',
          '#else',
          'precision mediump float;',
          '#endif',
        ]
      : ['precision highp float;']),
    legacy ? 'varying vec2 sg_uv;' : 'in vec2 sg_uv;',
    ...(legacy ? [] : ['out vec4 sg_color;']),
    ...declarations,
    ...collectHelpers(fragment.helpers, target, 'fragment'),
    'void main() {',
    ...fragment.lines,
    `  vec4 sg_out = ${expr(color)};`,
    `  ${legacy ? 'gl_FragColor' : 'sg_color'} = vec4(sg_out.rgb * sg_out.a, sg_out.a);`,
    '}',
  ].join('\n');
  return {
    target,
    vertex: vertexSource,
    fragment: fragmentSource,
    uniforms,
    images,
    extensions: [...extensions],
    deforms,
    warnings,
  };
}
