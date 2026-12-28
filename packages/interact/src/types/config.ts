import type { TriggerType, TriggerParams } from './triggers';
import type {
  Effect,
  EffectRef,
  EffectProperty,
  ReducedMotionPolicy,
  TimeAnimationTriggerType,
} from './effects';
import type { PluginFields } from './plugins';

export type Condition = {
  type: 'media' | 'container' | 'selector';
  predicate: string;
};

export type SequenceOptionsConfig = {
  delay?: number;
  offset?: number;
  offsetEasing?: string | ((p: number) => number);
  sequenceId?: string;
  conditions?: string[];
  triggerType?: TimeAnimationTriggerType;
  reducedMotionPolicy?: ReducedMotionPolicy;
};

export type SequenceConfig = SequenceOptionsConfig & {
  effects: (Effect | EffectRef)[];
};

export type SequenceConfigRef = {
  sequenceId: string;
} & {
  delay?: number;
  offset?: number;
  offsetEasing?: string | ((p: number) => number);
  conditions?: string[];
  reducedMotionPolicy?: ReducedMotionPolicy;
};

export type InteractionTrigger = {
  key: string;
  listContainer?: string;
  listItemSelector?: string;
  trigger: TriggerType;
  params?: TriggerParams;
  conditions?: string[];
  selector?: string;
  reducedMotionPolicy?: ReducedMotionPolicy;
} & PluginFields; // `$<name>` fields route to plugins registered via `Interact.use()`

export type Interaction = InteractionTrigger & {
  effects?: ((Effect | EffectRef) & { interactionId?: string })[];
  sequences?: (SequenceConfig | SequenceConfigRef)[];
};

export type InteractConfig = {
  effects?: Record<string, Effect>;
  sequences?: Record<string, SequenceConfig>;
  conditions?: Record<string, Condition>;
  interactions: Interaction[];
};

export type ElementIdentifier = {
  key: string;
  listContainer?: string;
  listItemSelector?: string;
  selector?: string;
};

// how generate() wires a scrollState effect: a time effect by a timeline trigger, a state effect by a container query
export type ScrollStateWiring = 'trigger' | 'container';

export type ResolvedEffect = ElementIdentifier &
  EffectProperty & {
    effectId: string;
    conditions: string[];
    triggerType: TimeAnimationTriggerType;
    initial: boolean;
    suffix?: string;
    // the effect's position in the config (see getSlotKey)
    slotKey?: string;
    // of a scrollState interaction's effect, when CSS wires it (see getScrollStateWiring)
    scrollStateWiring?: ScrollStateWiring;
    // the effect's reduced-motion variants, each under its reserved media (see getReducedMotionVariants)
    variants?: ResolvedEffect[];
  };

export type ResolvedSequence = {
  sequenceId: string;
  triggerType: TimeAnimationTriggerType;
  delay: number;
  offset: number;
  offsetEasing: string;
  conditions: string[];
  reducedMotionPolicy: ReducedMotionPolicy;
  effects: ResolvedEffect[];
};
