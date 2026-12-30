import { describe, expect, it } from 'vitest';
import { compile, createThreeNodes } from '../src';
import type { CompiledGraph, ShaderGraph } from '../src';
import { CORE_OPS } from '../src/ops';
import { THREE_MAPPINGS } from '../src/three';
import { curl, lens, lit } from './fixtures';
import { opCases } from './opGraphs';

type Fake = { expr: string; value?: unknown };

const calls: string[] = [];

const show = (v: unknown): string =>
  v && typeof v === 'object' && 'expr' in v ? (v as Fake).expr : JSON.stringify(v);

const record = (call: string, args: unknown[]) => {
  calls.push(`${call}(${args.map(show).join(', ')})`);
  return node(`#${calls.length - 1}`);
};

const node = (expr: string, value?: unknown): any => {
  const target: Fake = { expr, value };
  return new Proxy(target, {
    get(t, key) {
      if (key === 'expr' || key === 'value') {
        return t[key];
      }
      if (typeof key === 'string' && /^[xyzw]{1,4}$/.test(key)) {
        return node(`${t.expr}.${key}`);
      }
      return (...args: unknown[]) => record(String(key), [t, ...args]);
    },
    set(t, key, value) {
      (t as Record<string | symbol, unknown>)[key] = value;
      return true;
    },
  });
};

const tsl: Record<string, any> = new Proxy(
  {},
  {
    get(_t, key) {
      if (['time', 'screenSize', 'positionGeometry', 'normalGeometry'].includes(String(key))) {
        return node(String(key));
      }
      if (key === 'uniform') {
        return (value: unknown) => node('uniform', value);
      }
      return (...args: unknown[]) => record(String(key), args);
    },
  },
);

class Vector {
  values: number[];
  constructor(...values: number[]) {
    this.values = values;
  }
  set(...values: number[]) {
    this.values = values;
  }
}

const three = { Vector2: Vector, Vector3: Vector, Vector4: Vector };

const compiled = (graph: ShaderGraph): CompiledGraph => {
  const result = compile(graph);
  if (!result.ok) {
    throw new Error(result.errors.map((e) => e.message).join('\n'));
  }
  return result;
};

describe('three.js nodes', () => {
  it('maps every core op', () => {
    expect(CORE_OPS.map((op) => op.name).filter((name) => !THREE_MAPPINGS[name])).toEqual([]);
  });

  it('builds nodes for every op case', () => {
    for (const { name, graph } of opCases()) {
      expect(
        () => createThreeNodes(compiled(graph), { tsl, three, images: { img: {} } }),
        name,
      ).not.toThrow();
    }
  });

  it('samples with three.js texture orientation', () => {
    calls.length = 0;
    createThreeNodes(compiled(lens), { tsl, three, images: { source: { texture: true } } });
    const texture = calls.find((c) => c.startsWith('texture('));
    expect(texture).toBeDefined();
    const coordinate = /, (#\d+)\)$/.exec(texture as string)?.[1];
    const flip = calls.findIndex((c) => c.startsWith('oneMinus('));
    expect(flip).toBeGreaterThan(-1);
    expect(calls[Number(coordinate?.slice(1))]).toMatch(/^vec2\(/);
  });

  it('updates uniforms and applies outputs to a material', () => {
    const nodes = createThreeNodes(compiled(curl), { tsl, three, images: { source: {} } });
    nodes.update({ progress: 0.8 });
    expect(nodes.uniforms.progress.value).toBe(0.8);
    const material: Record<string, unknown> = {};
    nodes.applyTo(material);
    expect(Object.keys(material).sort()).toEqual(['colorNode', 'positionNode']);
    const litMaterial: Record<string, unknown> = {};
    createThreeNodes(compiled(lit), { tsl, three }).applyTo(litMaterial);
    expect(Object.keys(litMaterial).sort()).toEqual([
      'colorNode',
      'metalnessNode',
      'roughnessNode',
    ]);
  });

  it('asks for missing textures by name', () => {
    expect(() => createThreeNodes(compiled(lens), { tsl, three })).toThrow(/source/);
  });
});
