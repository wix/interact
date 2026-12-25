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
  StateEffect,
  TimeAnimationTriggerType,
  Effect,
  TimeEffect,
} from '../types';
import { PLUGIN_FIELD_PREFIX } from '../types';
import {
  camelToKebabCase,
  getStateStyleProperties,
  transitionEffectToTransitionsList,
  getFullPredicateByType,
  getContainerQueries,
  withContainerQuery,
  getSelectorCondition,
  isTemplatedKey,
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
  buildTriggerPlayStateRule,
  getScrollerContainerName,
  getScrollerId,
  getScrollThresholdName,
  getScrollStateCSSSupport,
  getScrollStateOffsetCss,
  getScrollStateRangeCss,
  usesScrollStateThreshold,
  withContainers,
  LIST_KINDS,
  listKind,
  ROOT_SCROLLER_ID,
  SCROLL_TIMELINE_SUPPORTS,
  TRIGGER_PLAY_STATE,
} from './cssUtils';
import type { ListKind, ListSlots } from './cssUtils';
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
const NO_SLOTS: SlotUsage = {
  animation: false,
  transition: false,
  timeline: false,
  trigger: false,
};
type KeyframeSlotMember = { slotKey: string; getNames: (suffix?: string) => string[] };
type TargetContext = {
  // none for a scroller, which its childSelector selects from the document
  key?: string;
  childSelector?: string;
  partSelectors: Set<string>;
  assigned: Set<string>;
  animation: ListCounters;
  transition: ListCounters;
  timeline: ListCounters;
  trigger: ListCounters;
  // namedEffects by the animation list entry they write (see getKeyframeSlots)
  keyframeEntries: Map<string, KeyframeSlotMember[]>;
};
type TargetsMap = Map<string, TargetContext>;

// a scroller of scrollState interactions, whose targets query its container by name
type ScrollStateHost = {
  id: string;
  // selects it from the document, to hold its thresholds, triggers and container, which a container the page
  // only names can't
  selector?: string;
  containerName: string;
  // whether generate() sets the container's name and type, or the page does
  ownsContainer: boolean;
  setsContainerName: boolean;
  setsContainerType: boolean;
};

// a scrollState interaction whose trigger generate() wires
type ScrollStateCSS = {
  host: ScrollStateHost;
  // holds the interaction's timeline triggers when CSS can't select its scroller
  source: { key: string; childSelector?: string; hash: string };
  offsetCss: string;
  axisCss: 'block' | 'inline';
  rangeCss: string;
  scrolled?: string;
  // what of its effects generate() wires (see getScrollStateCSSSupport), and whether a state queries a threshold
  support: { trigger: boolean; container: boolean };
  usesThreshold: boolean;
  // what its effects use of its scroller, which is written on the scroller when it isn't yet
  newThresholdName?: string;
  newTriggerName?: string;
  queriesContainer: boolean;
};

// Effects of a scrollState interaction on the same target whose states can leak into each other: each sets the
// gate's custom property to its value, and only the state of the last one that applies matches it.
type StateGate = { name: string; value: number; onWrapper: boolean };

type GenerateContext = {
  config: InteractConfig;
  configConditions: Record<string, Condition>;
  targetsMap: TargetsMap;
  keyframesMap: Map<string, Keyframe[]>;
  keyframeSlots: Map<string, string>;
  stateGates: Map<string, StateGate>;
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
  // shared by the config's scrollState interactions, by their scroller, axis and offset (and source for triggers)
  scrollStateHosts: Map<string, ScrollStateHost>;
  scrollThresholds: Map<string, string>;
  timelineTriggers: Map<string, string>;
};

function createTargetContext(key: string | undefined, childSelector?: string): TargetContext {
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
    trigger: createListCounters(),
    keyframeEntries: new Map<string, KeyframeSlotMember[]>(),
  };
}

function getCustomProps(
  ctx: GenerateContext,
  target: TargetContext,
  useSlots: SlotUsage,
): Record<ListPropertyName, string> {
  const { configIndex } = ctx;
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
    const count = counts.get(targetHash) || {
      animation: 0,
      transition: 0,
      timeline: 0,
      trigger: 0,
    };
    count[kind] += 1;
    counts.set(targetHash, count);
  });

  return new Map(
    [...counts].map(([targetHash, { animation, transition }]) => [
      targetHash,
      { animation: animation > 1, transition: transition > 1, timeline: false, trigger: false },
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

const LIST_PROPERTY_NAMES_MOTION: Record<
  Exclude<AnimationPropertyName, 'animation-trigger'>,
  string
> = {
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

// CSS can't select an element's own or nearest scroll container, so their interactions are wired at runtime.
// A scroller described several times takes its first description.
function getScrollStateHost(
  ctx: GenerateContext,
  scroller: NonNullable<ScrollStateParams['scroller']>,
): ScrollStateHost | undefined {
  if (scroller === 'self' || scroller === 'nearest') {
    return undefined;
  }

  const { scrollerSelector, containerName } =
    scroller === 'root' ? { scrollerSelector: ':root', containerName: undefined } : scroller;
  if (!scrollerSelector && !containerName) {
    return undefined;
  }

  const id =
    scroller === 'root'
      ? ROOT_SCROLLER_ID
      : scrollerSelector
        ? getScrollerId(scrollerSelector)
        : `name ${containerName}`;
  const existing = ctx.scrollStateHosts.get(id);
  if (existing) {
    return existing;
  }

  const host = {
    id,
    selector: scrollerSelector,
    containerName: containerName || getScrollerContainerName(id),
    ownsContainer: !containerName,
    setsContainerName: false,
    setsContainerType: false,
  };
  ctx.scrollStateHosts.set(id, host);
  return host;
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
      hash: getElementHash(interaction),
    },
    offsetCss,
    axisCss,
    rangeCss: getScrollStateRangeCss(offsetCss),
    scrolled: direction && `${axisCss}-${direction}`,
    support: getScrollStateCSSSupport(params),
    usesThreshold: usesScrollStateThreshold(params),
    queriesContainer: false,
  };
}

/**
 * Whether generate() wires an effect of a scrollState interaction (not of its sequences) to the scroll-state in CSS,
 * the way effectToCSS decides it, ignoring state gates and the effect's conditions: a time effect by a timeline
 * trigger on its CSS animations, and a toggled state effect with styles by a container query.
 */
export function isScrollStateEffectInCSS(effect: Effect, params: ScrollStateParams): boolean {
  // resolveEffectForCSS omits template targets even when the runtime has resolved a concrete item.
  if (effect.key && isTemplatedKey(effect.key)) {
    return false;
  }

  const support = getScrollStateCSSSupport(params);
  // an entrance's `initial` is only for viewEnter (see shouldUseInitial), so it isn't checked
  const { namedEffect, keyframeEffect } = effect as ResolvedEffect;

  if (namedEffect || keyframeEffect) {
    return (
      support.trigger &&
      getCSSAnimation(null, effectToAnimationOptions(effect as TimeEffect)).some(({ name }) => name)
    );
  }

  if (!isTransitionEffect(effect)) {
    return false;
  }

  const { stateAction = 'toggle' } = effect as StateEffect;
  return (
    support.container &&
    stateAction === 'toggle' &&
    getStateStyleProperties(effect as StateEffect).length > 0
  );
}

// A later effect must replace the entire state, not just the properties it happens to set.
// Variants of one effect are mutually exclusive, so compare them only with preceding effects.
function canLeakState(effects: ResolvedEffect[]): boolean {
  const earlier = new Set<string>();
  for (const effect of effects) {
    const variants = (effect.variants || [effect]).map((variant) => {
      const state = variant as StateEffect;
      return state.stateAction && state.stateAction !== 'toggle'
        ? []
        : getStateStyleProperties(state).map(({ name }) => name);
    });
    for (const names of variants) {
      const covered = new Set(names);
      for (const name of earlier) {
        if (!covered.has(name)) return true;
      }
    }
    variants.forEach((names) => names.forEach((name) => earlier.add(name)));
  }
  return false;
}

function collectStateGates(ctx: GenerateContext, effects: ResolvedEffect[]) {
  const targets = new Map<string, ResolvedEffect[]>();
  for (const effect of effects) {
    const hash = getElementHash(effect);
    const group = targets.get(hash) || [];
    group.push(effect);
    targets.set(hash, group);
  }
  for (const group of targets.values()) {
    if (group.length < 2 || !canLeakState(group)) continue;

    // Only media conditions mean the same thing on the wrapper as on its child.
    const onWrapper =
      !!ctx.scrollState?.support.container &&
      ctx.useFirstChild &&
      !group[0].selector &&
      !group[0].listContainer &&
      group.every(({ conditions }) =>
        conditions.every((id) => ctx.configConditions[id].type === 'media'),
      );
    const name = getCustomPropName('interact-state', ctx.stateGates.size, false, ctx.configIndex);
    group.forEach((effect, index) => {
      ctx.stateGates.set(effect.slotKey!, { name, value: index + 1, onWrapper });
    });
  }
}

function getScrollThresholdKeyframesName(name: string): string {
  return name.slice(2);
}

function getScrollThreshold(ctx: GenerateContext, scrollState: ScrollStateCSS): string {
  const { host, axisCss, offsetCss } = scrollState;
  const thresholdKey = `${host.id} ${axisCss} ${offsetCss}`;
  const existing = ctx.scrollThresholds.get(thresholdKey);
  if (existing) {
    return existing;
  }

  const name = getScrollThresholdName(ctx.scrollThresholds.size, ctx.configIndex);
  ctx.scrollThresholds.set(thresholdKey, name);
  ctx.keyframesMap.set(getScrollThresholdKeyframesName(name), [{ [name]: 1 }, { [name]: 1 }]);
  scrollState.newThresholdName = name;
  return name;
}

function getTimelineTriggerName(ctx: GenerateContext, scrollState: ScrollStateCSS): string {
  const { host, source, axisCss, rangeCss } = scrollState;
  const sourceKey = host.selector ? '' : ` ${source.hash}`;
  const triggerKey = `${host.id}${sourceKey} ${axisCss} ${rangeCss}`;
  const existing = ctx.timelineTriggers.get(triggerKey);
  if (existing) {
    return existing;
  }

  const name = getCustomPropName(
    'interact-trigger',
    ctx.timelineTriggers.size,
    false,
    ctx.configIndex,
  );
  ctx.timelineTriggers.set(triggerKey, name);
  scrollState.newTriggerName = name;
  return name;
}

// the query of the scroller's container, for the scroll-state a toggled state effect is applied in
function getScrollStateQuery(ctx: GenerateContext, scrollState: ScrollStateCSS): string {
  const { axisCss, usesThreshold, scrolled } = scrollState;
  scrollState.queriesContainer = true;

  const scrolledQuery = scrolled && `scroll-state(scrolled: ${scrolled})`;
  if (!usesThreshold) {
    const scrollableQuery = `scroll-state(scrollable: ${axisCss}-start)`;
    return scrolledQuery ? `${scrollableQuery} and ${scrolledQuery}` : scrollableQuery;
  }

  const thresholdQuery = `style(${getScrollThreshold(ctx, scrollState)}: 1)`;
  return scrolledQuery ? `${thresholdQuery} and ${scrolledQuery}` : thresholdQuery;
}

/**
 * What the interaction's effects use of its scroller: the scroller's container, and its threshold and trigger as
 * entries of its animation and timeline-trigger lists. A container the page only names can't be selected, so its
 * triggers are entries of the interaction's source, by its nearest scroller.
 * Thresholds and triggers are shared by interactions, so they aren't conditioned by any of them.
 */
function scrollStateTriggerToCSS(
  ctx: GenerateContext,
  scrollState: ScrollStateCSS,
  visited: Set<string>,
): CSSRuleData[] {
  const { host, source, axisCss, rangeCss, scrolled, newThresholdName, newTriggerName } =
    scrollState;
  const holderHash = host.selector ? `\0${host.selector}` : source.hash;
  const holder =
    ctx.targetsMap.get(holderHash) ||
    (host.selector
      ? createTargetContext(undefined, host.selector)
      : createTargetContext(source.key, source.childSelector));
  const scope = { key: holder.key, childSelector: holder.childSelector };
  const customProps = getCustomProps(ctx, holder, NO_SLOTS);
  const scroller = host.id === ROOT_SCROLLER_ID ? 'root' : host.selector ? 'self' : 'nearest';
  const timeline = `scroll(${scroller} ${axisCss})`;
  const rules: CSSRuleData[] = [];

  // only state effects query the container, which time effects' triggers don't need
  if (host.ownsContainer && scrollState.queriesContainer) {
    // separate longhands, so a config's container-name doesn't reset another's container-type
    const declarations = [];
    if (!host.setsContainerName) {
      declarations.push({ name: 'container-name', value: host.containerName });
      host.setsContainerName = true;
    }
    if (scrolled && !host.setsContainerType) {
      declarations.push({ name: 'container-type', value: 'scroll-state' });
      host.setsContainerType = true;
    }
    if (declarations.length) {
      rules.push({ ...scope, declarations });
    }
  }

  if (newThresholdName) {
    rules.push({
      ...scope,
      supports: SCROLL_TIMELINE_SUPPORTS,
      declarations: [
        {
          name: customProps.animation,
          value: `${getScrollThresholdKeyframesName(newThresholdName)} auto linear`,
        },
        { name: customProps['animation-timeline'], value: timeline },
        { name: customProps['animation-range'], value: rangeCss },
      ],
    });
  }

  if (newTriggerName) {
    rules.push({
      ...scope,
      declarations: [
        {
          name: customProps['timeline-trigger'],
          value: `${newTriggerName} ${timeline} ${rangeCss}`,
        },
      ],
    });
  }

  if (newThresholdName || newTriggerName) {
    endEffect(
      holder,
      {
        animation: !!newThresholdName,
        transition: false,
        timeline: false,
        trigger: !!newTriggerName,
      },
      NO_SLOTS,
    );
    ctx.targetsMap.set(holderHash, holder);
    visited.add(holderHash);
  }

  return rules;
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
  const name = getCustomProps(ctx, source, NO_SLOTS)['view-timeline'];
  endEffect(
    source,
    { animation: false, transition: false, timeline: true, trigger: false },
    NO_SLOTS,
  );
  ctx.targetsMap.set(sourceHash, source);
  visited.add(sourceHash);

  return {
    key,
    media,
    selectorCondition,
    ...withContainers(getContainerQueries(conditions, ctx.configConditions)),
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
  gate?: StateGate,
): {
  rules: CSSRuleData[];
  keyframes: MotionKeyframeEffect[];
  wrote: Record<ListKind, boolean>;
} {
  const { assigned, childSelector, partSelectors } = target;
  const wrote: Record<ListKind, boolean> = {
    animation: false,
    transition: false,
    timeline: false,
    trigger: false,
  };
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
  const containers = getContainerQueries(conditions, ctx.configConditions);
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

  // The first child's state rules query the winning effect's mark on the wrapper, which is why a gate is only on the
  // wrapper when its effects have only media conditions: other conditions can mean something else on the wrapper.
  // Every effect of the gate marks it, state or not, so a later winner turns off an earlier state.
  if (gate?.onWrapper) {
    rules.push({ key, media, declarations: [{ name: gate.name, value: gate.value }] });
  }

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

    const animationTrigger =
      triggerScrollState && cssAnimations.length
        ? `${getTimelineTriggerName(ctx, triggerScrollState)} ${TRIGGER_TYPE_TO_ACTIONS[effect.triggerType]}`
        : undefined;
    const listValue = (animation: (typeof cssAnimations)[number], name: AnimationPropertyName) => {
      if (name === 'animation-trigger') {
        return animationTrigger || LIST_PROPERTY_FALLBACKS[name];
      }
      const value =
        ((animation as Record<string, unknown>)[LIST_PROPERTY_NAMES_MOTION[name]] as string) ||
        LIST_PROPERTY_FALLBACKS[name];
      // a triggered animation plays where triggers are supported (see buildTriggerPlayStateRule)
      return name === 'animation' && animationTrigger
        ? value.replace(/\s+paused$/, ` var(${TRIGGER_PLAY_STATE}, paused)`)
        : value;
    };

    // declare custom parameters
    // TODO - register those to define with @property to prevent unintended override
    declarations.push(
      ...cssAnimations.flatMap(({ custom }) =>
        Object.entries(custom || {})
          .filter(([_, value]) => value !== undefined)
          .map(([key, value]) => ({ name: key, value: value as string | number })),
      ),
    );

    // TODO - part animations introduce a problem with cascade where to override it you must override all parts.
    // Currently this is in play only for background scroll effects, which are not mixed with other effects in cascade,
    // but this should be fixed. style queries may help in handling this and cascade in general by setting --active-effect-id and querying it by order.
    Object.entries(animationsByPart).forEach(([part, animations]) => {
      const animationDeclarations = LIST_ANIMATION_PROPERTY_NAMES.map((propertyName) => ({
        _listPropertyName: propertyName,
        name: customProps[propertyName],
        value: animations.map((animation) => listValue(animation, propertyName)).join(', '),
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
    const { stateAction = 'toggle' } = effect as StateEffect;
    const stateScrollState = scrollState?.support.container ? scrollState : undefined;
    if (
      stateScrollState &&
      stateAction === 'toggle' &&
      properties.length &&
      (!gate || gate.onWrapper)
    ) {
      let queries = withContainerQuery(
        containers,
        stateScrollState.host.containerName,
        getScrollStateQuery(ctx, stateScrollState),
      );
      // an unnamed style query alone selects the wrapper, but ANDed with a size query it selects the nearest size
      // container, which is why the gate is only on the wrapper without container conditions
      if (gate) queries = withContainerQuery(queries, '', `style(${gate.name}: ${gate.value})`);
      rules.push({
        ...scope,
        containers: queries,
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
  const customProps = getCustomProps(ctx, current, useSlots);
  const variants = effect.variants || [effect];
  const kind = getVariantsListKind(effect);

  if (ctx.collectSlots) {
    variants.forEach((variant) =>
      collectKeyframeEntry(current, variant, customProps.animation, effect.slotKey!),
    );
    endEffect(
      current,
      {
        animation: kind === 'animation',
        transition: kind === 'transition',
        timeline: false,
        trigger: false,
      },
      useSlots,
    );
    ctx.targetsMap.set(targetHash, current);
    return [];
  }

  const assigned = current.assigned;
  const gate = ctx.stateGates.get(effect.slotKey!);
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
        gate,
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

  const rules = results.flatMap(({ rules }) => rules);
  if (gate?.value === 1 && gate.onWrapper) {
    // one probe per target, independent of the scroll position, set only where the child can query its wrapper,
    // so CSS drives the state
    rules.push({
      key: effect.key,
      childSelector: current.childSelector,
      supports: SCROLL_TIMELINE_SUPPORTS,
      containers: { '': `style(${gate.name})` },
      declarations: [{ name: `${gate.name}-css`, value: 1 }],
    });
  }
  return rules;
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
  const scrollState = trigger === 'scrollState' ? getScrollStateCSS(ctx, interaction) : undefined;
  ctx.scrollState = scrollState;
  const effectRules: CSSRuleData[] = [];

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
  if (ctx.collectSlots && trigger === 'scrollState') {
    collectStateGates(ctx, resolvedEffects);
  }

  effectRules.push(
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

  effectRules.push(
    ...resolvedSequences.flatMap((sequence) =>
      parseSequence(ctx, sequence, motionTrigger, visited),
    ),
  );
  ctx.scrollState = undefined;

  // the effects tell which of the scroller's thresholds, triggers and container they use
  if (scrollState) {
    cssRules.push(...scrollStateTriggerToCSS(ctx, scrollState, visited));
  }
  cssRules.push(...effectRules);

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

type RuntimeSlots = {
  keyframes: Map<string, string>;
  stateGates: Map<string, StateGate>;
};

// without slots, only collects them (see getRuntimeSlots)
function parseConfig(config: InteractConfig, options: GenerateOptions, slots?: RuntimeSlots) {
  const {
    useFirstChild = true,
    plugins,
    configIndex,
    forceReducedMotion = Interact.forceReducedMotion,
    reducedMotionPolicy = Interact.reducedMotionPolicy,
  } = options;
  const ctx: GenerateContext = {
    config,
    configConditions: withReducedMotionConditions(config.conditions),
    targetsMap: new Map<string, TargetContext>(),
    keyframesMap: new Map<string, Keyframe[]>(),
    keyframeSlots: slots?.keyframes ?? new Map(),
    stateGates: slots?.stateGates ?? new Map(),
    scopedTimelines: [],
    collectSlots: !slots,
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
 * Also collects the state gates in the same traversal, so the runtime knows which effects' states the generated CSS
 * already renders, and which probe tells it whether CSS drives them.
 */
export function getRuntimeSlots(
  config: InteractConfig,
  options: Pick<
    GenerateOptions,
    'useFirstChild' | 'configIndex' | 'forceReducedMotion' | 'reducedMotionPolicy'
  > = {},
): RuntimeSlots {
  const { useFirstChild, configIndex, forceReducedMotion, reducedMotionPolicy } = options;
  const { ctx } = parseConfig(config, {
    useFirstChild,
    configIndex,
    forceReducedMotion,
    reducedMotionPolicy,
  });
  return { keyframes: getKeyframeSlotsFromContext(ctx), stateGates: ctx.stateGates };
}

export function getKeyframeSlots(config: InteractConfig, options?: GenerateOptions) {
  return getRuntimeSlots(config, options).keyframes;
}

function getKeyframeSlotsFromContext(ctx: GenerateContext): Map<string, string> {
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
  triggerPlayStateRule: string;
} {
  const generateOptions = normalizeGenerateOptions(options);
  const { ctx, cssRules } = parseConfig(
    config,
    generateOptions,
    getRuntimeSlots(config, generateOptions),
  );

  const targets = [...ctx.targetsMap.values()];
  const getLengthsByListKind = (counter: 'listIndex' | 'slotCursor') =>
    Object.fromEntries(
      LIST_KINDS.map((kind) => [
        kind,
        Math.max(0, ...targets.map((target) => target[kind][counter])),
      ]),
    ) as Record<ListKind, number>;
  const lengths = getLengthsByListKind('listIndex');

  const listsRule = buildListsRule(
    targets.flatMap((target) => [
      target,
      ...[...target.partSelectors].map((childSelector) => ({ key: target.key, childSelector })),
    ]),
    lengths,
    ctx.configIndex,
  );

  const atProperty = buildAtPropertyRules(
    lengths,
    getLengthsByListKind('slotCursor'),
    ctx.configIndex,
    ctx.scrollThresholds.size,
  );

  // trigger names are unique in a config (and across configs given their configIndex),
  // and a target inside its source still resolves the source's timeline first
  const timelineScopeRule = buildTimelineScopeRule(ctx.scopedTimelines, ctx.configIndex);
  const triggerPlayStateRule = ctx.timelineTriggers.size ? buildTriggerPlayStateRule() : '';

  return {
    keyframes: ctx.keyframesMap,
    atProperty,
    cssRules,
    listsRule,
    timelineScopeRule,
    triggerPlayStateRule,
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
  const { cssRules, keyframes, atProperty, listsRule, timelineScopeRule, triggerPlayStateRule } =
    _generate(config, options);

  const css = [
    ...atProperty,
    ...[...keyframes.entries()].map(([name, keyframes]) => keyframesToCSS(name, keyframes)),
    ...cssRules.map(CSSRuleToString),
    listsRule,
    timelineScopeRule,
    triggerPlayStateRule,
  ].filter((rule) => rule);

  return css.join('\n');
}
