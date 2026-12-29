import type {
  InteractConfig,
  Effect,
  EffectRef,
  Interaction,
  ResolvedEffect,
  ResolvedSequence,
  EffectProperty,
  FullEffect,
  ResolveOptions,
  ResolveEffectOptions,
  ScrollStateParams,
  ScrollStateWiring,
  SequenceConfig,
  SequenceConfigRef,
  StateEffect,
  TimeAnimationTriggerType,
  TimeEffect,
  TriggerType,
} from '../types';
import { getCSSAnimation } from '@wix/motion';
import { isTemplatedKey, generateId, getStateStyleProperties, isTransitionEffect } from '../utils';
import { shouldUseInitial } from './utilities';
import { getReducedMotionPolicy, getReducedMotionVariants } from './reducedMotion';
import { getScrollStateCSSSupport } from './cssUtils';
import { effectToAnimationOptions } from '../handlers/utilities';

const TIME_TRIGGER_TO_DEFAULT_TYPE: Map<TriggerType, TimeAnimationTriggerType> = new Map([
  ['viewEnter', 'once'],
  ['animationEnd', 'once'],
  ['hover', 'alternate'],
  ['click', 'alternate'],
  ['activate', 'alternate'],
  ['interest', 'alternate'],
  ['scrollState', 'alternate'],
]);

// whether CSS has rules for the effect - a customEffect plays at runtime only, but falls back its list entries
function hasCSSRules(
  { namedEffect, keyframeEffect, customEffect }: FullEffect,
  isPointerMove: boolean,
): boolean {
  if (namedEffect) {
    // With the 2D nature of pointerMove namedEffects, there is no easy way to mimic the
    // behavior with CSSAnimations.
    return !isPointerMove && !!namedEffect.type;
  }
  return !!keyframeEffect || !(customEffect && isPointerMove);
}

// the effect with only the animation source CSS can express, if any
function resolveBody(
  effect: FullEffect & Omit<ResolvedEffect, keyof EffectProperty>,
  isPointerMove: boolean,
): ResolvedEffect {
  const { namedEffect, customEffect, keyframeEffect, transition, transitionProperties, ...rest } =
    effect;

  if (namedEffect) {
    return isPointerMove || !namedEffect.type ? rest : { namedEffect, ...rest };
  } else if (keyframeEffect) {
    return { keyframeEffect, ...rest };
  } else if (customEffect) {
    return rest;
  } else if (transition) {
    return { transition, ...rest };
  } else {
    return transitionProperties ? { transitionProperties, ...rest } : rest;
  }
}

/**
 * How generate() wires an effect of a scrollState interaction (not of its sequences) to the scroll-state in CSS,
 * ignoring state gates and the effect's conditions: a time effect by a timeline trigger on its CSS animations, and a
 * toggled state effect with styles by a container query. A state that's only added or removed on enter isn't a
 * function of the scroll-state, so it's set at runtime. The runtime asks it too, so it doesn't play what CSS does.
 */
export function getScrollStateWiring(
  effect: Effect | ResolvedEffect,
  params: ScrollStateParams,
): ScrollStateWiring | undefined {
  // resolveEffectForCSS omits template targets even when the runtime has resolved a concrete item.
  if (effect.key && isTemplatedKey(effect.key)) {
    return undefined;
  }

  const support = getScrollStateCSSSupport(params);
  // an entrance's `initial` is only for viewEnter (see shouldUseInitial), so it isn't checked
  const { namedEffect, keyframeEffect } = effect as ResolvedEffect;

  if (namedEffect || keyframeEffect) {
    const hasAnimations =
      support.trigger &&
      getCSSAnimation(null, effectToAnimationOptions(effect as TimeEffect)).some(
        ({ name }) => name,
      );
    return hasAnimations ? 'trigger' : undefined;
  }

  if (!isTransitionEffect(effect)) {
    return undefined;
  }

  const { stateAction = 'toggle' } = effect as StateEffect;
  const isToggled =
    support.container &&
    stateAction === 'toggle' &&
    getStateStyleProperties(effect as StateEffect).length > 0;
  return isToggled ? 'container' : undefined;
}

export function resolveEffectForCSS(
  effect: Effect | EffectRef,
  interaction: Interaction,
  config: InteractConfig,
  fallbackId?: string,
  options: ResolveEffectOptions = {},
): ResolvedEffect | null {
  const { effects = {}, conditions: configConditions = {} } = config;
  const { key: interactionKey, trigger, conditions: interactionConditions = [] } = interaction;
  const isPointerMove = trigger === 'pointerMove';

  // ensuring the original reference of the effect has an id (required for states)
  if (!effect.effectId) {
    effect.effectId = fallbackId || generateId();
  }
  const { effectId } = effect;

  const fullEffect: FullEffect = { ...(effects[effectId] || {}), ...effect };

  let { key, conditions, triggerType } = fullEffect;

  if (!key) {
    if (!interactionKey) {
      return null;
    }
    key = interactionKey;
  }
  if (isTemplatedKey(key)) {
    // should probably find a way to support those
    return null;
  }

  const interactionMediaConditions = interactionConditions.filter(
    (condition: string) => configConditions[condition]?.type === 'media',
  );

  conditions = [
    ...new Set(
      [...(conditions || []), ...interactionMediaConditions].filter(
        (condition: string) => configConditions[condition],
      ),
    ),
  ];

  if (!triggerType) {
    triggerType = TIME_TRIGGER_TO_DEFAULT_TYPE.get(trigger)!;
  }

  const { namedEffect, keyframeEffect } = fullEffect;
  // Need to verify validity of name for CSS?
  if (!namedEffect && keyframeEffect && !keyframeEffect.name) {
    const canUseEffectId = effectId && !(effects[effectId] && 'keyframeEffect' in effect);
    keyframeEffect.name = canUseEffectId ? effectId : generateId();
  }

  if (!hasCSSRules(fullEffect, isPointerMove)) {
    return null;
  }

  const full = { ...fullEffect, key, conditions, effectId, triggerType };
  const resolved = { ...full, initial: shouldUseInitial(interaction, full) };

  // a sequence's stagger and reverse need its runtime, so only its effects' paused animations are generated
  const scrollStateParams =
    trigger === 'scrollState' && !options.inSequence
      ? ((interaction.params || {}) as ScrollStateParams)
      : undefined;
  // a reduced-motion variant's body may differ from the original's, so each is wired by its own
  const toCSSBody = (effect: typeof resolved): ResolvedEffect => {
    const body = resolveBody(effect, isPointerMove);
    const scrollStateWiring = scrollStateParams && getScrollStateWiring(body, scrollStateParams);
    return scrollStateWiring ? { ...body, scrollStateWiring } : body;
  };

  const variants = getReducedMotionVariants(
    resolved,
    getReducedMotionPolicy(
      fullEffect.reducedMotionPolicy,
      options.policy,
      interaction.reducedMotionPolicy,
      options.defaultPolicy,
    ),
    { effects, force: options.force, collapsesStagger: options.collapsesStagger },
  ).map(toCSSBody);

  return variants.length ? { ...toCSSBody(resolved), variants } : null;
}

export function resolveSequenceForCSS(
  sequence: SequenceConfig | SequenceConfigRef,
  interaction: Interaction,
  config: InteractConfig,
  fallbackId?: string,
  getSlotKey?: (effectIndex: number) => string,
  options: ResolveOptions = {},
): ResolvedSequence | null {
  const { sequences = {}, conditions: configConditions = {} } = config;
  const { trigger, conditions: interactionConditions = [] } = interaction;

  if (!sequence.sequenceId) {
    sequence.sequenceId = fallbackId || generateId();
  }

  const { sequenceId } = sequence;
  const fullSequence = { ...(sequences[sequenceId] || {}), ...sequence };
  const policy = getReducedMotionPolicy(
    fullSequence.reducedMotionPolicy,
    interaction.reducedMotionPolicy,
    options.defaultPolicy,
  );

  let {
    effects,
    conditions,
    triggerType,
    delay = 0,
    offset = 0,
    offsetEasing = 'linear',
  } = fullSequence;

  if (typeof offsetEasing === 'function') {
    return null; // CSS does not support JS functions for easing
  }
  if (!effects) {
    return null; // an unresolved sequence reference
  }

  if (!triggerType) {
    triggerType = TIME_TRIGGER_TO_DEFAULT_TYPE.get(trigger)!;
  }

  const interactionMediaConditions = interactionConditions.filter(
    (condition: string) => configConditions[condition]?.type === 'media',
  );

  conditions = [
    ...new Set(
      [...(conditions || []), ...interactionMediaConditions].filter(
        (condition: string) => configConditions[condition],
      ),
    ),
  ];
  // resolving effects and cascading the conditions from sequence
  const resolvedEffects = effects.map((effect, index) => {
    const resolved = resolveEffectForCSS(
      { ...effect, triggerType, conditions: [...(effect.conditions || []), ...conditions] },
      interaction,
      config,
      `${sequenceId}-eff-${index}`,
      { ...options, policy, collapsesStagger: policy !== 'ignore', inSequence: true },
    );
    return resolved && Object.assign(resolved, { slotKey: getSlotKey?.(index) });
  });

  // removing unsupported effects and the whole sequence if all are unsupported
  const filteredEffects = resolvedEffects.filter((effect) => effect !== null);
  if (!filteredEffects.length) {
    return null;
  }

  return {
    sequenceId,
    triggerType,
    conditions,
    delay,
    offset,
    offsetEasing,
    reducedMotionPolicy: policy,
    effects: filteredEffects,
  };
}
