import { describe, expect, it } from 'vitest';
import { compile, evaluate, evaluateOutput, locateSamples } from '../src';
import type { CompiledGraph, ShaderGraph } from '../src';
import { hashJs } from '../src/codegen/helpers';
import { lens } from './fixtures';

const compiled = (graph: ShaderGraph): CompiledGraph => {
  const result = compile(graph);
  if (!result.ok) {
    throw new Error(result.errors.map((e) => e.message).join('\n'));
  }
  return result;
};

const env = { uv: [0.25, 0.75] as [number, number], resolution: [200, 100] as [number, number] };

const single = (op: string, inputs: Record<string, unknown>) =>
  compiled({
    params: [{ id: 'k', type: 'float', default: 0 }],
    nodes: [
      { id: 'u', op: 'uv' },
      { id: 'n', op, in: inputs as never },
    ],
    output: [0, 0, 0, 1],
  });

describe('evaluate', () => {
  it.each<[string, Record<string, unknown>, number[]]>([
    ['mod', { a: -0.5, b: 2 }, [1.5]],
    ['atan2', { y: 1, x: -1 }, [(3 * Math.PI) / 4]],
    ['smoothstep', { lo: 0, hi: 1, x: 0.25 }, [0.15625]],
    ['trunc', { x: -1.5 }, [-1]],
    ['compare', { a: [1, 2], b: [2, 2], mode: 'le' }, [1, 1]],
    ['compare', { a: [1, 2], b: [2, 2], mode: 'gt' }, [0, 0]],
    ['select', { cond: [1, 0], a: [5, 5], b: [7, 7] }, [5, 7]],
    ['reflect', { i: [1, -1], n: [0, 1] }, [1, 1]],
    ['math/remap', { x: 5, inMin: 0, inMax: 10, outMin: 0, outMax: 1 }, [0.5]],
    ['math/pingpong', { x: 1.5, length: 1 }, [0.5]],
  ])('computes %s', (op, inputs, expected) => {
    const result = evaluate(single(op, inputs), '@n', env);
    result.forEach((v, i) => expect(v).toBeCloseTo(expected[i], 6));
  });

  it('reads builtins and param values', () => {
    const graph = compiled({
      params: [{ id: 'k', type: 'float', default: 2 }],
      nodes: [
        { id: 'p', op: 'pixel' },
        { id: 'a', op: 'aspect' },
        { id: 'm', op: 'mul', in: { a: '@p.x', b: '$k' } },
      ],
      output: [0, 0, 0, 1],
    });
    expect(evaluate(graph, '@p', env)).toEqual([50, 75]);
    expect(evaluate(graph, '@a', env)).toEqual([2, 1]);
    expect(evaluate(graph, '@m', { ...env, values: { k: 3 } })).toEqual([150]);
  });

  it('takes derivatives by finite differences', () => {
    const graph = compiled({
      nodes: [
        { id: 'u', op: 'uv' },
        { id: 'w', op: 'fwidth', in: { x: '@u.x' } },
        { id: 'dy', op: 'dFdy', in: { x: '@u.y' } },
      ],
      output: [0, 0, 0, 1],
    });
    expect(evaluate(graph, '@w', env)[0]).toBeCloseTo(1 / 200, 9);
    expect(evaluate(graph, '@dy', env)[0]).toBeCloseTo(1 / 100, 9);
  });

  it('hashes deterministically into [0, 1) with many distinct values', () => {
    const values = new Set<number>();
    for (let x = 0; x < 289; x++) {
      for (let y = 0; y < 64; y++) {
        const h = hashJs([x, y]);
        expect(h).toBeGreaterThanOrEqual(0);
        expect(h).toBeLessThan(1);
        values.add(h);
      }
    }
    expect(values.size).toBeGreaterThan(289 * 64 * 0.9);
    expect(hashJs([3.7, -12.2])).toBe(hashJs([3, -13]));
    expect(hashJs([5, 5])).toBe(hashJs([5 + 4194304, 5 - 4194304]));
  });

  it('maps the pointer through a lens to the source pixel', () => {
    const graph = compiled(lens);
    const values = { pointer: [0.3, 0.6] };
    const [center] = locateSamples(graph, { uv: [0.3, 0.6], resolution: [800, 500], values });
    expect(center.uv?.[0]).toBeCloseTo(0.3, 9);
    expect(center.uv?.[1]).toBeCloseTo(0.6, 9);
    const [near] = locateSamples(graph, { uv: [0.35, 0.6], resolution: [800, 500], values });
    expect(near.uv?.[0]).toBeGreaterThan(0.3);
    expect(near.uv?.[0]).toBeLessThan(0.35);
  });

  it('gives up on coordinates that depend on another sample', () => {
    const graph = compiled({
      params: [{ id: 'source', type: 'image' }],
      nodes: [
        { id: 'u', op: 'uv' },
        { id: 'map', op: 'sample', in: { image: '$source', uv: '@u' } },
        { id: 'warp', op: 'uv/displace', in: { uv: '@u', offset: '@map.rg', amount: 0.1 } },
        { id: 'c', op: 'sample', in: { image: '$source', uv: '@warp' } },
      ],
      output: '@c',
    });
    const located = locateSamples(graph, { uv: [0.5, 0.5], resolution: [100, 100] });
    expect(located.map((s) => s.uv === null)).toEqual([false, true]);
  });

  it('evaluates outputs with a sampler', () => {
    const color = evaluateOutput(compiled(lens), 'color', {
      uv: [0.1, 0.1],
      resolution: [100, 100],
      sample: () => [0.2, 0.4, 0.6, 1],
    });
    expect(color).toEqual([0.2, 0.4, 0.6, 1]);
  });
});
