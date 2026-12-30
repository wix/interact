import { OUTPUTS } from './compile';
import { allOps } from './ops';
import type { Op, PortSpec } from './ops/types';

export type OpInfo = {
  name: string;
  kind: 'core' | 'library';
  category: string;
  doc: string;
  inputs: PortSpec[];
  result: string;
};

const portType = (port: PortSpec): string => {
  if (Array.isArray(port.type)) {
    return port.type.join('|');
  }
  if (port.type === 'enum') {
    return port.options?.join('|') ?? 'enum';
  }
  if (port.type === 'int') {
    return `int ${port.min}..${port.max}`;
  }
  if (port.type === 'numbers') {
    return `${port.length} numbers`;
  }
  return String(port.type);
};

const signature = (op: Op): string => {
  const inputs = op.inputs
    .map((p) => {
      const fallback =
        p.default === undefined ? (p.optional ? '?' : '') : ` = ${JSON.stringify(p.default)}`;
      return `${p.name}: ${portType(p)}${fallback}`;
    })
    .join(', ');
  return `${op.name}(${inputs}) → ${op.result}`;
};

export const listOps = (): OpInfo[] =>
  allOps().map((op) => ({
    name: op.name,
    kind: op.kind,
    category: op.category,
    doc: op.doc,
    inputs: [...op.inputs],
    result: op.result,
  }));

export function describeOps(): string {
  const groups = new Map<string, Op[]>();
  for (const op of allOps()) {
    const key = `${op.kind === 'core' ? 'core' : 'library'} · ${op.category}`;
    groups.set(key, [...(groups.get(key) ?? []), op]);
  }
  const lines = [
    'Types: float, vec2, vec3, vec4. "gen" means any of them; float inputs broadcast, other widths must match.',
    'Values: a number, a [vector] of 2 to 4 numbers, "@node", "@node.xy" (swizzle) or "$param". Nodes may only reference nodes listed before them.',
    `Outputs: ${Object.entries(OUTPUTS)
      .map(([name, spec]) => `${name} (${spec.type}): ${spec.doc}`)
      .join('; ')}`,
  ];
  for (const [group, ops] of groups) {
    lines.push('', `## ${group}`);
    for (const op of ops) {
      lines.push(`${signature(op)}: ${op.doc}`);
    }
  }
  return lines.join('\n');
}
