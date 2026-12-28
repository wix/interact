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
} from '../utils';
import { Interact, getListItemStateSelector, getSelector } from './Interact';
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
  getCssUnits,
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
  isZeroOffset: boolean;
  axisCss: 'block' | 'inline';
  rangeCss: string;
  scrolled?: string;
  // what its effects use of its scroller, which is written on the scroller when it isn't yet
  newThresholdName?: string;
  newTriggerName?: string;
  queriesContainer: boolean;
};

// Effects of an interaction on the same target override each other: each sets the gate's custom property on the root
// to its value by its media conditions, and only the rules of the last one that applies match it.
type StateGate = { name: string; value: number };

type GenerateContext = {
  config: InteractConfig;
  configConditions: Record<string, Condition>;
  targetsMap: TargetsMap;
  keyframesMap: Map<string, Keyframe[]>;
  keyframeSlots: Map<string, string>;
  stateGates: Map<string, StateGate>;
  stateGateCount: number;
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
    slotsInSequence: 0,
    touched: false,
  });

  return {
    key,
    childSelector,
    partSelectors: new Set<string>(),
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

function endListEntry(target: TargetContext): void {
  LIST_KINDS.forEach((kind) => {
    const counters = target[kind];
    counters.listIndex += counters.touched ? 1 : 0;
    counters.slotCursor += counters.slotsInSequence;
    counters.slotsInSequence = 0;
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

  const isZeroOffset = (typeof offset === 'number' ? offset : offset.value) === 0;

  const offsetCss =
    typeof offset === 'number' ? `${offset}px` : `${offset.value}${getCssUnits(offset.unit)}`;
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
    isZeroOffset,
    axisCss,
    // active past the offset, with an unreachable after phase since a scroll timeline's progress is clamped
    rangeCss: `calc(${offsetCss} + 0.1px) max(calc(${offsetCss} + 1px), calc(100% + 1px))`,
    scrolled: direction && `${axisCss}-${direction}`,
    queriesContainer: false,
  };
}

function collectStateGates(ctx: GenerateContext, effects: ResolvedEffect[]) {
  const targets = new Map<string, ResolvedEffect[]>();
  for (const effect of effects) {
    const hash = getElementHash(effect);
    targets.set(hash, [...(targets.get(hash) || []), effect]);
  }
  for (const group of targets.values()) {
    if (group.length < 2) continue;

    const name = getCustomPropName('interact-state', ctx.stateGateCount++, false, ctx.configIndex);
    group.forEach((effect, index) => {
      ctx.stateGates.set(effect.slotKey!, { name, value: index + 1 });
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
  const { host, axisCss, isZeroOffset, scrolled } = scrollState;
  scrollState.queriesContainer = true;

  const scrolledQuery = scrolled && `scroll-state(scrolled: ${scrolled})`;
  // a scroller past its start is scrollable towards it, which a named container without a threshold relies on
  if (isZeroOffset && (scrolledQuery || !host.selector)) {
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
): {
  rules: CSSRuleData[];
  keyframes: MotionKeyframeEffect[];
  wrote: Record<ListKind, boolean>;
} {
  const { childSelector, partSelectors } = target;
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
  // switching an animation between triggers by the scroll direction re-applies their actions, which in current
  // browsers rewinds an animation that's already finished in its direction, so a direction is left to the runtime
  const triggerScrollState = scrollState?.scrolled ? undefined : scrollState;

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

    Object.entries(animationsByPart).forEach(([part, animations]) => {
      const animationDeclarations = LIST_ANIMATION_PROPERTY_NAMES.map((propertyName) => ({
        _listPropertyName: propertyName,
        name: customProps[propertyName],
        value: animations.map((animation) => listValue(animation, propertyName)).join(', '),
      })).filter(
        ({ _listPropertyName, value }) => value !== LIST_PROPERTY_FALLBACKS[_listPropertyName],
      );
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
    if (transitions.length) {
      declarations.push({ name: customProps.transition, value: transitions.join(', ') });
      wrote.transition = true;
    }

    // adding state rule
    rules.push(
      effect.listContainer
        ? {
            ...scope,
            childSelector: getListItemStateSelector(effect, effectId),
            declarations: properties,
          }
        : {
            ...scope,
            childSelector,
            states: [effectId],
            declarations: properties,
          },
    );

    // a state that's only added or removed on enter isn't a function of the scroll-state, so it's set at runtime,
    // and a container the page only names can't hold the threshold animation of an offset
    const { stateAction = 'toggle' } = effect as StateEffect;
    const stateScrollState =
      scrollState && (scrollState.host.selector || scrollState.isZeroOffset)
        ? scrollState
        : undefined;
    if (stateScrollState && stateAction === 'toggle' && properties.length) {
      rules.push({
        ...scope,
        containers: withContainerQuery(
          containers,
          stateScrollState.host.containerName,
          getScrollStateQuery(ctx, stateScrollState),
        ),
        childSelector,
        declarations: properties,
      });
    }
  } else if (isInstantEntrance) {
    rules.push({
      ...scope,
      childSelector,
      declarations: DEFAULT_INITIAL,
      selectorSuffix: ':not([data-interact-enter])',
    });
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

  const results = variants.map((variant) => {
    if (variant.namedEffect) {
      variant.suffix = ctx.keyframeSlots.get(effect.slotKey!);
    }
    return effectToCSS(
      ctx,
      variant,
      current,
      trigger,
      customProps,
      getVariantSequence(ctx, variant, sequence),
    );
  });

  results.forEach(({ keyframes }) =>
    keyframes.forEach(({ name, keyframes }) => ctx.keyframesMap.set(name, keyframes)),
  );

  const wrote = Object.fromEntries(
    LIST_KINDS.map((kind) => [kind, results.some((result) => result.wrote[kind])]),
  ) as Record<ListKind, boolean>;
  endEffect(current, wrote, useSlots);
  ctx.targetsMap.set(targetHash, current);

  const rules = results.flatMap(({ rules }) => rules);
  const gate = ctx.stateGates.get(effect.slotKey!);
  return gate ? gateRules(ctx, effect, current, rules, gate) : rules;
}

function gateRules(
  ctx: GenerateContext,
  effect: ResolvedEffect,
  target: TargetContext,
  rules: CSSRuleData[],
  { name, value }: StateGate,
): CSSRuleData[] {
  const media = new Set(
    (effect.variants || [effect]).map(({ conditions }) =>
      getFullPredicateByType(conditions, ctx.configConditions, 'media'),
    ),
  );
  const query = `style(${name}: ${value})`;

  return [
    ...[...media].map((media) => ({
      childSelector: ':root',
      media,
      declarations: [{ name, value }],
    })),
    ...rules.map((rule) => ({
      ...rule,
      containers: withContainerQuery(rule.containers || {}, '', query),
    })),
    ...(value === 1 && ctx.scrollState
      ? [
          {
            key: effect.key,
            childSelector: target.childSelector,
            supports: SCROLL_TIMELINE_SUPPORTS,
            containers: { '': `style(${name})` },
            declarations: [{ name: `${name}-css`, value: 1 }],
          },
        ]
      : []),
  ];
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
      cssRules.push(rule);
    }

    endListEntry(current);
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
  collectStateGates(ctx, resolvedEffects);

  effectRules.push(
    ...resolvedEffects.flatMap((effect) => parseEffect(ctx, effect, motionTrigger, visited)),
  );
  visited.forEach((targetHash) => endListEntry(ctx.targetsMap.get(targetHash)!));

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

  visited.forEach((targetHash) => endListEntry(ctx.targetsMap.get(targetHash)!));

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
    stateGates: new Map(),
    stateGateCount: 0,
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
