import { CORE_OPS } from './core';
import { COLOR } from './library/color';
import { COMPOSITE } from './library/composite';
import { GEN } from './library/gen';
import { MATH } from './library/math';
import { NOISE } from './library/noise';
import { STYLIZE } from './library/stylize';
import { UV } from './library/uv';
import type { CoreOp, LibraryOp, Op } from './types';

export const LIBRARY_OPS: LibraryOp[] = [
  ...MATH,
  ...UV,
  ...GEN,
  ...NOISE,
  ...COLOR,
  ...COMPOSITE,
  ...STYLIZE,
];

export { CORE_OPS };

const REGISTRY = new Map<string, Op>([...CORE_OPS, ...LIBRARY_OPS].map((op) => [op.name, op]));

export const getOp = (name: string): Op | undefined => REGISTRY.get(name);

export const getCoreOp = (name: string): CoreOp | undefined => {
  const op = REGISTRY.get(name);
  return op?.kind === 'core' ? op : undefined;
};

export const allOps = (): Op[] => [...REGISTRY.values()];
