import type { GraphNode, InputValue, ValueType } from '../types';

export type PortType =
  | ValueType
  | 'gen'
  | readonly ValueType[]
  | 'image'
  | 'enum'
  | 'int'
  | 'numbers';

export type PortSpec = {
  name: string;
  type: PortType;
  default?: InputValue;
  options?: readonly string[];
  min?: number;
  max?: number;
  length?: number;
  optional?: boolean;
  doc?: string;
};

export type ResultType = ValueType | 'gen';

export type Vector = number[];

export type OpKind = 'builtin' | 'pure' | 'sample' | 'derivative';

export type EvalContext = {
  uv: Vector;
  resolution: Vector;
  time: number;
  position: Vector;
  normal: Vector;
};

export type TypeInfo = {
  result: ValueType;
  width: number;
  inputs: Record<string, ValueType | undefined>;
};

export type ConstArgs = Record<string, string | number | number[]>;

export type Target = 'glsl100' | 'glsl300' | 'wgsl';

export type Builtin = 'uv' | 'resolution' | 'time' | 'position' | 'normal';

export type Stage = 'vertex' | 'fragment';

export type EmitContext = {
  target: Target;
  stage: Stage;
  types: TypeInfo;
  vec(width: number): string;
  builtin(name: Builtin): string;
  imageSize(texture: string): string;
  helper(name: string): void;
  require(feature: 'derivatives'): void;
};

export type CoreOp = {
  kind: 'core';
  name: string;
  category: string;
  doc: string;
  inputs: readonly PortSpec[];
  result: ResultType;
  eval: OpKind;
  parts?: number;
  emit(args: Record<string, string>, context: EmitContext): string;
  js?(args: Record<string, Vector>, consts: ConstArgs, context: EvalContext): Vector;
};

export type SubGraph = {
  nodes: GraphNode[];
  output: InputValue;
};

export type LibraryOp = {
  kind: 'library';
  name: string;
  category: string;
  doc: string;
  inputs: readonly PortSpec[];
  result: ResultType;
  graph(consts: ConstArgs, types: Record<string, ValueType | undefined>): SubGraph;
};

export type Op = CoreOp | LibraryOp;
