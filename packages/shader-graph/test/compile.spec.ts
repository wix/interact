import { describe, expect, it } from 'vitest';
import { compile } from '../src';
import type { CompileResult, ShaderGraph } from '../src';
import { curl, hashGrid, lens, liquid, lit, mathMix, wave3d } from './fixtures';

const ok = (result: CompileResult) => {
  if (!result.ok) {
    throw new Error(result.errors.map((e) => e.message).join('\n'));
  }
  return result;
};

const codes = (graph: unknown) => {
  const result = compile(graph);
  return result.ok ? [] : result.errors.map((e) => e.code);
};

const image = { id: 'source', type: 'image' as const };

describe('compile', () => {
  it('compiles every fixture', () => {
    for (const graph of [lens, liquid, curl, wave3d, lit, hashGrid, mathMix]) {
      expect(compile(graph).ok).toBe(true);
    }
  });

  it('reports stats', () => {
    expect(ok(compile(lens)).stats).toMatchObject({
      nodes: 3,
      fetches: 1,
      usesTime: false,
      deforms: false,
    });
    expect(ok(compile(liquid)).stats).toMatchObject({ fetches: 3, usesTime: true });
    expect(ok(compile(curl)).stats).toMatchObject({ deforms: true, vertexFetches: 0, fetches: 1 });
  });

  it('assigns nodes to the stages that need them', () => {
    const { program } = ok(compile(curl));
    expect(program.stages.vertex).toContain('turn');
    expect(program.stages.fragment).toContain('turn');
    expect(program.stages.vertex).not.toContain('page');
    expect(program.stages.fragment).not.toContain('moved');
  });

  it.each<[string, unknown, string]>([
    ['a non-object graph', 42, 'structure'],
    ['an unknown top-level key', { nodes: [], output: [0, 0, 0, 1], extra: 1 }, 'structure'],
    ['an unknown op', { nodes: [{ id: 'a', op: 'nope' }], output: '@a' }, 'unknown-op'],
    ['an invalid id', { nodes: [{ id: '1a', op: 'uv' }], output: [0, 0, 0, 1] }, 'invalid-id'],
    [
      'a double underscore in an id',
      { nodes: [{ id: 'a__b', op: 'uv' }], output: [0, 0, 0, 1] },
      'invalid-id',
    ],
    [
      'a duplicate id',
      {
        nodes: [
          { id: 'a', op: 'uv' },
          { id: 'a', op: 'uv' },
        ],
        output: [0, 0, 0, 1],
      },
      'duplicate-id',
    ],
    [
      'a forward reference',
      {
        nodes: [
          { id: 'a', op: 'sin', in: { x: '@b' } },
          { id: 'b', op: 'time' },
        ],
        output: [0, 0, 0, 1],
      },
      'forward-reference',
    ],
    [
      'a missing input',
      { nodes: [{ id: 'a', op: 'mix', in: { a: 1, b: 2 } }], output: [0, 0, 0, 1] },
      'missing-input',
    ],
    [
      'an unknown input',
      { nodes: [{ id: 'a', op: 'sin', in: { x: 1, y: 2 } }], output: [0, 0, 0, 1] },
      'unknown-input',
    ],
    [
      'a malformed reference',
      { nodes: [{ id: 'a', op: 'sin', in: { x: 'time' } }], output: [0, 0, 0, 1] },
      'bad-reference',
    ],
    [
      'an unknown param',
      { nodes: [{ id: 'a', op: 'sin', in: { x: '$k' } }], output: [0, 0, 0, 1] },
      'unknown-param',
    ],
    [
      'a vector of the wrong width',
      { nodes: [{ id: 'a', op: 'add', in: { a: [1, 2], b: [1, 2, 3] } }], output: [0, 0, 0, 1] },
      'width-mismatch',
    ],
    [
      'a swizzle past the width',
      {
        nodes: [
          { id: 'u', op: 'uv' },
          { id: 'a', op: 'sin', in: { x: '@u.z' } },
        ],
        output: [0, 0, 0, 1],
      },
      'swizzle',
    ],
    [
      'an image used as a value',
      {
        params: [image],
        nodes: [{ id: 'a', op: 'sin', in: { x: '$source' } }],
        output: [0, 0, 0, 1],
      },
      'type-mismatch',
    ],
    [
      'a value used as an image',
      { nodes: [{ id: 'a', op: 'sample', in: { image: 1, uv: [0, 0] } }], output: '@a' },
      'type-mismatch',
    ],
    [
      'a bad enum',
      {
        nodes: [{ id: 'a', op: 'compare', in: { a: 1, b: 2, mode: 'less' } }],
        output: [0, 0, 0, 1],
      },
      'bad-enum',
    ],
    [
      'an int out of range',
      {
        nodes: [
          { id: 'u', op: 'uv' },
          { id: 'a', op: 'noise/fbm', in: { p: '@u', octaves: 12 } },
        ],
        output: [0, 0, 0, 1],
      },
      'bad-int',
    ],
    [
      'a matrix of the wrong length',
      {
        nodes: [{ id: 'a', op: 'color/colorMatrix', in: { color: [1, 1, 1, 1], matrix: [1, 0] } }],
        output: '@a',
      },
      'bad-literal',
    ],
    [
      'parts that do not add up',
      { nodes: [{ id: 'a', op: 'vec4', in: { x: [1, 2], y: 3 } }], output: '@a' },
      'width-mismatch',
    ],
    ['an output of the wrong width', { nodes: [{ id: 'u', op: 'uv' }], output: '@u' }, 'output'],
    [
      'output and outputs together',
      { nodes: [], output: [0, 0, 0, 1], outputs: { color: [0, 0, 0, 1] } },
      'output',
    ],
    ['an unknown output', { nodes: [], outputs: { albedo: [0, 0, 0] } }, 'output'],
    [
      'a bad param default',
      { params: [{ id: 'k', type: 'vec2', default: 1 }], nodes: [], output: [0, 0, 0, 1] },
      'bad-literal',
    ],
  ])('rejects %s', (_label, graph, code) => {
    expect(codes(graph)).toContain(code);
  });

  it('names the node and port in errors', () => {
    const result = compile({
      nodes: [{ id: 'warp', op: 'mix', in: { a: '@later', b: 1, t: 0.5 } }],
      output: [0, 0, 0, 1],
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors[0]).toMatchObject({
        code: 'forward-reference',
        node: 'warp',
        port: 'a',
      });
    }
  });

  it('rejects derivatives in the vertex stage', () => {
    const graph: ShaderGraph = {
      nodes: [
        { id: 'p', op: 'position' },
        { id: 'w', op: 'fwidth', in: { x: '@p' } },
      ],
      outputs: { position: '@w', color: [1, 1, 1, 1] },
    };
    expect(codes(graph)).toEqual(['stage']);
  });

  it('enforces budgets', () => {
    const nodes = Array.from({ length: 5 }, (_, i) => ({ id: `n${i}`, op: 'time' }));
    const many = compile({ nodes, output: [0, 0, 0, 1] }, { maxNodes: 4 });
    expect(many.ok ? [] : many.errors.map((e) => e.code)).toEqual(['budget']);
    const fetches = compile(liquid, { maxFetches: 2 });
    expect(fetches.ok ? [] : fetches.errors.map((e) => e.code)).toEqual(['budget']);
  });

  it('warns about unused nodes and params', () => {
    const result = ok(
      compile({
        params: [{ id: 'k', type: 'float' }],
        nodes: [{ id: 'spare', op: 'time' }],
        output: [0, 0, 0, 1],
      }),
    );
    expect(result.warnings.map((w) => w.code).sort()).toEqual(['unused-node', 'unused-param']);
  });

  it('folds constants', () => {
    const result = ok(
      compile({
        nodes: [
          { id: 'a', op: 'add', in: { a: 1, b: 2 } },
          { id: 'b', op: 'mul', in: { a: '@a', b: [0.1, 0.2] } },
          { id: 'c', op: 'vec4', in: { x: '@b', y: [0, 1] } },
        ],
        output: '@c',
      }),
    );
    expect(result.program.nodes).toEqual([]);
    const [r, g, b, a] = result.program.outputs.color as number[];
    expect([r, g, b, a].map((v) => +v.toFixed(6))).toEqual([0.3, 0.6, 0, 1]);
  });

  it('merges identical nodes', () => {
    const result = ok(
      compile({
        nodes: [
          { id: 'u', op: 'uv' },
          { id: 'a', op: 'sin', in: { x: '@u.x' } },
          { id: 'b', op: 'sin', in: { x: '@u.x' } },
          { id: 'c', op: 'vec4', in: { x: '@a', y: '@b', z: 0, w: 1 } },
        ],
        output: '@c',
      }),
    );
    expect(result.program.nodes.filter((n) => n.op === 'sin')).toHaveLength(1);
  });

  it('expands nested library ops into core ops only', () => {
    const result = ok(
      compile({
        nodes: [
          { id: 'u', op: 'uv' },
          { id: 'd', op: 'sdf/circle', in: { p: '@u' } },
          { id: 's', op: 'sdf/stroke', in: { distance: '@d', width: 0.02 } },
          { id: 'n', op: 'noise/fbm', in: { p: '@u', octaves: 2 } },
          { id: 'c', op: 'vec4', in: { x: '@s', y: '@n', z: 0, w: 1 } },
        ],
        output: '@c',
      }),
    );
    expect(result.program.nodes.every((n) => !n.op.includes('/'))).toBe(true);
    expect(result.program.nodes.some((n) => n.op === 'hash')).toBe(true);
  });

  it('composes swizzles through library outputs', () => {
    const result = ok(
      compile({
        nodes: [
          { id: 'u', op: 'uv' },
          { id: 'w', op: 'uv/bulge', in: { uv: '@u' } },
          { id: 'c', op: 'vec4', in: { x: '@w.y', y: '@w.x', z: 0, w: 1 } },
        ],
        output: '@c',
      }),
    );
    expect(String(result.program.aliases.w)).toMatch(/^@w__n\d+$/);
  });
});
