import type { NodeTypes } from './analyze';
import { analyze, describeValue, valueWidth } from './analyze';
import { expand } from './expand';
import { getCoreOp, getOp } from './ops';
import type { ConstArgs, Vector } from './ops/types';
import {
  applySwizzle,
  fromVector,
  isLiteral,
  literalWidth,
  parseRef,
  toVector,
  WIDTH,
} from './refs';
import type {
  CompileFailure,
  CompileOptions,
  CompileResult,
  Diagnostic,
  GraphParam,
  InputValue,
  OutputName,
  ProgramNode,
  ShaderGraph,
  ValueType,
} from './types';

const DEFAULTS: Required<CompileOptions> = {
  maxNodes: 128,
  maxExpandedNodes: 4096,
  maxFetches: 16,
};

export const OUTPUTS: Record<
  OutputName,
  { type: ValueType; stage: 'vertex' | 'fragment'; doc: string }
> = {
  color: {
    type: 'vec4',
    stage: 'fragment',
    doc: 'Final straight RGBA color. Unlit materials and full-screen effects.',
  },
  position: {
    type: 'vec3',
    stage: 'vertex',
    doc: 'Deformed position, in the same space as the position input. Full-screen effects then draw a subdivided plane.',
  },
  normal: {
    type: 'vec3',
    stage: 'fragment',
    doc: 'Surface normal for lit materials (three.js only)',
  },
  roughness: {
    type: 'float',
    stage: 'fragment',
    doc: 'Roughness for lit materials (three.js only)',
  },
  metalness: {
    type: 'float',
    stage: 'fragment',
    doc: 'Metalness for lit materials (three.js only)',
  },
  emissive: {
    type: 'vec3',
    stage: 'fragment',
    doc: 'Emitted light for lit materials (three.js only)',
  },
};

const TOP_LEVEL = new Set(['format', 'version', 'params', 'nodes', 'output', 'outputs', 'editor']);

const PARAM_TYPES = new Set(['float', 'vec2', 'vec3', 'vec4', 'image']);

const ID = /^[A-Za-z][A-Za-z0-9_]*$/;

const failure = (errors: Diagnostic[], warnings: Diagnostic[] = []): CompileFailure => ({
  ok: false,
  errors,
  warnings,
});

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function checkParams(raw: unknown[]): { params: Map<string, GraphParam>; errors: Diagnostic[] } {
  const params = new Map<string, GraphParam>();
  const errors: Diagnostic[] = [];
  raw.forEach((p, index) => {
    if (!isObject(p) || typeof p.id !== 'string' || !ID.test(p.id) || p.id.includes('__')) {
      errors.push({ code: 'invalid-id', message: `params[${index}]: needs an id like "strength"` });
      return;
    }
    const param = p as GraphParam;
    if (params.has(param.id)) {
      errors.push({ code: 'duplicate-id', message: `$${param.id}: declared twice` });
      return;
    }
    if (!PARAM_TYPES.has(param.type)) {
      errors.push({
        code: 'structure',
        got: describeValue(param.type),
        message: `$${param.id}: type must be float, vec2, vec3, vec4 or image`,
      });
      return;
    }
    if (param.default !== undefined) {
      const width = param.type === 'image' ? 0 : WIDTH[param.type];
      const ok =
        isLiteral(param.default) &&
        literalWidth(param.default) === width &&
        toVector(param.default).every((v) => typeof v === 'number' && Number.isFinite(v));
      if (!ok) {
        errors.push({
          code: 'bad-literal',
          got: describeValue(param.default),
          message: `$${param.id}: default must be ${width === 1 ? 'a number' : `${width} numbers`} for a ${param.type}`,
        });
        return;
      }
    }
    for (const key of ['min', 'max'] as const) {
      if (
        param[key] !== undefined &&
        (typeof param[key] !== 'number' || !Number.isFinite(param[key]))
      ) {
        errors.push({ code: 'bad-literal', message: `$${param.id}: ${key} must be a number` });
        return;
      }
    }
    params.set(param.id, param);
  });
  return { params, errors };
}

function readOutputs(graph: ShaderGraph): {
  outputs: Partial<Record<OutputName, InputValue>>;
  errors: Diagnostic[];
} {
  if (graph.output !== undefined && graph.outputs !== undefined) {
    return {
      outputs: {},
      errors: [{ code: 'output', message: 'use "output" or "outputs", not both' }],
    };
  }
  if (graph.output !== undefined) {
    return { outputs: { color: graph.output }, errors: [] };
  }
  if (!isObject(graph.outputs) || !Object.keys(graph.outputs).length) {
    return {
      outputs: {},
      errors: [
        {
          code: 'output',
          message:
            'the graph needs "output" (a vec4 color) or "outputs" ({ color, position, ... })',
        },
      ],
    };
  }
  const errors: Diagnostic[] = [];
  for (const key of Object.keys(graph.outputs)) {
    if (!(key in OUTPUTS)) {
      errors.push({
        code: 'output',
        got: key,
        message: `unknown output "${key}" (outputs: ${Object.keys(OUTPUTS).join(', ')})`,
      });
    }
  }
  return { outputs: graph.outputs as Partial<Record<OutputName, InputValue>>, errors };
}

function checkOutput(
  name: OutputName,
  value: unknown,
  types: Map<string, NodeTypes>,
  params: Map<string, GraphParam>,
): Diagnostic | null {
  const expected = OUTPUTS[name].type;
  const problem = (got: string) => ({
    code: 'output' as const,
    port: name,
    expected,
    got,
    message: `output "${name}" must be a ${expected}; got ${got}`,
  });
  if (isLiteral(value)) {
    const ok = toVector(value).every((v) => typeof v === 'number' && Number.isFinite(v));
    return ok && literalWidth(value) === WIDTH[expected] ? null : problem(describeValue(value));
  }
  if (typeof value !== 'string') {
    return problem(describeValue(value));
  }
  const ref = parseRef(value);
  if (
    !ref ||
    (ref.kind === 'node' && !types.has(ref.id)) ||
    (ref.kind === 'param' && !params.has(ref.id))
  ) {
    return problem(describeValue(value));
  }
  const width = valueWidth(value, types, params);
  return width === WIDTH[expected] ? null : problem(`a value of width ${width}`);
}

const nodeRefs = (value: InputValue | undefined): string[] => {
  if (typeof value !== 'string') {
    return [];
  }
  const ref = parseRef(value);
  return ref?.kind === 'node' ? [ref.id] : [];
};

const paramRefs = (value: InputValue | undefined): string[] => {
  if (typeof value !== 'string') {
    return [];
  }
  const ref = parseRef(value);
  return ref?.kind === 'param' ? [ref.id] : [];
};

export function compile(input: unknown, options: CompileOptions = {}): CompileResult {
  const limits = { ...DEFAULTS, ...options };
  if (!isObject(input)) {
    return failure([
      { code: 'structure', message: 'a shader graph is an object with "nodes" and "output"' },
    ]);
  }
  const structure: Diagnostic[] = [];
  for (const key of Object.keys(input)) {
    if (!TOP_LEVEL.has(key)) {
      structure.push({ code: 'structure', got: key, message: `unexpected top-level key "${key}"` });
    }
  }
  if (input.format !== undefined && input.format !== 'shader-graph') {
    structure.push({ code: 'structure', message: '"format" must be "shader-graph"' });
  }
  if (input.version !== undefined && input.version !== 1) {
    structure.push({ code: 'structure', message: 'this compiler reads "version": 1' });
  }
  if (!Array.isArray(input.nodes)) {
    structure.push({ code: 'structure', message: '"nodes" must be an array of { id, op, in }' });
  }
  if (input.params !== undefined && !Array.isArray(input.params)) {
    structure.push({
      code: 'structure',
      message: '"params" must be an array of { id, type, ... }',
    });
  }
  if (structure.length) {
    return failure(structure);
  }
  const graph = input as ShaderGraph;
  if (graph.nodes.some((n) => !isObject(n))) {
    return failure([
      { code: 'structure', message: 'every entry of "nodes" must be an object { id, op, in }' },
    ]);
  }
  if (graph.nodes.length > limits.maxNodes) {
    return failure([
      {
        code: 'budget',
        expected: `at most ${limits.maxNodes} nodes`,
        got: `${graph.nodes.length}`,
        message: `the graph has ${graph.nodes.length} nodes; the limit is ${limits.maxNodes}`,
      },
    ]);
  }

  const { params, errors: paramErrors } = checkParams(graph.params ?? []);
  const user = analyze(graph.nodes, params, getOp, true);
  const { outputs: userOutputs, errors: outputErrors } = readOutputs(graph);
  const errors = [...paramErrors, ...user.errors, ...outputErrors];
  if (!errors.length) {
    for (const [name, value] of Object.entries(userOutputs) as [OutputName, InputValue][]) {
      const problem = checkOutput(name, value, user.types, params);
      if (problem) {
        errors.push(problem);
      }
    }
  }
  if (errors.length) {
    return failure(errors);
  }

  const warnings: Diagnostic[] = [];
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  const reachable = new Set<string>();
  const visit = (value: InputValue | undefined) => {
    for (const id of nodeRefs(value)) {
      if (!reachable.has(id)) {
        reachable.add(id);
        Object.values(byId.get(id)?.in ?? {}).forEach(visit);
      }
    }
  };
  Object.values(userOutputs).forEach(visit);
  for (const node of graph.nodes) {
    if (!reachable.has(node.id)) {
      warnings.push({
        code: 'unused-node',
        node: node.id,
        message: `@${node.id} does not reach any output`,
      });
    }
  }

  let expansion;
  try {
    expansion = expand(graph.nodes, user.types);
  } catch (error) {
    return failure(
      [{ code: 'internal', message: `expansion failed: ${(error as Error).message}` }],
      warnings,
    );
  }
  if (expansion.nodes.length > limits.maxExpandedNodes) {
    return failure(
      [
        {
          code: 'budget',
          expected: `at most ${limits.maxExpandedNodes} expanded nodes`,
          got: `${expansion.nodes.length}`,
          message: `the graph expands to ${expansion.nodes.length} core nodes; the limit is ${limits.maxExpandedNodes}`,
        },
      ],
      warnings,
    );
  }
  const core = analyze(expansion.nodes, params, getCoreOp, false);
  if (core.errors.length) {
    return failure(
      core.errors.map((e) => ({
        ...e,
        code: 'internal' as const,
        message: `library expansion: ${e.message}`,
      })),
      warnings,
    );
  }
  for (const [id, alias] of Object.entries(expansion.aliases)) {
    const declared = user.types.get(id);
    const width = valueWidth(alias, core.types, params);
    if (declared && width !== WIDTH[declared.result]) {
      return failure(
        [
          {
            code: 'internal',
            node: id,
            message: `library op ${byId.get(id)?.op} produced width ${width}, declared ${declared.result}`,
          },
        ],
        warnings,
      );
    }
  }

  const replaced = new Map<string, InputValue>();
  const resolve = (value: InputValue): InputValue => {
    if (isLiteral(value)) {
      return value;
    }
    const ref = parseRef(value);
    if (ref?.kind !== 'node' || !replaced.has(ref.id)) {
      return value;
    }
    return applySwizzle(replaced.get(ref.id) as InputValue, ref.swizzle);
  };
  const kept: ProgramNode[] = [];
  const byKey = new Map<string, string>();
  const dummy = { uv: [0, 0], resolution: [1, 1], time: 0, position: [0, 0, 0], normal: [0, 0, 1] };
  for (const node of expansion.nodes) {
    const op = getCoreOp(node.op);
    const types = core.types.get(node.id);
    if (!op || !types) {
      continue;
    }
    const inputs = Object.fromEntries(
      Object.entries(node.in ?? {}).map(([k, v]) => [k, resolve(v)]),
    );
    const valuePorts = op.inputs.filter(
      (p) =>
        p.type !== 'enum' &&
        p.type !== 'int' &&
        p.type !== 'numbers' &&
        inputs[p.name] !== undefined,
    );
    if (op.eval === 'pure' && op.js && valuePorts.every((p) => isLiteral(inputs[p.name]))) {
      const args: Record<string, Vector> = {};
      const consts: ConstArgs = {};
      for (const port of op.inputs) {
        const value = inputs[port.name];
        if (value === undefined) {
          continue;
        }
        if (valuePorts.includes(port)) {
          args[port.name] = toVector(value as number | number[]);
        } else {
          consts[port.name] = value as string | number | number[];
        }
      }
      replaced.set(node.id, fromVector(op.js(args, consts, dummy)));
      continue;
    }
    const key = `${node.op}|${JSON.stringify(inputs)}`;
    const existing = byKey.get(key);
    if (existing) {
      replaced.set(node.id, `@${existing}`);
      continue;
    }
    byKey.set(key, node.id);
    kept.push({
      id: node.id,
      op: node.op,
      in: inputs,
      type: types.result,
      width: types.width,
      inputs: types.inputs,
    });
  }

  const userValue = (value: InputValue): InputValue => {
    if (isLiteral(value)) {
      return value;
    }
    const ref = parseRef(value);
    if (ref?.kind === 'node' && ref.id in expansion.aliases) {
      return resolve(applySwizzle(expansion.aliases[ref.id], ref.swizzle));
    }
    return resolve(value);
  };
  const outputs: Partial<Record<OutputName, InputValue>> = {};
  for (const [name, value] of Object.entries(userOutputs) as [OutputName, InputValue][]) {
    outputs[name] = userValue(value);
  }
  const aliases: Record<string, InputValue> = {};
  for (const node of graph.nodes) {
    aliases[node.id] = userValue(`@${node.id}`);
  }

  const index = new Map(kept.map((n) => [n.id, n]));
  const liveFrom = (roots: InputValue[]): string[] => {
    const live = new Set<string>();
    const mark = (value: InputValue) => {
      for (const id of nodeRefs(value)) {
        if (!live.has(id) && index.has(id)) {
          live.add(id);
          Object.values(index.get(id)?.in ?? {}).forEach(mark);
        }
      }
    };
    roots.forEach(mark);
    return kept.filter((n) => live.has(n.id)).map((n) => n.id);
  };
  const stageRoots = (stage: 'vertex' | 'fragment') =>
    (Object.entries(outputs) as [OutputName, InputValue][])
      .filter(([name]) => OUTPUTS[name].stage === stage)
      .map(([, value]) => value);
  const stages = {
    vertex: liveFrom(stageRoots('vertex')),
    fragment: liveFrom(stageRoots('fragment')),
  };

  const derivative = stages.vertex.find(
    (id) => getCoreOp(index.get(id)?.op ?? '')?.eval === 'derivative',
  );
  if (derivative) {
    return failure(
      [
        {
          code: 'stage',
          node: derivative,
          message: `the position output uses ${index.get(derivative)?.op}, which only exists per pixel; derivatives are fragment-stage only`,
        },
      ],
      warnings,
    );
  }
  const countSamples = (ids: string[]) => ids.filter((id) => index.get(id)?.op === 'sample').length;
  const fetches = countSamples(stages.fragment);
  const vertexFetches = countSamples(stages.vertex);
  if (fetches > limits.maxFetches) {
    return failure(
      [
        {
          code: 'budget',
          expected: `at most ${limits.maxFetches} texture fetches per pixel`,
          got: `${fetches}`,
          message: `the graph samples images ${fetches} times per pixel; the limit is ${limits.maxFetches}`,
        },
      ],
      warnings,
    );
  }

  const liveIds = new Set([...stages.vertex, ...stages.fragment]);
  const usedParams = new Set<string>([
    ...kept.filter((n) => liveIds.has(n.id)).flatMap((n) => Object.values(n.in).flatMap(paramRefs)),
    ...Object.values(outputs).flatMap(paramRefs),
  ]);
  for (const id of params.keys()) {
    if (!usedParams.has(id)) {
      warnings.push({ code: 'unused-param', message: `$${id} is never read` });
    }
  }

  const live = kept.filter((n) => liveIds.has(n.id));
  return {
    ok: true,
    warnings,
    stats: {
      nodes: graph.nodes.length,
      expandedNodes: live.length,
      fetches,
      vertexFetches,
      usesTime: live.some((n) => n.op === 'time'),
      usesDerivatives: live.some((n) => getCoreOp(n.op)?.eval === 'derivative'),
      deforms: outputs.position !== undefined,
    },
    program: { nodes: kept, params: [...params.values()], aliases, outputs, stages },
  };
}
