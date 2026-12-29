import type { NodeTypes } from './analyze';
import { resolvePort } from './analyze';
import { getOp } from './ops';
import type { ConstArgs } from './ops/types';
import { applySwizzle, formatRef, isLiteral, parseRef } from './refs';
import type { GraphNode, InputValue } from './types';

export type Expansion = {
  nodes: GraphNode[];
  aliases: Record<string, InputValue>;
};

const MAX_DEPTH = 16;

const rewrite = (value: InputValue, aliases: Record<string, InputValue>): InputValue => {
  if (isLiteral(value)) {
    return value;
  }
  const ref = parseRef(value);
  if (ref?.kind !== 'node' || !(ref.id in aliases)) {
    return value;
  }
  return applySwizzle(aliases[ref.id], ref.swizzle);
};

const substitute = (
  value: InputValue,
  bindings: Record<string, InputValue>,
  prefix: string,
): InputValue => {
  if (isLiteral(value)) {
    return value;
  }
  const ref = parseRef(value);
  if (!ref) {
    return value;
  }
  if (ref.kind === 'node') {
    return formatRef({ ...ref, id: `${prefix}__${ref.id}` });
  }
  if (!(ref.id in bindings)) {
    throw new Error(`library template references unknown input $${ref.id}`);
  }
  return applySwizzle(bindings[ref.id], ref.swizzle);
};

export function expand(nodes: GraphNode[], userTypes: Map<string, NodeTypes>): Expansion {
  const out: GraphNode[] = [];
  const aliases: Record<string, InputValue> = {};

  const emit = (node: GraphNode, depth: number, inputTypes: NodeTypes['inputs']) => {
    const inputs = Object.fromEntries(
      Object.entries(node.in ?? {}).map(([k, v]) => [k, rewrite(v, aliases)]),
    );
    const op = getOp(node.op);
    if (!op) {
      throw new Error(`unknown op ${node.op}`);
    }
    if (op.kind === 'core') {
      const resolved: Record<string, InputValue> = {};
      for (const port of op.inputs) {
        const value = inputs[port.name] ?? port.default;
        if (value !== undefined) {
          resolved[port.name] = value;
        }
      }
      out.push({ id: node.id, op: node.op, in: resolved });
      return;
    }
    if (depth > MAX_DEPTH) {
      throw new Error(`library nesting deeper than ${MAX_DEPTH} at ${node.op}`);
    }
    const bindings: Record<string, InputValue> = {};
    const consts: ConstArgs = {};
    for (const port of op.inputs) {
      const value = resolvePort({ ...node, in: inputs }, port);
      if (value === undefined) {
        continue;
      }
      bindings[port.name] = value;
      if (port.type === 'enum' || port.type === 'int' || port.type === 'numbers') {
        consts[port.name] = value as string | number | number[];
      }
    }
    const sub = op.graph(consts, inputTypes);
    for (const inner of sub.nodes) {
      const innerIn = Object.fromEntries(
        Object.entries(inner.in ?? {}).map(([k, v]) => [k, substitute(v, bindings, node.id)]),
      );
      emit({ id: `${node.id}__${inner.id}`, op: inner.op, in: innerIn }, depth + 1, {});
    }
    aliases[node.id] = rewrite(substitute(sub.output, bindings, node.id), aliases);
  };

  for (const node of nodes) {
    emit(node, 0, userTypes.get(node.id)?.inputs ?? {});
  }
  return { nodes: out, aliases };
}
