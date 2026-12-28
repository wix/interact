// Triggers
export type {
  TriggerType,
  Axis,
  PointerMoveAxis,
  ScrollDirection,
  ScrollStateAxis,
  ScrollStateScroller,
  ScrollStateScrollerContainer,
  EventTriggerParams,
  ViewEnterParams,
  PointerMoveParams,
  AnimationEndParams,
  ScrollStateParams,
  TriggerParams,
  RangeOffset,
} from './triggers';

// Effects
export type {
  TimeAnimationTriggerType,
  StateAction,
  TimeEffect,
  ScrubEffect,
  TransitionOptions,
  StyleProperty,
  TransitionProperty,
  StateEffect,
  EffectRef,
  Effect,
  CustomEffectStops,
  CustomEffectValues,
  CustomEffectEventDetail,
} from './effects';

// Config
export type {
  Condition,
  SequenceOptionsConfig,
  SequenceConfig,
  SequenceConfigRef,
  InteractionTrigger,
  Interaction,
  InteractConfig,
} from './config';

// Controller
export type { IInteractionController, IInteractElement } from './controller';

// CSS generation
export type { GenerateOptions } from './css';

// Options
export type { InteractOptions } from './handlers';

// Plugins
export type {
  InteractPlugin,
  InteractPluginContext,
  InteractPluginCleanup,
  InteractPluginOptions,
  InteractPluginSchema,
  InteractPluginConfigMap,
  InteractPluginStyleContext,
  InteractPluginStyleGenerator,
  InteractPluginStyles,
  PluginFields,
} from './plugins';
