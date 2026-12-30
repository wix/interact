import { wrapJs } from './ops/core';
import { getCoreOp } from './ops';
import type { ConstArgs, EvalContext, Vector } from './ops/types';
import { applySwizzle, isLiteral, parseRef, swizzleIndices, toVector, WIDTH } from './refs';
import type { CompiledGraph, InputValue, ProgramNode, ValueType } from './types';

export type EvaluateEnv = {
  uv: [number, number];
  resolution: [number, number];
  time?: number;
  position?: [number, number, number];
  normal?: [number, number, number];
  values?: Record<string, number | number[]>;
  sample?: (image: string, uv: [number, number]) => [number, number, number, number];
};

export type SampleLocation = {
  node: string;
  image: string;
  uv: [number, number] | null;
};

const context = (env: EvaluateEnv): EvalContext => ({
  uv: env.uv,
  resolution: env.resolution,
  time: env.time ?? 0,
  position: env.position ?? [env.uv[0] * 2 - 1, 1 - env.uv[1] * 2, 0],
  normal: env.normal ?? [0, 0, 1],
});

function evaluator(compiled: CompiledGraph, env: EvaluateEnv) {
  const { program } = compiled;
  const index = new Map(program.nodes.map((n) => [n.id, n]));
  const params = new Map(program.params.map((p) => [p.id, p]));
  const ctx = context(env);
  const memo = new Map<string, Vector>();

  const value = (input: InputValue): Vector => {
    if (isLiteral(input)) {
      return toVector(input);
    }
    const ref = parseRef(input);
    if (!ref) {
      return [];
    }
    let vector: Vector;
    if (ref.kind === 'param') {
      const param = params.get(ref.id);
      const width = param && param.type !== 'image' ? WIDTH[param.type as ValueType] : 1;
      vector = toVector(env.values?.[ref.id] ?? param?.default ?? 0, width);
    } else {
      vector = node(index.get(ref.id) as ProgramNode);
    }
    return ref.swizzle ? swizzleIndices(ref.swizzle).map((i) => vector[i]) : vector;
  };

  const shifted = (dx: number, dy: number) =>
    evaluator(compiled, {
      ...env,
      uv: [env.uv[0] + dx / env.resolution[0], env.uv[1] + dy / env.resolution[1]],
    });

  const node = (n: ProgramNode): Vector => {
    const cached = memo.get(n.id);
    if (cached) {
      return cached;
    }
    const op = getCoreOp(n.op);
    if (!op) {
      throw new Error(`unknown op ${n.op}`);
    }
    let result: Vector;
    if (op.eval === 'derivative') {
      const here = value(n.in.x);
      const dx = shifted(1, 0)
        .value(n.in.x)
        .map((v, i) => v - here[i]);
      const dy = shifted(0, 1)
        .value(n.in.x)
        .map((v, i) => v - here[i]);
      result =
        n.op === 'dFdx'
          ? dx
          : n.op === 'dFdy'
            ? dy
            : dx.map((v, i) => Math.abs(v) + Math.abs(dy[i]));
    } else if (n.op === 'sample') {
      const image = (parseRef(String(n.in.image))?.id ?? '') as string;
      const at = wrapJs(value(n.in.uv), String(n.in.wrap ?? 'transparent'));
      result = at && env.sample ? env.sample(image, [at[0], at[1]]) : [0, 0, 0, 0];
    } else if (n.op === 'size') {
      result = [0, 0];
    } else {
      const args: Record<string, Vector> = {};
      const consts: ConstArgs = {};
      for (const port of op.inputs) {
        const input = n.in[port.name];
        if (input === undefined) {
          continue;
        }
        if (port.type === 'enum' || port.type === 'int' || port.type === 'numbers') {
          consts[port.name] = input as string | number | number[];
        } else {
          args[port.name] = value(input);
        }
      }
      result = op.js ? op.js(args, consts, ctx) : [];
    }
    memo.set(n.id, result);
    return result;
  };

  return { value, node };
}

const userInput = (compiled: CompiledGraph, ref: string): InputValue => {
  const parsed = parseRef(ref);
  if (parsed?.kind === 'node' && parsed.id in compiled.program.aliases) {
    return applySwizzle(compiled.program.aliases[parsed.id], parsed.swizzle);
  }
  return ref;
};

export function evaluate(compiled: CompiledGraph, ref: string, env: EvaluateEnv): number[] {
  return evaluator(compiled, env).value(userInput(compiled, ref));
}

export function evaluateOutput(
  compiled: CompiledGraph,
  name: string,
  env: EvaluateEnv,
): number[] | null {
  const output = compiled.program.outputs[name as keyof typeof compiled.program.outputs];
  return output === undefined ? null : evaluator(compiled, env).value(output);
}

export function locateSamples(compiled: CompiledGraph, env: EvaluateEnv): SampleLocation[] {
  const { program } = compiled;
  const index = new Map(program.nodes.map((n) => [n.id, n]));
  const dependsOnSample = (input: InputValue | undefined, seen = new Set<string>()): boolean => {
    if (input === undefined || isLiteral(input)) {
      return false;
    }
    const ref = parseRef(input);
    if (ref?.kind !== 'node' || seen.has(ref.id)) {
      return false;
    }
    seen.add(ref.id);
    const n = index.get(ref.id);
    if (!n) {
      return false;
    }
    return (
      n.op === 'sample' ||
      n.op === 'size' ||
      Object.values(n.in).some((v) => dependsOnSample(v, seen))
    );
  };
  const run = evaluator(compiled, env);
  return program.stages.fragment
    .map((id) => index.get(id) as ProgramNode)
    .filter((n) => n.op === 'sample')
    .map((n) => {
      const image = parseRef(String(n.in.image))?.id ?? '';
      if (dependsOnSample(n.in.uv)) {
        return { node: n.id, image, uv: null };
      }
      const [u, v] = run.value(n.in.uv);
      return { node: n.id, image, uv: [u, v] as [number, number] };
    });
}
