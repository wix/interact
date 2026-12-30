import { describe, expect, it } from 'vitest';
import { compile, generate } from '../src';
import type { CompiledGraph, ShaderGraph } from '../src';
import { curl, lens, lit } from './fixtures';
import { opCases } from './opGraphs';

const compiled = (graph: ShaderGraph): CompiledGraph => {
  const result = compile(graph);
  if (!result.ok) {
    throw new Error(result.errors.map((e) => e.message).join('\n'));
  }
  return result;
};

const derivative: ShaderGraph = {
  nodes: [
    { id: 'u', op: 'uv' },
    { id: 'w', op: 'fwidth', in: { x: '@u.x' } },
    { id: 't', op: 'trunc', in: { x: '@w' } },
    { id: 'c', op: 'vec4', in: { x: '@t', y: '@w', z: 0, w: 1 } },
  ],
  output: '@c',
};

describe('generate', () => {
  it('emits every op case for every target', () => {
    const cases = opCases();
    expect(cases.length).toBeGreaterThan(400);
    for (const { name, graph } of cases) {
      for (const target of ['glsl100', 'glsl300', 'wgsl'] as const) {
        expect(() => generate(compiled(graph), target), `${name} → ${target}`).not.toThrow();
      }
    }
  });

  it('writes WebGL1 GLSL with the extensions it needs', () => {
    const shader = generate(compiled(derivative), 'glsl100');
    expect(shader.extensions).toEqual(['OES_standard_derivatives']);
    expect(shader.fragment).toContain('#extension GL_OES_standard_derivatives : enable');
    expect(shader.fragment).not.toContain('#version');
    expect(shader.fragment).not.toContain('trunc(');
    expect(shader.fragment).toContain('gl_FragColor');
  });

  it('writes WebGL2 GLSL with explicit-LOD sampling', () => {
    const shader = generate(compiled(lens), 'glsl300');
    expect(shader.fragment.startsWith('#version 300 es')).toBe(true);
    expect(shader.fragment).toContain('textureLod(');
    expect(shader.extensions).toEqual([]);
  });

  it('writes WGSL without GLSL-only spellings', () => {
    const shader = generate(
      compiled({
        nodes: [
          { id: 'u', op: 'uv' },
          { id: 'm', op: 'mod', in: { a: '@u.x', b: 0.25 } },
          { id: 'a', op: 'atan2', in: { y: '@u.y', x: '@u.x' } },
          { id: 'i', op: 'inversesqrt', in: { x: '@a' } },
          { id: 'd', op: 'dFdy', in: { x: '@m' } },
          { id: 'c', op: 'vec4', in: { x: '@m', y: '@a', z: '@i', w: '@d' } },
        ],
        output: '@c',
      }),
      'wgsl',
    );
    expect(shader.fragment).not.toMatch(/\bmod\(/);
    expect(shader.fragment).toContain('atan2(');
    expect(shader.fragment).toContain('inverseSqrt(');
    expect(shader.fragment).toContain('dpdy(');
    expect(shader.vertex).toBe(shader.fragment);
  });

  it('lays out the WGSL uniform buffer with WGSL alignment', () => {
    const shader = generate(
      compiled({
        params: [
          { id: 'a', type: 'float' },
          { id: 'b', type: 'vec3' },
          { id: 'c', type: 'vec2' },
        ],
        nodes: [
          { id: 'v', op: 'vec4', in: { x: '$b', y: '$a' } },
          { id: 'w', op: 'add', in: { a: '@v.xy', b: '$c' } },
        ],
        output: '@v',
      }),
      'wgsl',
    );
    expect(shader.uniforms.map((u) => u.offset)).toEqual([12, 16, 32]);
    expect(shader.uniformBufferSize).toBe(48);
  });

  it('flags image size uniforms only on WebGL1', () => {
    const graph = compiled({
      params: [{ id: 'source', type: 'image' }],
      nodes: [
        { id: 's', op: 'size', in: { image: '$source' } },
        { id: 'c', op: 'vec4', in: { x: '@s', y: [0, 1] } },
      ],
      output: '@c',
    });
    expect(generate(graph, 'glsl100').images[0].sizeUniform).toBe('s_source');
    expect(generate(graph, 'glsl300').images[0].sizeUniform).toBeUndefined();
    expect(generate(graph, 'wgsl').images[0].binding).toBe(2);
  });

  it('deforms in the vertex stage', () => {
    const shader = generate(compiled(curl), 'glsl300');
    expect(shader.deforms).toBe(true);
    expect(shader.vertex).toContain('vec3 sg_p = v');
    expect(shader.vertex).not.toContain('sg_sample');
  });

  it('warns about lit outputs and needs a color output', () => {
    expect(generate(compiled(lit), 'glsl300').warnings.map((w) => w.port)).toEqual([
      'roughness',
      'metalness',
    ]);
    const surfaceOnly = compiled({ nodes: [], outputs: { roughness: 0.5 } });
    expect(() => generate(surfaceOnly, 'wgsl')).toThrow(/color/);
  });
});
