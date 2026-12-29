export const RETRIGGER_TYPES = ['repeat', 'alternate', 'state'];
export const SCRUB_TRIGGERS = ['viewProgress', 'pointerMove'];

export type Severity = 'error' | 'warning' | 'info';

export type Path = (string | number)[];

export type SemanticIssue = {
  code: 'custom';
  path: Path;
  message: string;
  params: { domainCode: string };
  severity?: Severity;
};

export type ValidationError = {
  code: string;
  message: string;
  path: Path;
  severity: Severity;
  hint?: string;
};

export type ValidationResult = {
  valid: boolean;
  errors: ValidationError[];
};

export type EffectParamSchema = {
  type: string;
  values?: readonly unknown[];
  min?: number;
  max?: number;
  int?: boolean;
  default?: unknown;
};

export type EffectSchema = Record<string, EffectParamSchema>;

export type ValidateOptions = {
  strict?: boolean;
  max?: number;
  severityOverrides?: Record<string, Severity | 'off'>;
};

export type AnyEffect = {
  key?: string;
  effectId?: string;
  selector?: string;
  listContainer?: string;
  listItemSelector?: string;
  triggerType?: string;
  stateAction?: string;
  fill?: string;
  delay?: number;
  duration?: number;
  iterations?: number;
  reducedMotionPolicy?: string;
  namedEffect?: { type?: string; range?: unknown; [k: string]: unknown };
  keyframeEffect?: { name?: string; keyframes?: Array<Record<string, unknown>> };
  transition?: { styleProperties?: unknown[] };
  transitionProperties?: unknown[];
  rangeStart?: { offset?: { value?: number; unit?: string } };
  rangeEnd?: { offset?: { value?: number; unit?: string } };
  conditions?: string[];
};

export type AnySequence = {
  triggerType?: string;
  sequenceId?: string;
  offsetEasing?: string | ((...args: unknown[]) => unknown);
  effects?: AnyEffect[];
  conditions?: string[];
  reducedMotionPolicy?: string;
};

export type AnyInteraction = {
  key?: string;
  trigger?: string;
  selector?: string;
  listContainer?: string;
  listItemSelector?: string;
  params?: {
    hitArea?: string;
    axis?: string;
    inset?: string;
    effectId?: string;
    offset?: number | { value?: number; unit?: string };
    direction?: string;
    scroller?: string | { scrollerSelector?: string; containerName?: string };
  };
  effects?: AnyEffect[];
  sequences?: AnySequence[];
  conditions?: string[];
  reducedMotionPolicy?: string;
};

export type AnyConfig = {
  effects?: Record<string, AnyEffect>;
  sequences?: Record<string, AnySequence>;
  interactions: AnyInteraction[];
};

export type Visitors = {
  onInteraction?: (path: Path, interaction: AnyInteraction) => void;
  // `owner` is the parent interaction (carrying trigger/key/selector/params), or
  // `undefined` for top-level registry effects/sequences whose trigger context is
  // unknown until their reference site. Trigger-aware checks skip `owner === undefined`.
  // `sequence` is the effect's parent sequence, when it's in one.
  onEffect: (
    path: Path,
    effect: AnyEffect,
    isTopLevel: boolean,
    owner?: AnyInteraction,
    sequence?: AnySequence,
  ) => void;
  onSequence: (
    path: Path,
    sequence: AnySequence,
    isTopLevel: boolean,
    owner?: AnyInteraction,
  ) => void;
};
