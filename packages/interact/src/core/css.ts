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
} from '../types';
import { PLUGIN_FIELD_PREFIX } from '../types';
import {
  camelToKebabCase,
  getStateStyleProperties,
  transitionEffectToTransitionsList,
  getFullPredicateByType,
  getSelectorCondition,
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
  buildScrollStateAtPropertyRules,
  LIST_KINDS,
  listKind,
} from './cssUtils';
import type { ListKind, ListSlots } from './cssUtils';
import {
  SCROLL_TIMELINE_SUPPORTS,
  ROOT_SCROLL_CONTAINER,
  SCROLLER_SCROLL_CONTAINER,
  getAxisCss,
  getOffsetCss,
  getScrollStateName,
  getScrollStateRange,
  getScrolledQuery,
} from './scrollState';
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
  // replaces the `[data-interact-key]` selector of `key`, for `:root`
  selector?: string;
  childSelector?: string;
  partSelectors: Set<string>;
  assigned: Set<string>;
  animation: ListCounters;
  transition: ListCounters;
  timeline: ListCounters;
  // namedEffects by the animation list entry they write (see getKeyframeSlots)
  keyframeEntries: Map<string, KeyframeSlotMember[]>;
};
type TargetsMap = Map<string, TargetContext>;

type GenerateContext = {
  config: InteractConfig;
  configConditions: Record<string, Condition>;
  targetsMap: TargetsMap;
  keyframesMap: Map<string, Keyframe[]>;
  keyframeSlots: Map<string, string>;
  // view timelines whose targets may be outside their source's subtree
  scopedTimelines: string[];
  // the scrollState thresholds' properties, and the hosts already setting each (`<host hash>|<name>`)
  scrollStateNames: Set<string>;
  scrollStateHosts: Set<string>;
  // the container condition of the scrollState interaction being parsed, under which its states apply
  scrollStateQuery?: string;
  // only collecting the effects' list entries for getKeyframeSlots, without generating CSS
  collectSlots: boolean;
  useFirstChild: boolean;
  forceReducedMotion: boolean;
  reducedMotionPolicy: ReducedMotionPolicy;
  plugins?: InteractPluginStyles;
  configIndex?: number;
};

function createTargetContext(
  key: string,
  childSelector?: string,
  selector?: string,
): TargetContext {
  const createListCounters = (): ListCounters => ({
    listIndex: 0,
    slotCursor: 0,
    slotsInInteraction: 0,
    slotsInSequence: 0,
    touched: false,
  });

  return {
    key,
    selector,
    childSelector,
    partSelectors: new Set<string>(),
    assigned: new Set<string>(),
    animation: createListCounters(),
    transition: createListCounters(),
    timeline: createListCounters(),
    keyframeEntries: new Map<string, KeyframeSlotMember[]>(),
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
    childSelector,
    declarations: [
      {
        name,
        value: `--${triggerId}`,
      },
    ],
  };
}

function hasToggledState(effect: ResolvedEffect): boolean {
  return (effect.variants || [effect]).some(
    (variant) =>
      getEffectListKind(variant) === 'transition' &&
      ((variant as { stateAction?: string }).stateAction ?? 'toggle') === 'toggle',
  );
}

/**
 * A scrollState threshold in CSS: a scroll-driven animation on its host (`:root` for the root scroller, the
 * source for self / nearest) sets the threshold's inherited property to 1 while past the offset, and its
 * states apply under a style query of it. Form 2 also queries the scroller's last scroll direction, on a
 * scroll-state container. Descendants of the host only, since a container query can't match its container.
 *
 * @returns the host's rules, and the container condition of the states, unless only the runtime can do it
 */
function scrollStateToCSS(
  ctx: GenerateContext,
  interaction: Interaction,
): { rules: CSSRuleData[]; query?: string } {
  const {
    offset,
    direction,
    axis = 'y',
    scroller = 'root',
  } = (interaction.params || {}) as ScrollStateParams;

  // the scroll-state container must be the scroller, which CSS can't select for nearest
  if (direction && scroller === 'nearest') {
    return { rules: [] };
  }

  const offsetCss = getOffsetCss(offset);
  const name = getScrollStateName(scroller, axis, offsetCss);
  const isRoot = scroller === 'root';
  const hostHash = isRoot ? ':root' : getElementHash(interaction);
  const host =
    ctx.targetsMap.get(hostHash) ||
    (isRoot
      ? createTargetContext('', undefined, ':root')
      : createTargetContext(
          interaction.key,
          getSelector(interaction, {
            asCombinator: true,
            useFirstChild: ctx.useFirstChild,
            addItemFilter: true,
          }),
        ));
  ctx.targetsMap.set(hostHash, host);

  const rules: CSSRuleData[] = [];
  const hostRule = (declarations: CSSRuleData['declarations']): CSSRuleData => ({
    key: host.key,
    selector: host.selector,
    childSelector: host.childSelector,
    declarations,
  });

  if (!ctx.scrollStateHosts.has(`${hostHash}|${name}`)) {
    ctx.scrollStateHosts.add(`${hostHash}|${name}`);
    ctx.scrollStateNames.add(name);
    ctx.keyframesMap.set(name, [
      { [`--${name}`]: 1, offset: 0 },
      { [`--${name}`]: 1, offset: 1 },
    ]);

    const customProps = getCustomProps(host, NO_SLOTS, ctx.configIndex);
    const declarations = [
      { name: customProps.animation, value: `${name} auto linear` },
      {
        name: customProps['animation-timeline'],
        value: `scroll(${scroller} ${getAxisCss(axis)})`,
      },
      { name: customProps['animation-range'], value: getScrollStateRange(offsetCss) },
    ];
    rules.push({ ...hostRule(declarations), supports: SCROLL_TIMELINE_SUPPORTS });
    declarations.forEach(({ name: prop }) => host.assigned.add(prop));

    // an entry of its own, so it never cascades with the interaction's effects on the host
    endEffect(host, { animation: true, transition: false, timeline: false }, NO_SLOTS);
    endInteraction(host);
  }

  const styleQuery = `style(--${name}: 1)`;

  if (!direction) {
    // the host's descendants inherit the property, so the nearest style container has it
    return { rules, query: styleQuery };
  }

  const containerName = isRoot ? ROOT_SCROLL_CONTAINER : SCROLLER_SCROLL_CONTAINER;
  if (!ctx.scrollStateHosts.has(`${hostHash}|container`)) {
    ctx.scrollStateHosts.add(`${hostHash}|container`);
    rules.push(hostRule([{ name: 'container', value: `${containerName} / scroll-state` }]));
  }

  return {
    rules,
    query: `${containerName} ${styleQuery} and ${getScrolledQuery(axis, direction)}`,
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

  const rules: CSSRuleData[] = [
    {
      key,
      media,
      selectorCondition,
      childSelector,
      declarations: [],
    },
  ];
  let keyframes: MotionKeyframeEffect[] = [];

  const { declarations } = rules[0];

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
          key,
          media,
          selectorCondition,
          childSelector: childOrPartSelector,
          declarations: DEFAULT_INITIAL,
          selectorSuffix: ':not([data-interact-enter])',
        });
        rules.push({
          key,
          media,
          selectorCondition,
          childSelector: childOrPartSelector,
          declarations: animationDeclarations,
          selectorSuffix: ':not([data-interact-enter="done"])',
        });
      } else {
        // declare animation custom properties
        if (part) {
          rules.push({
            key,
            media,
            selectorCondition,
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
      key,
      media,
      selectorCondition,
      childSelector,
      states: [effectId],
      declarations: properties,
    });

    // a scrollState trigger also applies a toggled state in CSS, while its threshold's property is set.
    // The state rule above stays for the runtime, where this CSS can't apply.
    const stateAction = (effect as { stateAction?: string }).stateAction ?? 'toggle';
    if (ctx.scrollStateQuery && stateAction === 'toggle') {
      rules.push({
        key,
        media,
        selectorCondition,
        childSelector,
        declarations: properties,
        container: ctx.scrollStateQuery,
        supports: SCROLL_TIMELINE_SUPPORTS,
      });
    }
  } else {
    if (isInstantEntrance) {
      rules.push({
        key,
        media,
        selectorCondition,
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

  if (trigger === 'scrollState' && resolvedEffects.some(hasToggledState)) {
    const scrollState = scrollStateToCSS(ctx, interaction);
    cssRules.push(...scrollState.rules);
    ctx.scrollStateQuery = scrollState.query;
  }

  cssRules.push(
    ...resolvedEffects.flatMap((effect) => parseEffect(ctx, effect, motionTrigger, visited)),
  );
  ctx.scrollStateQuery = undefined;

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
    scrollStateNames: new Set<string>(),
    scrollStateHosts: new Set<string>(),
    collectSlots,
    useFirstChild,
    forceReducedMotion,
    reducedMotionPolicy,
    plugins,
    configIndex,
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
} {
  const { ctx, cssRules } = parseConfig(config, normalizeGenerateOptions(options));

  const targets = [...ctx.targetsMap.values()];

  const animationLength = Math.max(0, ...targets.map(({ animation }) => animation.listIndex));
  const transitionLength = Math.max(0, ...targets.map(({ transition }) => transition.listIndex));
  const timelineLength = Math.max(0, ...targets.map(({ timeline }) => timeline.listIndex));
  const listsRule = buildListsRule(
    targets.flatMap((target) => [
      target,
      ...[...target.partSelectors].map((childSelector) => ({ key: target.key, childSelector })),
    ]),
    animationLength,
    transitionLength,
    timelineLength,
    ctx.configIndex,
  );

  const animationSlotLength = Math.max(0, ...targets.map(({ animation }) => animation.slotCursor));
  const transitionSlotLength = Math.max(
    0,
    ...targets.map(({ transition }) => transition.slotCursor),
  );
  const atProperty = buildAtPropertyRules(
    animationLength,
    transitionLength,
    animationSlotLength,
    transitionSlotLength,
    timelineLength,
    ctx.configIndex,
  );
  atProperty.push(...buildScrollStateAtPropertyRules(ctx.scrollStateNames));

  // trigger names are unique in a config (and across configs given their configIndex),
  // and a target inside its source still resolves the source's timeline first
  const timelineScopeRule = buildTimelineScopeRule(ctx.scopedTimelines, ctx.configIndex);

  return { keyframes: ctx.keyframesMap, atProperty, cssRules, listsRule, timelineScopeRule };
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
  const { cssRules, keyframes, atProperty, listsRule, timelineScopeRule } = _generate(
    config,
    options,
  );

  const css = [
    ...atProperty,
    ...[...keyframes.entries()].map(([name, keyframes]) => keyframesToCSS(name, keyframes)),
    ...cssRules.map(CSSRuleToString),
    listsRule,
    timelineScopeRule,
  ].filter((rule) => rule);

  return css.join('\n');
}
