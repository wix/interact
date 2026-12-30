export type ValueType = 'float' | 'vec2' | 'vec3' | 'vec4';

export type ParamType = ValueType | 'image';

export type Literal = number | number[];

export type InputValue = Literal | string;

export type GraphNode = {
  id: string;
  op: string;
  in?: Record<string, InputValue>;
};

export type GraphParam = {
  id: string;
  type: ParamType;
  default?: Literal;
  min?: number;
  max?: number;
  label?: string;
};

export type OutputName = 'color' | 'position' | 'normal' | 'roughness' | 'metalness' | 'emissive';

export type ShaderGraph = {
  format?: 'shader-graph';
  version?: 1;
  params?: GraphParam[];
  nodes: GraphNode[];
  output?: InputValue;
  outputs?: Partial<Record<OutputName, InputValue>>;
};

export type Diagnostic = {
  code: DiagnosticCode;
  message: string;
  node?: string;
  port?: string;
  expected?: string;
  got?: string;
};

export type DiagnosticCode =
  | 'structure'
  | 'invalid-id'
  | 'duplicate-id'
  | 'unknown-op'
  | 'unknown-input'
  | 'missing-input'
  | 'bad-reference'
  | 'forward-reference'
  | 'unknown-param'
  | 'bad-literal'
  | 'bad-enum'
  | 'bad-int'
  | 'type-mismatch'
  | 'width-mismatch'
  | 'swizzle'
  | 'output'
  | 'stage'
  | 'target'
  | 'budget'
  | 'internal'
  | 'unused-node'
  | 'unused-param';

export type CompileOptions = {
  maxNodes?: number;
  maxExpandedNodes?: number;
  maxFetches?: number;
};

export type ShaderStats = {
  nodes: number;
  expandedNodes: number;
  fetches: number;
  vertexFetches: number;
  usesTime: boolean;
  usesDerivatives: boolean;
  deforms: boolean;
};

export type ProgramNode = {
  id: string;
  op: string;
  in: Record<string, InputValue>;
  type: ValueType;
  width: number;
  inputs: Record<string, ValueType | undefined>;
};

export type Program = {
  nodes: ProgramNode[];
  params: GraphParam[];
  aliases: Record<string, InputValue>;
  outputs: Partial<Record<OutputName, InputValue>>;
  stages: { vertex: string[]; fragment: string[] };
};

export type CompiledGraph = {
  ok: true;
  program: Program;
  stats: ShaderStats;
  warnings: Diagnostic[];
};

export type CompileFailure = {
  ok: false;
  errors: Diagnostic[];
  warnings: Diagnostic[];
};

export type CompileResult = CompiledGraph | CompileFailure;

export type ShaderTarget = 'glsl100' | 'glsl300' | 'wgsl';

export type UniformBinding = {
  param: string;
  name: string;
  type: ValueType;
  default: number[];
  offset?: number;
};

export type ImageBinding = {
  param: string;
  name: string;
  binding?: number;
  sizeUniform?: string;
};

export type GeneratedShader = {
  target: ShaderTarget;
  vertex: string;
  fragment: string;
  uniforms: UniformBinding[];
  images: ImageBinding[];
  uniformBufferSize?: number;
  extensions: string[];
  deforms: boolean;
  warnings: Diagnostic[];
};
