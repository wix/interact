import type { Op, PortSpec } from './ops/types';
import { isLiteral, literalWidth, parseRef, swizzleIndices, TYPE_BY_WIDTH, WIDTH } from './refs';
import type { Diagnostic, GraphNode, GraphParam, InputValue, ValueType } from './types';

export type NodeTypes = {
  result: ValueType;
  width: number;
  inputs: Record<string, ValueType | undefined>;
};

export type Analysis = {
  errors: Diagnostic[];
  types: Map<string, NodeTypes>;
};

const ID = /^[A-Za-z][A-Za-z0-9_]*$/;

const typeName = (t: PortSpec['type']): string => (Array.isArray(t) ? t.join(' or ') : String(t));

export const describeValue = (value: unknown): string => JSON.stringify(value) ?? String(value);

export const resolvePort = (node: GraphNode, port: PortSpec): InputValue | undefined =>
  node.in?.[port.name] ?? port.default;

export function analyze(
  nodes: GraphNode[],
  params: Map<string, GraphParam>,
  lookup: (name: string) => Op | undefined,
  user: boolean,
): Analysis {
  const errors: Diagnostic[] = [];
  const types = new Map<string, NodeTypes>();
  const seen = new Set<string>();

  const fail = (d: Diagnostic) => {
    errors.push(d);
    return undefined;
  };

  const valueType = (value: InputValue, node: string, port: string): ValueType | undefined => {
    if (typeof value === 'number') {
      return Number.isFinite(value)
        ? 'float'
        : fail({
            code: 'bad-literal',
            node,
            port,
            message: `@${node} (${port}): ${value} is not a finite number`,
          });
    }
    if (Array.isArray(value)) {
      if (
        value.length < 2 ||
        value.length > 4 ||
        value.some((v) => typeof v !== 'number' || !Number.isFinite(v))
      ) {
        return fail({
          code: 'bad-literal',
          node,
          port,
          got: describeValue(value),
          message: `@${node} (${port}): a literal vector is 2 to 4 finite numbers, got ${describeValue(value)}`,
        });
      }
      return TYPE_BY_WIDTH[value.length];
    }
    if (typeof value !== 'string') {
      return fail({
        code: 'bad-reference',
        node,
        port,
        got: describeValue(value),
        message: `@${node} (${port}): expected a number, a [vector], "@node", "@node.xy" or "$param"`,
      });
    }
    const ref = parseRef(value);
    if (!ref) {
      return fail({
        code: 'bad-reference',
        node,
        port,
        got: value,
        message: `@${node} (${port}): "${value}" is not a reference; use "@node", "@node.xy" or "$param"`,
      });
    }
    let base: ValueType | undefined;
    if (ref.kind === 'param') {
      const param = params.get(ref.id);
      if (!param) {
        return fail({
          code: 'unknown-param',
          node,
          port,
          got: value,
          message: `@${node} (${port}): no param "$${ref.id}"`,
        });
      }
      if (param.type === 'image') {
        return fail({
          code: 'type-mismatch',
          node,
          port,
          expected: 'a value',
          got: 'image',
          message: `@${node} (${port}): "$${ref.id}" is an image; read it with a sample node`,
        });
      }
      base = param.type;
    } else {
      if (!seen.has(ref.id)) {
        return fail({
          code: 'forward-reference',
          node,
          port,
          got: value,
          message: `@${node} (${port}): "@${ref.id}" must be a node listed before @${node}`,
        });
      }
      base = types.get(ref.id)?.result;
      if (!base) {
        return undefined;
      }
    }
    if (ref.swizzle) {
      const width = WIDTH[base];
      if (swizzleIndices(ref.swizzle).some((i) => i >= width)) {
        return fail({
          code: 'swizzle',
          node,
          port,
          got: value,
          message: `@${node} (${port}): .${ref.swizzle} reads past the ${width} component${width > 1 ? 's' : ''} of a ${base}`,
        });
      }
      return TYPE_BY_WIDTH[ref.swizzle.length];
    }
    return base;
  };

  const checkPort = (
    node: GraphNode,
    port: PortSpec,
    value: InputValue,
  ): ValueType | undefined | null => {
    const at = { node: node.id, port: port.name };
    if (port.type === 'image') {
      const ref = typeof value === 'string' ? parseRef(value) : null;
      if (!ref || ref.kind !== 'param' || ref.swizzle || params.get(ref.id)?.type !== 'image') {
        fail({
          ...at,
          code: 'type-mismatch',
          expected: 'image',
          got: describeValue(value),
          message: `@${node.id} (${port.name}): needs an image param such as "$source"`,
        });
      }
      return null;
    }
    if (port.type === 'enum') {
      if (typeof value !== 'string' || !port.options?.includes(value)) {
        fail({
          ...at,
          code: 'bad-enum',
          expected: port.options?.join(' | '),
          got: describeValue(value),
          message: `@${node.id} (${port.name}): must be one of ${port.options?.join(', ')}; got ${describeValue(value)}`,
        });
      }
      return null;
    }
    if (port.type === 'int') {
      const ok =
        typeof value === 'number' &&
        Number.isInteger(value) &&
        value >= (port.min ?? -Infinity) &&
        value <= (port.max ?? Infinity);
      if (!ok) {
        fail({
          ...at,
          code: 'bad-int',
          expected: `an integer from ${port.min} to ${port.max}`,
          got: describeValue(value),
          message: `@${node.id} (${port.name}): must be a literal integer from ${port.min} to ${port.max}; got ${describeValue(value)}`,
        });
      }
      return null;
    }
    if (port.type === 'numbers') {
      const ok =
        Array.isArray(value) &&
        value.length === port.length &&
        value.every((v) => typeof v === 'number' && Number.isFinite(v));
      if (!ok) {
        fail({
          ...at,
          code: 'bad-literal',
          expected: `${port.length} numbers`,
          got: describeValue(value),
          message: `@${node.id} (${port.name}): must be a literal list of ${port.length} numbers`,
        });
      }
      return null;
    }
    const type = valueType(value, node.id, port.name);
    if (!type) {
      return undefined;
    }
    const allowed = Array.isArray(port.type) ? port.type : port.type === 'gen' ? null : [port.type];
    if (allowed && !allowed.includes(type)) {
      return fail({
        ...at,
        code: 'type-mismatch',
        expected: typeName(port.type),
        got: type,
        message: `@${node.id} (${port.name}): needs ${typeName(port.type)}, got ${type}`,
      });
    }
    return type;
  };

  for (const [index, node] of nodes.entries()) {
    const id = node?.id;
    if (typeof id !== 'string' || !ID.test(id) || (user && id.includes('__'))) {
      fail({
        code: 'invalid-id',
        node: typeof id === 'string' ? id : undefined,
        got: describeValue(id),
        message: `nodes[${index}]: id must start with a letter and use letters, digits and single underscores, like "warp"`,
      });
      continue;
    }
    if (seen.has(id)) {
      fail({ code: 'duplicate-id', node: id, message: `@${id}: the id is used twice` });
      continue;
    }
    seen.add(id);
    const op = typeof node.op === 'string' ? lookup(node.op) : undefined;
    if (!op) {
      fail({
        code: 'unknown-op',
        node: id,
        got: describeValue(node.op),
        message: `@${id}: unknown op ${describeValue(node.op)}`,
      });
      continue;
    }
    if (user) {
      for (const key of Object.keys(node)) {
        if (key !== 'id' && key !== 'op' && key !== 'in') {
          fail({
            code: 'structure',
            node: id,
            got: key,
            message: `@${id}: unexpected key "${key}"; a node has id, op and in`,
          });
        }
      }
    }
    if (
      node.in !== undefined &&
      (typeof node.in !== 'object' || node.in === null || Array.isArray(node.in))
    ) {
      fail({
        code: 'structure',
        node: id,
        message: `@${id}: "in" must be an object of port → value`,
      });
      continue;
    }
    for (const key of Object.keys(node.in ?? {})) {
      if (!op.inputs.some((p) => p.name === key)) {
        fail({
          code: 'unknown-input',
          node: id,
          port: key,
          message: `@${id} ${op.name}: no input "${key}" (inputs: ${op.inputs.map((p) => p.name).join(', ') || 'none'})`,
        });
      }
    }
    const inputs: Record<string, ValueType | undefined> = {};
    let broken = false;
    for (const port of op.inputs) {
      const value = resolvePort(node, port);
      if (value === undefined) {
        if (!port.optional) {
          fail({
            code: 'missing-input',
            node: id,
            port: port.name,
            message: `@${id} ${op.name}: needs input "${port.name}"`,
          });
          broken = true;
        }
        continue;
      }
      const type = checkPort(node, port, value);
      if (type === undefined) {
        broken = true;
      } else if (type) {
        inputs[port.name] = type;
      }
    }
    if (broken) {
      continue;
    }
    const parts = op.kind === 'core' ? op.parts : undefined;
    if (parts) {
      const total = Object.values(inputs).reduce((sum, t) => sum + (t ? WIDTH[t] : 0), 0);
      if (total !== parts) {
        fail({
          code: 'width-mismatch',
          node: id,
          expected: `${parts} components`,
          got: `${total}`,
          message: `@${id} ${op.name}: the parts add up to ${total} components; a ${op.name} needs ${parts}`,
        });
        continue;
      }
      types.set(id, { result: TYPE_BY_WIDTH[parts], width: parts, inputs });
      continue;
    }
    const genPorts = op.inputs.filter((p) => p.type === 'gen' && inputs[p.name]);
    const width = Math.max(1, ...genPorts.map((p) => WIDTH[inputs[p.name] as ValueType]));
    const mismatch = genPorts.find((p) => {
      const w = WIDTH[inputs[p.name] as ValueType];
      return w !== 1 && w !== width;
    });
    if (mismatch) {
      fail({
        code: 'width-mismatch',
        node: id,
        port: mismatch.name,
        expected: `float or ${TYPE_BY_WIDTH[width]}`,
        got: inputs[mismatch.name],
        message: `@${id} ${op.name} (${mismatch.name}): is ${inputs[mismatch.name]} but other inputs are ${TYPE_BY_WIDTH[width]}; swizzle it or build a ${TYPE_BY_WIDTH[width]} first`,
      });
      continue;
    }
    types.set(id, {
      result: op.result === 'gen' ? TYPE_BY_WIDTH[width] : op.result,
      width,
      inputs,
    });
  }

  return { errors, types };
}

export const valueWidth = (
  value: InputValue,
  types: Map<string, NodeTypes>,
  params: Map<string, GraphParam>,
): number => {
  if (isLiteral(value)) {
    return literalWidth(value);
  }
  const ref = parseRef(value);
  if (!ref) {
    return 0;
  }
  if (ref.swizzle) {
    return ref.swizzle.length;
  }
  const type = ref.kind === 'node' ? types.get(ref.id)?.result : params.get(ref.id)?.type;
  return type && type !== 'image' ? WIDTH[type] : 0;
};
