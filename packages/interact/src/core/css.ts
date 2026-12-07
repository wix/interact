import type {
  InteractConfig,
  Interaction,
  ResolvedEffect,
  ResolvedSequence,
  Condition,
  ListPropertyName,
  CSSRuleData,
  InteractPluginStyles,
  GenerateOptions,
  ReducedMotionPolicy,
  ScrollStateParams,
  StateAction,
  TimeAnimationTriggerType,
  Effect,
  StateEffect,
  TimeEffect,
} from '../types';
import { PLUGIN_FIELD_PREFIX } from '../types';
import {
  camelToKebabCase,
  getStateStyleProperties,
  transitionEffectToTransitionsList,
  getFullPredicateByType,
  getSelectorCondition,
  getContainerPredicates,
  isTransitionEffect,
} from '../utils';
import { Interact, getSelector } from './Interact';
import { resolveEffectForCSS, resolveSequenceForCSS } from './resolvers';
import { getElementHash } from './utilities';
import { isReducedMotionVariant, withReducedMotionConditions } from './reducedMotion';
import {
  LIST_ANIMATION_PROPERTY_NAMES,
  LIST_PROPERTY_NAMES,
  LIST_PROPERTY_FALLBACKS,
  keyframesToCSS,
  CSSRuleToString,
  buildListsRule,
  buildAtPropertyRules,
  getCustomPropName,
  buildSequenceListsRule,
  buildTimelineScopeRule,
  buildAnimationTriggerListsRule,
  buildScrollStateSetupRules,
  getScrollStateName,
  getScrollStateOffsetCss,
  getScrollStateRangeCss,
  isZeroScrollStateOffset,
  usesScrollStateThreshold,
  getScrollerContainerName,
  getScrollerId,
  LIST_KINDS,
  listKind,
  ROOT_SCROLLER_ID,
  SCROLL_TRIGGER_SUPPORTS,
} from './cssUtils';
import type {
  ListKind,
  ListSlots,
  ScrollStateHost,
  ScrollThreshold,
  TimelineTrigger,
  TimelineTriggerSource,
} from './cssUtils';
import { effectToAnimationOptions } from '../handlers/utilities';
import {
  getCSSAnimation,
  getRegisteredEffect,
  MotionKeyframeEffect,
  TriggerVariant,
} from '@wix/motion';
import type { AnimationEffectAPI } from '@wix/motion';

export const DEFAULT_INITIAL = [
  { name: 'visibility', value: 'hidden' },
  { name: 'clip-path', value: 'none', important: true },
  { name: 'transform', value: 'none', important: true },
  { name: 'translate', value: 'none', important: true },
  { name: 'scale', value: 'none', important: true },
  { name: 'rotate', value: 'none', important: true },
];

type AnimationPropertyName = (typeof LIST_ANIMATION_PROPERTY_NAMES)[number];

type ListCounters = ListSlots & {
  slotsInInteraction: number;
  touched: boolean;
};
type SlotUsage = Record<ListKind, boolean>;
const NO_SLOTS: SlotUsage = { animation: false, transition: false, timeline: false };
type KeyframeSlotMember = { slotKey: string; getNames: (suffix?: string) => string[] };
type TargetContext = {
  key: string;
  childSelector?: string;
  partSelectors: Set<string>;
  assigned: Set<string>;
  animation: ListCounters;
  transition: ListCounters;
  timeline: ListCounters;
  // namedEffects by the animation list entry they write (see getKeyframeSlots)
  keyframeEntries: Map<string, KeyframeSlotMember[]>;
  hasAnimationTrigger: boolean;
};
type TargetsMap = Map<string, TargetContext>;

// a scrollState interaction whose trigger generate() wires
type ScrollStateCSS = {
  host: ScrollStateHost;
  // of the interaction, which holds its timeline triggers when CSS can't select its scroller
  source: TimelineTriggerSource;
  offsetCss: string;
  isZeroOffset: boolean;
  axisCss: 'block' | 'inline';
  rangeCss: string;
  scrolled?: string;
  usesThreshold: boolean;
  support: ScrollStateCSSSupport;
};

type ScrollStateCSSSupport = {
  // time effects, by a timeline trigger
  trigger: boolean;
  // toggled state effects, by a container query
  container: boolean;
};

type GenerateContext = {
  config: InteractConfig;
  configConditions: Record<string, Condition>;
  targetsMap: TargetsMap;
  keyframesMap: Map<string, Keyframe[]>;
  keyframeSlots: Map<string, string>;
  // view timelines whose targets may be outside their source's subtree
  scopedTimelines: string[];
  // only collecting the effects' list entries for getKeyframeSlots, without generating CSS
  collectSlots: boolean;
  useFirstChild: boolean;
  forceReducedMotion: boolean;
  reducedMotionPolicy: ReducedMotionPolicy;
  plugins?: InteractPluginStyles;
  configIndex?: number;
  // of the interaction being parsed
  scrollState?: ScrollStateCSS;
  // shared by the config's scrollState interactions, by their scroller, axis and offset (or range for triggers)
  scrollStateHosts: Map<string, ScrollStateHost>;
  scrollThresholds: Map<string, ScrollThreshold>;
  timelineTriggers: Map<string, TimelineTrigger>;
};

function createTargetContext(key: string, childSelector?: string): TargetContext {
  const createListCounters = (): ListCounters => ({
    listIndex: 0,
    slotCursor: 0,
    slotsInInteraction: 0,
    slotsInSequence: 0,
    touched: false,
  });

  return {
    key,
    childSelector,
    partSelectors: new Set<string>(),
    assigned: new Set<string>(),
    animation: createListCounters(),
    transition: createListCounters(),
    timeline: createListCounters(),
    keyframeEntries: new Map<string, KeyframeSlotMember[]>(),
    hasAnimationTrigger: false,
  };
}

function getCustomProps(
  target: TargetContext,
  useSlots: SlotUsage,
  configIndex?: number,
): Record<ListPropertyName, string> {
  return Object.fromEntries(
    LIST_PROPERTY_NAMES.map((name) => {
      const kind = listKind(name);
      const { listIndex, slotCursor, slotsInSequence } = target[kind];
      return [
        name,
        useSlots[kind]
          ? getCustomPropName(name, slotCursor + slotsInSequence, true, configIndex)
          : getCustomPropName(name, listIndex, false, configIndex),
      ];
    }),
  ) as Record<ListPropertyName, string>;
}

function endEffect(
  target: TargetContext,
  wrote: Record<ListKind, boolean>,
  useSlots: SlotUsage,
): void {
  LIST_KINDS.forEach((kind) => {
    if (!wrote[kind]) {
      return;
    }

    target[kind].touched = true;
    if (useSlots[kind]) {
      target[kind].slotsInSequence += 1;
    }
  });
}

function getEffectListKind(effect: ResolvedEffect): ListKind | null {
  const { namedEffect, keyframeEffect, transition, transitionProperties } = effect;

  if (namedEffect || keyframeEffect) {
    return 'animation';
  }
  if (transition || transitionProperties) {
    return 'transition';
  }
  return null;
}

// an effect's variants are of the same kind, but only some of them may be expressible in CSS
function getVariantsListKind(effect: ResolvedEffect): ListKind | null {
  return (effect.variants || [effect]).map(getEffectListKind).find(Boolean) || null;
}

function getSlotUsage(sequence: ResolvedSequence): Map<string, SlotUsage> {
  const counts = new Map<string, Record<ListKind, number>>();

  sequence.effects.forEach((effect) => {
    const kind = getVariantsListKind(effect);
    if (!kind) {
      return;
    }

    const targetHash = getElementHash(effect);
    const count = counts.get(targetHash) || { animation: 0, transition: 0, timeline: 0 };
    count[kind] += 1;
    counts.set(targetHash, count);
  });

  return new Map(
    [...counts].map(([targetHash, { animation, transition }]) => [
      targetHash,
      { animation: animation > 1, transition: transition > 1, timeline: false },
    ]),
  );
}

function endSequence(target: TargetContext): void {
  LIST_KINDS.forEach((kind) => {
    const counters = target[kind];
    counters.slotsInInteraction = Math.max(counters.slotsInInteraction, counters.slotsInSequence);
    counters.slotsInSequence = 0;
  });
}

function endInteraction(target: TargetContext): void {
  LIST_KINDS.forEach((kind) => {
    const counters = target[kind];
    counters.listIndex += counters.touched ? 1 : 0;
    counters.slotCursor += counters.slotsInInteraction;
    counters.slotsInInteraction = 0;
    counters.touched = false;
  });
}

const LIST_PROPERTY_NAMES_MOTION: Record<AnimationPropertyName, string> = {
  animation: 'animation',
  'animation-composition': 'composition',
  'animation-timeline': 'animationTimeline',
  'animation-range': 'animationRange',
};

const TRIGGER_TYPE_TO_ACTIONS: Record<TimeAnimationTriggerType, string> = {
  alternate: 'play-forwards play-backwards',
  once: 'play',
  repeat: 'replay reset',
  state: 'play pause',
};

function withContainers(containers: string[]): Pick<CSSRuleData, 'containers'> {
  return containers.length ? { containers } : {};
}

// CSS can't select an element's own or nearest scroll container, so their interactions are wired at runtime.
// A scroller described several times takes its first description.
function getScrollStateHost(
  ctx: GenerateContext,
  scroller: NonNullable<ScrollStateParams['scroller']>,
): ScrollStateHost | undefined {
  if (scroller === 'self' || scroller === 'nearest') {
    return undefined;
  }

  const { selector, containerName } =
    scroller === 'root' ? { selector: ':root', containerName: undefined } : scroller;
  if (!selector && !containerName) {
    return undefined;
  }

  const id =
    scroller === 'root'
      ? ROOT_SCROLLER_ID
      : selector
        ? getScrollerId(selector)
        : `name ${containerName}`;
  const existing = ctx.scrollStateHosts.get(id);
  if (existing) {
    return existing;
  }

  const host = {
    id,
    selector,
    containerName: containerName || getScrollerContainerName(id),
    ownsContainer: !containerName,
    usesScrolled: false,
    used: false,
  };
  ctx.scrollStateHosts.set(id, host);
  return host;
}

/**
 * Which of a scrollState interaction's effects generate() wires in CSS, outside sequences:
 * - a time effect without a direction, since switching an animation between triggers by the scroll direction
 *   re-applies their actions, which in current browsers rewinds an animation that's already finished in its direction
 * - a toggled state effect, unless its scroller is a container the page only names and it has an offset, since such
 *   a container can't hold the offset's threshold animation
 * CSS can't select an element's own or nearest scroll container, so neither is wired for them.
 */
export function getScrollStateCSSSupport({
  offset = 0,
  direction,
  scroller = 'root',
}: ScrollStateParams): ScrollStateCSSSupport {
  const hasHost =
    scroller === 'root' ||
    (typeof scroller === 'object' && !!(scroller.selector || scroller.containerName));

  return {
    trigger: hasHost && !direction,
    container:
      hasHost &&
      (typeof scroller !== 'object' || !!scroller.selector || isZeroScrollStateOffset(offset)),
  };
}

/** Whether generate() wires an effect of a scrollState interaction (not of its sequences) in CSS. */
export function isScrollStateEffectInCSS(effect: Effect, params: ScrollStateParams): boolean {
  const support = getScrollStateCSSSupport(params);

  if (isTransitionEffect(effect)) {
    const { stateAction = 'toggle', transition, transitionProperties } = effect as StateEffect;
    const styleProperties = transition?.styleProperties || transitionProperties || [];
    return support.container && stateAction === 'toggle' && styleProperties.length > 0;
  }

  const { namedEffect, keyframeEffect } = effect as ResolvedEffect;
  return (
    support.trigger &&
    !!(namedEffect || keyframeEffect) &&
    getCSSAnimation(null, effectToAnimationOptions(effect as TimeEffect)).some(({ name }) => name)
  );
}

function getScrollStateCSS(
  ctx: GenerateContext,
  interaction: Interaction,
): ScrollStateCSS | undefined {
  const params = (interaction.params || {}) as ScrollStateParams;
  const { offset = 0, direction, axis = 'y', scroller = 'root' } = params;
  const host = getScrollStateHost(ctx, scroller);
  if (!host) {
    return undefined;
  }

  const isZeroOffset = isZeroScrollStateOffset(offset);
  const offsetCss = getScrollStateOffsetCss(offset);
  const axisCss = axis === 'x' ? 'inline' : 'block';

  return {
    host,
    source: {
      key: interaction.key,
      childSelector: getSelector(interaction, {
        asCombinator: true,
        useFirstChild: ctx.useFirstChild,
        addItemFilter: true,
      }),
    },
    offsetCss,
    isZeroOffset,
    axisCss,
    rangeCss: getScrollStateRangeCss(offsetCss),
    scrolled: direction && `${axisCss}-${direction}`,
    usesThreshold: usesScrollStateThreshold(params),
    support: getScrollStateCSSSupport(params),
  };
}

function getScrollThreshold(ctx: GenerateContext, scrollState: ScrollStateCSS): ScrollThreshold {
  const { host, axisCss, offsetCss, rangeCss } = scrollState;
  const thresholdKey = `${host.id} ${axisCss} ${offsetCss}`;
  const existing = ctx.scrollThresholds.get(thresholdKey);
  if (existing) {
    return existing;
  }

  const index = ctx.scrollThresholds.size;
  const threshold = {
    host,
    propName: getScrollStateName('--intrct-scrl', index, ctx.configIndex),
    keyframesName: getScrollStateName('intrct-scrl', index, ctx.configIndex),
    axisCss,
    rangeCss,
  };
  ctx.scrollThresholds.set(thresholdKey, threshold);
  return threshold;
}

// a container the page only names can't be selected, so its triggers are on their sources, by their nearest scroller
function getTimelineTriggerName(ctx: GenerateContext, scrollState: ScrollStateCSS): string {
  const { host, axisCss, rangeCss } = scrollState;
  const source = host.selector ? undefined : scrollState.source;
  host.used = true;
  const sourceKey = source ? ` ${source.key} ${source.childSelector || ''}` : '';
  const triggerKey = `${host.id}${sourceKey} ${axisCss} ${rangeCss}`;
  const existing = ctx.timelineTriggers.get(triggerKey);
  if (existing) {
    return existing.name;
  }

  const name = getScrollStateName('--intrct-trgr', ctx.timelineTriggers.size, ctx.configIndex);
  ctx.timelineTriggers.set(triggerKey, { host, source, name, axisCss, rangeCss });
  return name;
}

// the scroller's scroll-state a toggled state effect is applied in
function getScrollStateContainer(ctx: GenerateContext, scrollState: ScrollStateCSS): string {
  const { host, axisCss, usesThreshold, scrolled } = scrollState;
  host.used = true;
  host.usesScrolled ||= !!scrolled;

  const scrolledQuery = scrolled && `scroll-state(scrolled: ${scrolled})`;
  if (!usesThreshold) {
    const scrollableQuery = `scroll-state(scrollable: ${axisCss}-start)`;
    return `${host.containerName} ${scrolledQuery ? `${scrollableQuery} and ${scrolledQuery}` : scrollableQuery}`;
  }

  const thresholdQuery = `style(${getScrollThreshold(ctx, scrollState).propName}: 1)`;
  return `${host.containerName} ${scrolledQuery ? `${thresholdQuery} and ${scrolledQuery}` : thresholdQuery}`;
}

// the interaction's timeline is an entry of its source's view-timeline list
function triggerToCSS(
  ctx: GenerateContext,
  interaction: Interaction,
  triggerId: string,
  visited: Set<string>,
): CSSRuleData {
  const { key, conditions } = interaction;

  const media = getFullPredicateByType(conditions, ctx.configConditions, 'media');
  const selectorCondition = getSelectorCondition(conditions, ctx.configConditions);

  const childSelector = getSelector(interaction, {
    asCombinator: true,
    useFirstChild: ctx.useFirstChild,
    addItemFilter: true,
  });

  const sourceHash = getElementHash(interaction);
  const source = ctx.targetsMap.get(sourceHash) || createTargetContext(key, childSelector);
  const name = getCustomProps(source, NO_SLOTS, ctx.configIndex)['view-timeline'];
  endEffect(source, { animation: false, transition: false, timeline: true }, NO_SLOTS);
  ctx.targetsMap.set(sourceHash, source);
  visited.add(sourceHash);

  return {
    key,
    media,
    selectorCondition,
    ...withContainers(getContainerPredicates(conditions, ctx.configConditions)),
    childSelector,
    declarations: [
      {
        name,
        value: `--${triggerId}`,
      },
    ],
  };
}

function collectFieldPluginStyles(
  scope: 'interaction' | 'effect',
  source: Record<string, unknown>,
  key: string,
  media: string,
  plugins: InteractPluginStyles,
): CSSRuleData[] {
  const rules = [];
  for (const pluginName of Object.keys(plugins)) {
    const pluginField = `${PLUGIN_FIELD_PREFIX}${pluginName}`;
    if (!(pluginField in source)) {
      continue;
    }

    rules.push(
      ...plugins[pluginName](source[pluginField], {
        key,
        scope,
        config: source,
      }).map((data) => ({ ...data, key, media })),
    );
  }
  return rules;
}

function effectToCSS(
  ctx: GenerateContext,
  effect: ResolvedEffect,
  target: TargetContext,
  trigger: TriggerVariant,
  customProps: Record<ListPropertyName, string>,
  sequence?: ResolvedSequence,
): {
  rules: CSSRuleData[];
  keyframes: MotionKeyframeEffect[];
  wrote: Record<ListKind, boolean>;
} {
  const { assigned, childSelector, partSelectors } = target;
  const wrote: Record<ListKind, boolean> = { animation: false, transition: false, timeline: false };
  const {
    key,
    effectId,
    conditions,
    namedEffect,
    keyframeEffect,
    transition,
    transitionProperties,
    initial,
  } = effect;

  const media = getFullPredicateByType(conditions, ctx.configConditions, 'media');
  const selectorCondition = getSelectorCondition(conditions, ctx.configConditions);
  const containers = getContainerPredicates(conditions, ctx.configConditions);
  const scope = { key, media, selectorCondition, ...withContainers(containers) };

  const rules: CSSRuleData[] = [
    {
      ...scope,
      childSelector,
      declarations: [],
    },
  ];
  let keyframes: MotionKeyframeEffect[] = [];

  const { declarations } = rules[0];

  // a sequence's stagger and reverse need its runtime, so only its effects' paused animations are generated
  const scrollState = sequence ? undefined : ctx.scrollState;
  const triggerScrollState = scrollState?.support.trigger ? scrollState : undefined;
  const triggerProp = getCustomPropName(
    'animation-trigger',
    target.animation.listIndex,
    false,
    ctx.configIndex,
  );
  // an effect overriding a triggered one in its animation list entry
  const triggerReset = assigned.has(triggerProp)
    ? [{ name: triggerProp, value: LIST_PROPERTY_FALLBACKS['animation-trigger'] }]
    : [];

  if (ctx.plugins) {
    rules.push(...collectFieldPluginStyles('effect', effect, key, media, ctx.plugins));
  }

  // a 0-duration entrance can finish before it's marked as started, restarting a CSS animation that's held until
  // done, so CSS only hides its element and the runtime plays it
  const isInstantEntrance = initial && (effect as { duration?: number }).duration === 0;

  if ((namedEffect || keyframeEffect) && !isInstantEntrance) {
    const animationOptions = effectToAnimationOptions(effect);
    const cssAnimations = getCSSAnimation(null, animationOptions, trigger, sequence).filter(
      (anim) => anim.name,
    );
    const animationsByPart: Record<string, typeof cssAnimations> = cssAnimations.length
      ? {}
      : { '': [] };
    cssAnimations.forEach((anim) => {
      const part = anim.part || '';
      (animationsByPart[part] ||= []).push(anim);
    });

    // accumulate keyframes
    keyframes = cssAnimations.map((anim) => ({
      name: anim.name as string,
      keyframes: anim.keyframes,
    }));

    // declare custom parameters
    // TODO - register those to define with @property to prevent unintended override
    declarations.push(
      ...cssAnimations.flatMap(({ custom }) =>
        Object.entries(custom || {})
          .filter(([_, value]) => value !== undefined)
          .map(([key, value]) => ({ name: key, value: value as string | number })),
      ),
    );
    if (!triggerScrollState) {
      declarations.push(...triggerReset);
    }

    // TODO - part animations introduce a problem with cascade where to override it you must override all parts.
    // Currently this is in play only for background scroll effects, which are not mixed with other effects in cascade,
    // but this should be fixed. style queries may help in handling this and cascade in general by setting --active-effect-id and querying it by order.
    Object.entries(animationsByPart).forEach(([part, animations]) => {
      const animationDeclarations = LIST_ANIMATION_PROPERTY_NAMES.map((propertyName) => ({
        _listPropertyName: propertyName,
        name: customProps[propertyName],
        value: animations
          .map((animation) => {
            const name = LIST_PROPERTY_NAMES_MOTION[propertyName];
            return (
              (animation as Record<string, unknown>)[name] || LIST_PROPERTY_FALLBACKS[propertyName]
            );
          })
          .join(', '),
      })).filter(
        ({ _listPropertyName, name, value }) =>
          value !== LIST_PROPERTY_FALLBACKS[_listPropertyName] || assigned.has(name),
      );
      animationDeclarations.forEach(({ name }) => assigned.add(name));
      wrote.animation = wrote.animation || animationDeclarations.length > 0;

      const childOrPartSelector = part ? `[data-motion-part~="${part}"]` : childSelector;
      if (part && animationDeclarations.length) {
        partSelectors.add(childOrPartSelector!);
      }

      if (initial) {
        // declare animation custom properties with initial dependent on data-motion-enter
        rules.push({
          ...scope,
          childSelector: childOrPartSelector,
          declarations: DEFAULT_INITIAL,
          selectorSuffix: ':not([data-interact-enter])',
        });
        rules.push({
          ...scope,
          childSelector: childOrPartSelector,
          declarations: animationDeclarations,
          selectorSuffix: ':not([data-interact-enter="done"])',
        });
      } else {
        // declare animation custom properties
        if (part) {
          rules.push({
            ...scope,
            childSelector: childOrPartSelector,
            declarations: animationDeclarations,
          });
        } else {
          declarations.push(...animationDeclarations);
        }
      }

      // where triggers are supported, they play the animation, which stays paused if it's paused
      if (triggerScrollState && animations.length) {
        const triggerName = getTimelineTriggerName(ctx, triggerScrollState);
        const actions = TRIGGER_TYPE_TO_ACTIONS[effect.triggerType];
        assigned.add(triggerProp);
        target.hasAnimationTrigger = true;

        rules.push({
          ...scope,
          supports: SCROLL_TRIGGER_SUPPORTS,
          childSelector: childOrPartSelector,
          declarations: [
            {
              name: customProps.animation,
              value: animations
                .map(({ animation }) => animation.replace(/\s+paused$/, ''))
                .join(', '),
            },
            {
              name: triggerProp,
              value: animations.map(() => `${triggerName} ${actions}`).join(', '),
            },
          ],
        });
      }
    });
  } else if (transition || transitionProperties) {
    const properties = getStateStyleProperties(effect);
    const transitions = transitionEffectToTransitionsList(effect);

    // declaring transition custom property
    if (transitions.length || assigned.has(customProps.transition)) {
      declarations.push({
        name: customProps.transition,
        value: transitions.join(', ') || LIST_PROPERTY_FALLBACKS.transition,
      });
      assigned.add(customProps.transition);
      wrote.transition = true;
    }

    // adding state rule
    rules.push({
      ...scope,
      childSelector,
      states: [effectId],
      declarations: properties,
    });

    // a state that's only added or removed on enter isn't a function of the scroll-state, so it's set at runtime
    const { stateAction = 'toggle' } = effect as { stateAction?: StateAction };
    const stateScrollState = scrollState?.support.container ? scrollState : undefined;
    if (stateScrollState && stateAction === 'toggle' && properties.length) {
      rules.push({
        ...scope,
        containers: [...containers, getScrollStateContainer(ctx, stateScrollState)],
        childSelector,
        declarations: properties,
      });
    }
  } else {
    if (isInstantEntrance) {
      rules.push({
        ...scope,
        childSelector,
        declarations: DEFAULT_INITIAL,
        selectorSuffix: ':not([data-interact-enter])',
      });
    }
    // setting off animation custom properties
    declarations.push(
      ...LIST_ANIMATION_PROPERTY_NAMES.filter((propertyName) =>
        assigned.has(customProps[propertyName]),
      ).map((propertyName) => ({
        name: customProps[propertyName],
        value: LIST_PROPERTY_FALLBACKS[propertyName],
      })),
      ...triggerReset,
    );
  }

  return { rules: rules.filter((r) => r.declarations.length), keyframes, wrote };
}

// records a namedEffect under the animation list entry it writes on its target
function collectKeyframeEntry(
  target: TargetContext,
  effect: ResolvedEffect,
  entry: string,
  slotKey: string,
) {
  const module =
    effect.namedEffect &&
    (getRegisteredEffect(effect.namedEffect.type, false) as AnimationEffectAPI<'time'> | null);
  if (!module?.getNames) {
    return;
  }
  const getNames = (suffix?: string) =>
    module.getNames({ ...effect, suffix } as Parameters<typeof module.getNames>[0]);
  // effects that ignore the suffix can't use slots
  if (getNames('-1').join() === getNames().join()) {
    return;
  }
  const members = target.keyframeEntries.get(entry) || [];
  target.keyframeEntries.set(entry, [...members, { slotKey, getNames }]);
}

// the stagger collapses under reduced motion, unless the sequence ignores it
function getVariantSequence(
  ctx: GenerateContext,
  variant: ResolvedEffect,
  sequence?: ResolvedSequence,
): ResolvedSequence | undefined {
  const isReduced = ctx.forceReducedMotion || isReducedMotionVariant(variant);
  return sequence && isReduced && sequence.reducedMotionPolicy !== 'ignore'
    ? { ...sequence, offset: 0 }
    : sequence;
}

function parseEffect(
  ctx: GenerateContext,
  effect: ResolvedEffect,
  trigger: TriggerVariant,
  visited: Set<string>,
  sequence?: ResolvedSequence,
  slotUsage?: Map<string, SlotUsage>,
): CSSRuleData[] {
  const targetHash = getElementHash(effect);
  const current =
    ctx.targetsMap.get(targetHash) ||
    createTargetContext(
      effect.key,
      getSelector(effect, {
        asCombinator: true,
        useFirstChild: ctx.useFirstChild,
        addItemFilter: true,
      }),
    );
  visited.add(targetHash);

  const useSlots = slotUsage?.get(targetHash) || NO_SLOTS;
  const customProps = getCustomProps(current, useSlots, ctx.configIndex);
  const variants = effect.variants || [effect];
  const kind = getVariantsListKind(effect);

  if (ctx.collectSlots) {
    variants.forEach((variant) =>
      collectKeyframeEntry(current, variant, customProps.animation, effect.slotKey!),
    );
    endEffect(
      current,
      { animation: kind === 'animation', transition: kind === 'transition', timeline: false },
      useSlots,
    );
    ctx.targetsMap.set(targetHash, current);
    return [];
  }

  const assigned = current.assigned;
  const results = variants.map((variant) => {
    if (variant.namedEffect) {
      variant.suffix = ctx.keyframeSlots.get(effect.slotKey!);
    }
    // the variants' media are exclusive, so each overrides only what was assigned before the effect
    current.assigned = new Set(assigned);
    return {
      ...effectToCSS(
        ctx,
        variant,
        current,
        trigger,
        customProps,
        getVariantSequence(ctx, variant, sequence),
      ),
      assigned: current.assigned,
    };
  });
  current.assigned = new Set(results.flatMap((result) => [...result.assigned]));

  results.forEach(({ keyframes }) =>
    keyframes.forEach(({ name, keyframes }) => ctx.keyframesMap.set(name, keyframes)),
  );

  const wrote = Object.fromEntries(
    LIST_KINDS.map((kind) => [kind, results.some((result) => result.wrote[kind])]),
  ) as Record<ListKind, boolean>;
  endEffect(current, wrote, useSlots);
  ctx.targetsMap.set(targetHash, current);

  return results.flatMap(({ rules }) => rules);
}

function parseSequence(
  ctx: GenerateContext,
  sequence: ResolvedSequence,
  trigger: TriggerVariant,
  visited: Set<string>,
): CSSRuleData[] {
  const cssRules: CSSRuleData[] = [];

  const localVisited = new Set<string>();
  const slotUsage = getSlotUsage(sequence);

  cssRules.push(
    ...sequence.effects.flatMap((effect) =>
      parseEffect(ctx, effect, trigger, localVisited, sequence, slotUsage),
    ),
  );

  const { conditions } = sequence;

  localVisited.forEach((targetHash) => {
    visited.add(targetHash);
    const current = ctx.targetsMap.get(targetHash)!;

    const rule = buildSequenceListsRule(current, conditions, ctx.configConditions, ctx.configIndex);
    if (rule) {
      rule.declarations.forEach(({ name }) => current.assigned.add(name));
      cssRules.push(rule);
    }

    endSequence(current);
  });

  return cssRules;
}

function parseInteraction(
  ctx: GenerateContext,
  interaction: Interaction,
  interactionIdx: number,
): CSSRuleData[] {
  const { key, conditions, effects = [], sequences = [] } = interaction;

  const cssRules = ctx.plugins
    ? collectFieldPluginStyles(
        'interaction',
        interaction,
        key,
        getFullPredicateByType(conditions, ctx.configConditions, 'media'),
        ctx.plugins,
      )
    : [];

  const { trigger } = interaction;
  const motionTrigger = {
    trigger: camelToKebabCase(trigger),
    id: getFallbackId('trigger', [interactionIdx], ctx.configIndex),
    componentId: '',
  } as TriggerVariant;
  const visited = new Set<string>();

  if (trigger === 'viewProgress') {
    cssRules.push(triggerToCSS(ctx, interaction, motionTrigger.id, visited));
  }
  ctx.scrollState = trigger === 'scrollState' ? getScrollStateCSS(ctx, interaction) : undefined;

  const resolvedEffects = effects
    .map((effect, effIndex) => {
      const resolved = resolveEffectForCSS(
        effect,
        interaction,
        ctx.config,
        getFallbackId('eff', [interactionIdx, effIndex], ctx.configIndex),
        { force: ctx.forceReducedMotion, defaultPolicy: ctx.reducedMotionPolicy },
      );
      return resolved && Object.assign(resolved, { slotKey: getSlotKey(interactionIdx, effIndex) });
    })
    .filter((effect) => effect !== null);

  cssRules.push(
    ...resolvedEffects.flatMap((effect) => parseEffect(ctx, effect, motionTrigger, visited)),
  );

  const resolvedSequences = sequences
    .map((sequence, seqIndex) =>
      resolveSequenceForCSS(
        sequence,
        interaction,
        ctx.config,
        getFallbackId('seq', [interactionIdx, seqIndex], ctx.configIndex),
        (effIndex) => getSlotKey(interactionIdx, effIndex, seqIndex),
        { force: ctx.forceReducedMotion, defaultPolicy: ctx.reducedMotionPolicy },
      ),
    )
    .filter((sequence) => sequence !== null);

  cssRules.push(
    ...resolvedSequences.flatMap((sequence) =>
      parseSequence(ctx, sequence, motionTrigger, visited),
    ),
  );
  ctx.scrollState = undefined;

  // a named view timeline is visible only in its source's subtree, so targets outside it, e.g. siblings,
  // need its name scoped to the page (visited holds the source and every target)
  if (trigger === 'viewProgress' && visited.size > 1) {
    ctx.scopedTimelines.push(`--${motionTrigger.id}`);
  }

  visited.forEach((targetHash) => endInteraction(ctx.targetsMap.get(targetHash)!));

  return cssRules;
}

// ----- EndPoints -----

/**
 * Normalizes `generate()`'s single optional argument, which is either the legacy `useFirstChild`
 * boolean or an options bag.
 */
function normalizeGenerateOptions(options: boolean | GenerateOptions = {}): GenerateOptions {
  return typeof options === 'boolean' ? { useFirstChild: options } : options;
}

function parseConfig(
  config: InteractConfig,
  options: GenerateOptions & { collectSlots?: boolean },
) {
  const {
    useFirstChild = true,
    plugins,
    configIndex,
    collectSlots = false,
    forceReducedMotion = Interact.forceReducedMotion,
    reducedMotionPolicy = Interact.reducedMotionPolicy,
  } = options;
  const ctx: GenerateContext = {
    config,
    configConditions: withReducedMotionConditions(config.conditions),
    targetsMap: new Map<string, TargetContext>(),
    keyframesMap: new Map<string, Keyframe[]>(),
    keyframeSlots: collectSlots
      ? new Map()
      : getKeyframeSlots(config, { configIndex, forceReducedMotion, reducedMotionPolicy }),
    scopedTimelines: [],
    collectSlots,
    useFirstChild,
    forceReducedMotion,
    reducedMotionPolicy,
    plugins,
    configIndex,
    scrollStateHosts: new Map(),
    scrollThresholds: new Map(),
    timelineTriggers: new Map(),
  };

  const cssRules = config.interactions.flatMap((interaction, interactionIdx) =>
    parseInteraction(ctx, interaction, interactionIdx),
  );

  return { ctx, cssRules };
}

// ids of what the config leaves unnamed, shared with the runtime, which finds generated animations by them
export function getFallbackId(
  type: 'trigger' | 'eff' | 'seq',
  indices: number[],
  configIndex?: number,
): string {
  return [type, ...(configIndex === undefined ? [] : [`c${configIndex}`]), ...indices].join('-');
}

export function getSlotKey(interactionIndex: number, effectIndex: number, sequenceIndex?: number) {
  return [interactionIndex, sequenceIndex, effectIndex].filter((i) => i !== undefined).join(':');
}

/**
 * Keyframes are shared between effects and parameterized by custom properties on their target, so effects that
 * write different animation list entries of a target (they play together) need their own names when theirs collide:
 * each entry takes the first slot free of the names of the target's other entries, and its effects' names are
 * suffixed by it. Effects of the same entry cascade over each other, so they share its slot.
 * Slots are chosen before any CSS is written, since a later effect of an entry can collide with an entry created
 * after its first one. Uses the same traversal as generate(), so the runtime finds an effect's animations by its
 * position.
 *
 * @returns the suffix of every effect not in the first slot, by its slot key (see getSlotKey)
 */
export function getKeyframeSlots(
  config: InteractConfig,
  options: Pick<GenerateOptions, 'configIndex' | 'forceReducedMotion' | 'reducedMotionPolicy'> = {},
): Map<string, string> {
  const { ctx } = parseConfig(config, { ...options, collectSlots: true });
  const slots = new Map<string, string>();
  const suffixOf = (slot: number) => (slot ? `-${slot}` : undefined);

  ctx.targetsMap.forEach(({ keyframeEntries }) => {
    const used = new Set<string>();
    keyframeEntries.forEach((members) => {
      const namesAt = (slot: number) => members.flatMap(({ getNames }) => getNames(suffixOf(slot)));
      let slot = 0;
      let names = namesAt(slot);
      while (names.some((name) => used.has(name))) {
        names = namesAt(++slot);
      }
      names.forEach((name) => used.add(name));
      if (slot) {
        members.forEach(({ slotKey }) => slots.set(slotKey, suffixOf(slot)!));
      }
    });
  });

  return slots;
}

export function _generate(
  config: InteractConfig,
  options?: boolean | GenerateOptions,
): {
  cssRules: CSSRuleData[];
  listsRule: string;
  keyframes: Map<string, Keyframe[]>;
  atProperty: string[];
  timelineScopeRule: string;
  scrollStateRules: string[];
  animationTriggerListsRule: string;
} {
  const { ctx, cssRules } = parseConfig(config, normalizeGenerateOptions(options));

  const targets = [...ctx.targetsMap.values()];
  const withParts = (target: TargetContext) => [
    target,
    ...[...target.partSelectors].map((childSelector) => ({ key: target.key, childSelector })),
  ];

  const animationLength = Math.max(0, ...targets.map(({ animation }) => animation.listIndex));
  const transitionLength = Math.max(0, ...targets.map(({ transition }) => transition.listIndex));
  const timelineLength = Math.max(0, ...targets.map(({ timeline }) => timeline.listIndex));
  const listsRule = buildListsRule(
    targets.flatMap(withParts),
    animationLength,
    transitionLength,
    timelineLength,
    ctx.configIndex,
  );
  const animationTriggerListsRule = buildAnimationTriggerListsRule(
    targets.filter(({ hasAnimationTrigger }) => hasAnimationTrigger).flatMap(withParts),
    animationLength,
    ctx.configIndex,
  );
  const scrollStateSetup = buildScrollStateSetupRules({
    hosts: [...ctx.scrollStateHosts.values()],
    thresholds: [...ctx.scrollThresholds.values()],
    triggers: [...ctx.timelineTriggers.values()],
    configIndex: ctx.configIndex,
  });

  const animationSlotLength = Math.max(0, ...targets.map(({ animation }) => animation.slotCursor));
  const transitionSlotLength = Math.max(
    0,
    ...targets.map(({ transition }) => transition.slotCursor),
  );
  const atProperty = [
    ...buildAtPropertyRules(
      animationLength,
      transitionLength,
      animationSlotLength,
      transitionSlotLength,
      timelineLength,
      ctx.configIndex,
      ctx.timelineTriggers.size > 0,
    ),
    ...scrollStateSetup.atProperty,
  ];

  // trigger names are unique in a config (and across configs given their configIndex),
  // and a target inside its source still resolves the source's timeline first
  const timelineScopeRule = buildTimelineScopeRule(ctx.scopedTimelines, ctx.configIndex);

  return {
    keyframes: ctx.keyframesMap,
    atProperty,
    cssRules,
    listsRule,
    timelineScopeRule,
    scrollStateRules: scrollStateSetup.rules,
    animationTriggerListsRule,
  };
}
/**
 * Generates CSS for animations from an InteractConfig.
 *
 * @param config - The interact configuration containing effects and interactions
 * @param options - Either a {@link GenerateOptions} bag or — for backwards compatibility — a bare
 *   boolean used as `useFirstChild`:
 *
 *   - `useFirstChild` - Whether to use the first child selector (default: true)
 *   - `plugins` - Optional map of plugin name → SSR style generator. For every `$<name>` field in
 *       the config, the matching generator is called with the field's (opaque) value and a context;
 *       its returned CSS is appended. Used e.g. to hide pre-split text for FOUC prevention.
 *       Interact never inspects the field value — mirroring `create()`/`use()`.
 *   - `configIndex` - The config's index among the configs on the page, when there are several (see
 *       {@link GenerateOptions})
 *
 * @returns string containing all of the CSS rules needed for time-based animations
 */
export function generate(config: InteractConfig, options?: boolean | GenerateOptions): string {
  const {
    cssRules,
    keyframes,
    atProperty,
    listsRule,
    timelineScopeRule,
    scrollStateRules,
    animationTriggerListsRule,
  } = _generate(config, options);

  const css = [
    ...atProperty,
    ...[...keyframes.entries()].map(([name, keyframes]) => keyframesToCSS(name, keyframes)),
    ...scrollStateRules,
    ...cssRules.map(CSSRuleToString),
    listsRule,
    animationTriggerListsRule,
    timelineScopeRule,
  ].filter((rule) => rule);

  return css.join('\n');
}
