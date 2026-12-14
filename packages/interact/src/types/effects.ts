import type {
  NamedEffect,
  RangeOffset,
  ScrubTransitionEasing,
  MotionAnimationOptions,
} from '@wix/motion';
import type { PluginFields } from './plugins';

type Fill = 'none' | 'forwards' | 'backwards' | 'both';

type MotionKeyframeEffect = {
  name: string;
  keyframes: Keyframe[];
};

export type CustomEffectStops = Record<string, number[]>;

export type CustomEffectValues =
  | CustomEffectStops
  | { x?: CustomEffectStops; y?: CustomEffectStops };

export type SceneEventDetail = {
  sceneId?: string;
  values: Record<string, number>;
};

export type TimeAnimationTriggerType = 'once' | 'repeat' | 'alternate' | 'state';

export type StateAction = 'add' | 'remove' | 'toggle' | 'clear';

// a string other than the enum values is an effectId in config.effects
export type ReducedMotionPolicy = 'ignore' | 'cancel' | 'collapse' | (string & {});

type EffectEffectProperty =
  | {
      keyframeEffect: MotionKeyframeEffect;
    }
  | {
      namedEffect: NamedEffect;
    }
  | {
      customEffect: ((element: Element, progress: any) => void) | CustomEffectValues;
    };

export type TimeEffect = {
  duration: number;
  easing?: string;
  iterations?: number;
  alternate?: boolean;
  fill?: Fill;
  reversed?: boolean;
  delay?: number;
  triggerType?: TimeAnimationTriggerType;
  composite?: CompositeOperation;
} & EffectEffectProperty;

export type ScrubEffect = {
  easing?: string;
  iterations?: number;
  alternate?: boolean;
  fill?: Fill;
  reversed?: boolean;
  composite?: CompositeOperation;
  rangeStart?: RangeOffset;
  rangeEnd?: RangeOffset;
  centeredToTarget?: boolean;
  transitionDuration?: number;
  transitionEasing?: ScrubTransitionEasing;
} & EffectEffectProperty;

export type TransitionOptions = {
  duration?: number;
  delay?: number;
  easing?: string;
};

export type StyleProperty = {
  name: string;
  value: string;
};

export type TransitionProperty = StyleProperty & TransitionOptions;

export type StateEffect = {
  key?: string;
  effectId?: string;
  stateAction?: StateAction;
} & {
  transition?: TransitionOptions & {
    styleProperties: StyleProperty[];
  };
  transitionProperties?: TransitionProperty[];
};

export type EffectBase = {
  key?: string;
  listContainer?: string;
  listItemSelector?: string;
  conditions?: string[];
  selector?: string;
  effectId?: string;
  reducedMotionPolicy?: ReducedMotionPolicy;
  sceneId?: string;
} & PluginFields; // `$<name>` fields route to plugins registered via `Interact.use()`

export type EffectRef = EffectBase & { effectId: string };

export type Effect = EffectBase & (TimeEffect | ScrubEffect | StateEffect);

export type AnimationOptions<T extends 'time' | 'scrub'> = MotionAnimationOptions<T> &
  EffectEffectProperty;

export type OneOf<T extends Record<string, unknown>> =
  | {
      [K in keyof T]: Pick<T, K> & Partial<Record<Exclude<keyof T, K>, never>>;
    }[keyof T]
  | Partial<Record<keyof T, never>>;

export type EffectProperty = OneOf<{
  namedEffect: NamedEffect;
  keyframeEffect: MotionKeyframeEffect;
  transition: TransitionOptions & { styleProperties: StyleProperty[] };
  transitionProperties: TransitionProperty[];
  customEffect: ((element: Element, progress: any) => void) | CustomEffectValues;
}>;
