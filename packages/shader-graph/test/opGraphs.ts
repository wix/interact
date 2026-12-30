import { listOps } from '../src';
import type { GraphParam, InputValue, ShaderGraph, ValueType } from '../src';

const TYPES: ValueType[] = ['float', 'vec2', 'vec3', 'vec4'];

export type OpCase = { name: string; graph: ShaderGraph };

const toColor = (ref: string, width: number): Record<string, InputValue> => {
  if (width === 3) {
    return { x: ref, y: 1 };
  }
  if (width === 2) {
    return { x: ref, y: [0, 1] };
  }
  return { x: ref, y: ref, z: ref, w: 1 };
};

const toPosition = (ref: string, width: number): Record<string, InputValue> => {
  if (width >= 3) {
    return { x: width === 3 ? ref : `${ref}.xyz` };
  }
  if (width === 2) {
    return { x: ref, y: 0 };
  }
  return { x: ref, y: ref, z: 0 };
};

export function opCases(): OpCase[] {
  const cases: OpCase[] = [];
  for (const op of listOps()) {
    const hasGen = op.inputs.some((p) => p.type === 'gen');
    const widths =
      op.name.startsWith('vec') && op.kind === 'core' ? [1] : hasGen ? [1, 2, 3, 4] : [1];
    for (const width of widths) {
      const params: GraphParam[] = [];
      const inputs: Record<string, InputValue> = {};
      for (const port of op.inputs) {
        if (port.type === 'enum') {
          inputs[port.name] = (port.default as string) ?? port.options?.[0] ?? '';
        } else if (port.type === 'int') {
          inputs[port.name] = (port.default as number) ?? port.min ?? 1;
        } else if (port.type === 'numbers') {
          inputs[port.name] =
            (port.default as number[]) ?? Array.from({ length: port.length ?? 0 }, () => 0);
        } else if (port.type === 'image') {
          if (!params.some((p) => p.id === 'img')) {
            params.push({ id: 'img', type: 'image' });
          }
          inputs[port.name] = '$img';
        } else {
          const type: ValueType =
            port.type === 'gen'
              ? TYPES[width - 1]
              : Array.isArray(port.type)
                ? port.type[port.type.length - 1]
                : (port.type as ValueType);
          const id = `p_${port.name}`;
          params.push({
            id,
            type,
            default:
              type === 'float' ? 0.5 : Array.from({ length: TYPES.indexOf(type) + 1 }, () => 0.5),
          });
          inputs[port.name] = `$${id}`;
        }
      }
      const resultWidth = op.result === 'gen' ? width : TYPES.indexOf(op.result as ValueType) + 1;
      const base = { params, nodes: [{ id: 'n', op: op.name, in: inputs }] };
      cases.push({
        name: `${op.name} (${TYPES[width - 1]}) fragment`,
        graph:
          resultWidth === 4
            ? { ...base, output: '@n' }
            : {
                ...base,
                nodes: [...base.nodes, { id: 'out', op: 'vec4', in: toColor('@n', resultWidth) }],
                output: '@out',
              },
      });
      if (!['dFdx', 'dFdy', 'fwidth', 'math/aastep', 'sdf/fill', 'sdf/stroke'].includes(op.name)) {
        cases.push({
          name: `${op.name} (${TYPES[width - 1]}) vertex`,
          graph: {
            ...base,
            nodes: [...base.nodes, { id: 'moved', op: 'vec3', in: toPosition('@n', resultWidth) }],
            outputs: { position: '@moved', color: [1, 1, 1, 1] },
          },
        });
      }
    }
  }
  return cases;
}
