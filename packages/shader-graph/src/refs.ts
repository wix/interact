import type { InputValue, Literal, ValueType } from './types';

export type Ref = {
  kind: 'node' | 'param';
  id: string;
  swizzle?: string;
};

const REF = /^([@$])([A-Za-z][A-Za-z0-9_]*)(?:\.([xyzwrgba]{1,4}))?$/;

const INDEX: Record<string, number> = { x: 0, y: 1, z: 2, w: 3, r: 0, g: 1, b: 2, a: 3 };

const XYZW = 'xyzw';

export const TYPE_BY_WIDTH: ValueType[] = ['float', 'float', 'vec2', 'vec3', 'vec4'];

export const WIDTH: Record<ValueType, number> = { float: 1, vec2: 2, vec3: 3, vec4: 4 };

export const parseRef = (value: string): Ref | null => {
  const match = REF.exec(value);
  if (!match) {
    return null;
  }
  return { kind: match[1] === '@' ? 'node' : 'param', id: match[2], swizzle: match[3] };
};

export const formatRef = ({ kind, id, swizzle }: Ref): string =>
  `${kind === 'node' ? '@' : '$'}${id}${swizzle ? `.${swizzle}` : ''}`;

export const swizzleIndices = (swizzle: string): number[] => [...swizzle].map((c) => INDEX[c]);

export const normalizeSwizzle = (swizzle: string): string =>
  swizzleIndices(swizzle)
    .map((i) => XYZW[i])
    .join('');

export const composeSwizzle = (
  inner: string | undefined,
  outer: string | undefined,
): string | undefined => {
  if (!outer) {
    return inner;
  }
  if (!inner) {
    return outer;
  }
  return swizzleIndices(outer)
    .map((i) => inner[i])
    .join('');
};

export const isLiteral = (value: unknown): value is Literal =>
  typeof value === 'number' || Array.isArray(value);

export const literalWidth = (value: Literal): number => (Array.isArray(value) ? value.length : 1);

export const toVector = (value: Literal, width = literalWidth(value)): number[] =>
  Array.isArray(value) ? value : Array.from({ length: width }, () => value);

export const fromVector = (vector: number[]): Literal => (vector.length === 1 ? vector[0] : vector);

export const swizzleLiteral = (value: Literal, swizzle?: string): Literal => {
  if (!swizzle) {
    return value;
  }
  const vector = toVector(value, 4);
  return fromVector(swizzleIndices(swizzle).map((i) => vector[i]));
};

export const applySwizzle = (value: InputValue, swizzle?: string): InputValue => {
  if (!swizzle) {
    return value;
  }
  if (isLiteral(value)) {
    return swizzleLiteral(value, swizzle);
  }
  const ref = parseRef(value);
  if (!ref) {
    return value;
  }
  return formatRef({ ...ref, swizzle: composeSwizzle(ref.swizzle, swizzle) });
};
