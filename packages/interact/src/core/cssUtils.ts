import type {
  Condition,
  ListPropertyName,
  CSSRuleData,
  ScrollStateParams,
  ScrollStateScroller,
} from '../types';
import { escapeCSSIdentifier, getCssUnits, toCSSPropertyName } from '@wix/motion';
import {
  roundNumber,
  getMediaPredicate,
  getSelectorCondition,
  applySelectorCondition,
} from '../utils';

export function keyframePropertyToCSS(key: string): string {
  if (key === 'cssFloat') {
    return 'float';
  }
  if (key === 'easing') {
    return 'animation-timing-function';
  }
  if (key === 'cssOffset') {
    return 'offset';
  }
  if (key === 'composite') {
    return 'animation-composition';
  }
  return toCSSPropertyName(key);
}

export function interpolateKeyframesOffsets(keyframes: Keyframe[]): Keyframe[] {
  if (!keyframes.length) {
    return [];
  }

  const result = keyframes.map((kf) => ({ ...kf }));

  // Set first if not present
  if (result[0].offset === undefined) {
    result[0].offset = 0;
  }
  // Single keyframe without offset defaults to 1; multi-keyframe last defaults to 1 if missing
  if (result.length === 1) {
    if (keyframes[0].offset === undefined) {
      result[0].offset = 1;
    }
  } else if (result[result.length - 1].offset === undefined) {
    result[result.length - 1].offset = 1;
  }

  // Find segments between defined offsets and interpolate
  let lastDefinedIndex = 0,
    currentOffset = result[0].offset as number;
  for (let i = 1; i < result.length; i++) {
    if (result[i].offset !== undefined) {
      const endOffset = result[i].offset as number;

      if (endOffset < currentOffset) {
        console.error('Offsets must be monotonically non-decreasing');
        return [];
      } else if (endOffset > 1) {
        console.error('Offsets must be in the range [0,1]');
        return [];
      }
      const gap = i - lastDefinedIndex;

      for (let j = lastDefinedIndex + 1; j < i; j++) {
        const progress = (j - lastDefinedIndex) / gap;
        result[j].offset = currentOffset + (endOffset - currentOffset) * progress;
      }

      lastDefinedIndex = i;
      currentOffset = endOffset;
    }
  }

  return result;
}

export function keyframeObjectToKeyframeCSS(keyframeObj: Keyframe, percentage: number): string {
  const properties = Object.entries(keyframeObj)
    .filter(([key, value]) => key !== 'offset' && value !== undefined && value !== null)
    .map(([key, value]) => {
      const cssKey = keyframePropertyToCSS(key);
      return `${cssKey}: ${value};`;
    })
    .join('\n    ');
  return `${percentage}% {\n    ${properties}\n  }`;
}

export function keyframesToCSS(name: string, keyframes: Keyframe[]): string {
  const interpolated = interpolateKeyframesOffsets(keyframes);
  if (!interpolated.length) {
    return '';
  }

  let keyframeBlocks = interpolated
    .map((kf) => {
      const offset = kf.offset as number;
      const percentage = roundNumber(offset * 100);

      return keyframeObjectToKeyframeCSS(kf, percentage);
    })
    .join('\n  ');

  return `@keyframes ${escapeCSSIdentifier(name)} {\n  ${keyframeBlocks}\n}`;
}

export function CSSRuleToString(rule: CSSRuleData): string {
  const {
    key,
    childSelector,
    declarations,
    media,
    containers,
    supports,
    states,
    selectorCondition,
    selectorSuffix,
    within,
  } = rule;
  if (!declarations.length) {
    return '';
  }

  // without a key, the childSelector selects the element from the document, e.g. a scroller
  let selector = key === undefined ? '' : `[data-interact-key="${key}"]`;

  // maybe nesting is simpler? - no need for `:is` only adding `&` before every option
  if (states && states.length) {
    const statesSelector = states
      .map((state) => `:state(${state}), :--${state}, [data-interact-effect~="${state}"]`)
      .join(', ');
    selector = `${selector}:is(${statesSelector})`;
  }

  // here nesting might be confusing due to spaces already being handled?
  if (childSelector) {
    selector = selector ? `${selector} ${childSelector}` : childSelector;
  }

  if (selectorSuffix) {
    selector = `${selector}${selectorSuffix}`;
  }

  if (within) {
    selector = `${selector}:where(${within}, ${within} *)`;
  }

  // maybe nesting is simpler? -
  // equivalent to `baseSelector { ${applySelectorCondition('&', selectorCondition)} { ... } }`
  if (selectorCondition) {
    selector = applySelectorCondition(selector, selectorCondition);
  }

  const declarationsStr = declarations
    .map(({ name, value, important }) => `${name}: ${value}${important ? ' !important' : ''};`)
    .join('\n  ');
  const cssRule = `${selector} {\n  ${declarationsStr}\n}`;

  // a prelude can't AND the queries of different container names, so each name's query is nested in its own rule
  const contained = Object.entries(containers || {}).reduceRight(
    (inner, [name, query]) => `@container ${name ? `${name} ` : ''}${query} {\n${inner}\n}`,
    cssRule,
  );
  const mediaRule = media ? `@media ${media} {\n${contained}\n}` : contained;

  return supports ? `@supports ${supports} {\n${mediaRule}\n}` : mediaRule;
}

export const LIST_ANIMATION_PROPERTY_NAMES = [
  'animation',
  'animation-composition',
  'animation-timeline',
  'animation-range',
  'animation-trigger',
] as const satisfies readonly ListPropertyName[];
export const LIST_PROPERTY_NAMES = [
  ...LIST_ANIMATION_PROPERTY_NAMES,
  'transition',
  'view-timeline',
  'timeline-trigger',
] as const satisfies readonly ListPropertyName[];
export const LIST_KINDS = ['animation', 'transition', 'timeline', 'trigger'] as const;
export type ListKind = (typeof LIST_KINDS)[number];
export type ListSlots = {
  listIndex: number;
  slotCursor: number;
  slotsInSequence: number;
};

export function listKind(name: ListPropertyName): ListKind {
  if (name === 'transition') {
    return 'transition';
  }
  if (name === 'view-timeline') {
    return 'timeline';
  }
  return name === 'timeline-trigger' ? 'trigger' : 'animation';
}

export const LIST_PROPERTY_FALLBACKS: Record<ListPropertyName, string> = {
  transition: '_',
  animation: 'none',
  'animation-composition': 'replace',
  'animation-timeline': 'auto',
  'animation-range': 'normal',
  'animation-trigger': 'none',
  'view-timeline': 'none',
  'timeline-trigger': '--_ none',
};

function abbreviate(name: string): string {
  return name.replace(/(?<!(^|-))([aeiou]|tion)/g, '');
}

export function getPropName(name: string): string {
  return `--${abbreviate(name)}`;
}

// TODO: maybe add `-intrct` to names? --anm-0 or --trns-0 could collide with user-defined names
export function getCustomPropName(
  name: string,
  index: number,
  isSlot: boolean = false,
  configIndex?: number,
): string {
  const config = configIndex === undefined ? '' : `-c${configIndex}`;
  return `--${abbreviate(name)}${config}${isSlot ? '-slot' : ''}-${index}`;
}

// a config's whole list of a property, so configs targeting the same element can concatenate their lists
export function getConfigListPropName(name: string, configIndex?: number): string {
  return `${getPropName(name)}${configIndex === undefined ? '' : `-c${configIndex}`}`;
}

function configListsOf(name: ListPropertyName, configIndex: number): string {
  return Array.from(
    { length: configIndex + 1 },
    (_, i) => `var(${getConfigListPropName(name, i)})`,
  ).join(', ');
}

export function buildAtPropertyRules(
  lengths: Record<ListKind, number>,
  slotLengths: Record<ListKind, number>,
  configIndex?: number,
  scrollThresholdLength: number = 0,
): string[] {
  const atProperty = (propName: string, initialValue: string | number, syntax = '*') =>
    `@property ${propName} { syntax: "${syntax}"; inherits: false; initial-value: ${initialValue}; }`;
  const listAtProperty = (name: ListPropertyName, propName: string) =>
    atProperty(propName, LIST_PROPERTY_FALLBACKS[name]);

  return [
    ...LIST_PROPERTY_NAMES.flatMap((name) => [
      ...Array.from({ length: lengths[listKind(name)] }, (_, i) =>
        listAtProperty(name, getCustomPropName(name, i, false, configIndex)),
      ),
      ...Array.from({ length: slotLengths[listKind(name)] }, (_, i) =>
        listAtProperty(name, getCustomPropName(name, i, true, configIndex)),
      ),
      // registers the lists of the configs before it too, for elements they don't target
      ...Array.from(
        { length: configIndex !== undefined && lengths[listKind(name)] ? configIndex + 1 : 0 },
        (_, i) => listAtProperty(name, getConfigListPropName(name, i)),
      ),
    ]),
    ...Array.from({ length: scrollThresholdLength }, (_, i) =>
      atProperty(getScrollThresholdName(i, configIndex), 0, '<integer>'),
    ),
  ];
}

export function buildSequenceListsRule(
  target: {
    key?: string;
    childSelector?: string;
  } & Record<ListKind, ListSlots>,
  conditions?: string[],
  configConditions?: Record<string, Condition>,
  configIndex?: number,
): CSSRuleData | null {
  const propertyNames = LIST_PROPERTY_NAMES.filter(
    (name) => target[listKind(name)].slotsInSequence > 0,
  );
  if (propertyNames.length === 0) {
    return null;
  }

  const declarations = propertyNames.map((name) => {
    const { listIndex, slotCursor, slotsInSequence } = target[listKind(name)]!;

    return {
      name: getCustomPropName(name, listIndex, false, configIndex),
      value: Array.from(
        { length: slotsInSequence },
        (_, i) => `var(${getCustomPropName(name, slotCursor + i, true, configIndex)})`,
      ).join(', '),
    };
  });

  const rule: CSSRuleData = { key: target.key, childSelector: target.childSelector, declarations };

  if (conditions) {
    rule.media = getMediaPredicate(conditions, configConditions || {});
    rule.selectorCondition = getSelectorCondition(conditions, configConditions || {});
  }

  return rule;
}

export function buildListsRule(
  targets: { key?: string; childSelector?: string }[],
  lengths: Record<ListKind, number>,
  configIndex?: number,
): string {
  if (targets.length === 0) {
    return '';
  }

  const propertyNames = LIST_PROPERTY_NAMES.filter((name) => lengths[listKind(name)] > 0);
  if (propertyNames.length === 0) {
    return '';
  }

  const declarations = propertyNames.flatMap((name) => {
    const value = Array.from(
      { length: lengths[listKind(name)] },
      // TODO: maybe add `-intrct` to names? --anm-0 or --trns-0 could collide with user-defined names
      (_, i) => `var(${getCustomPropName(name, i, false, configIndex)})`,
    ).join(', ');

    if (configIndex === undefined) {
      return [{ name, value }];
    }

    // configs' stylesheets are ordered by index, so the last config that targets an element has all of its lists
    return [
      { name: getConfigListPropName(name, configIndex), value },
      { name, value: configListsOf(name, configIndex) },
    ];
  });

  const joinedSelector = targets
    .map(({ key, childSelector }) =>
      key === undefined
        ? childSelector
        : `[data-interact-key="${key}"]${childSelector ? ` ${childSelector}` : ''}`,
    )
    .join(', ');

  return `${joinedSelector} {\n${declarations.map(({ name, value }) => `  ${name}: ${value};`).join('\n')}\n}`;
}

export function buildTimelineScopeRule(names: string[], configIndex?: number): string {
  if (names.length === 0) {
    return '';
  }

  if (configIndex === undefined) {
    return `:root {\n  timeline-scope: ${names.join(', ')};\n}`;
  }

  // like the lists, the last config's rule scopes the timelines of the configs before it,
  // and `--_` stands for a config without scoped timelines since `none` can't be in a list
  const scopes = Array.from(
    { length: configIndex + 1 },
    (_, i) => `var(${getConfigListPropName('timeline-scope', i)}, --_)`,
  ).join(', ');
  return `:root {\n  ${getConfigListPropName('timeline-scope', configIndex)}: ${names.join(', ')};\n  timeline-scope: ${scopes};\n}`;
}

// ----- viewProgress -----

// a container sets both on itself: the attribute is for the runtime, and marks the container for the generated CSS
export const VIEW_SOURCE_CONTAINER = '[data-motion-view-source]';
export const VIEW_SOURCE = '--motion-view-source';

// ----- scrollState -----

const SCROLL_THRESHOLD = 'interact-scroll';

export const SCROLL_STATE_CONTAINER = getPropName('interact-root');
export const SCROLL_TIMELINE_SUPPORTS =
  '((animation-timeline: scroll()) and (animation-range: 0% 100%))';
export const SCROLL_TRIGGER_SUPPORTS =
  '((animation-trigger: --x play) and (animation-timeline: scroll()) and (animation-range: 0% 100%))';
// a triggered animation's play state, which is paused until a trigger can play it
export const TRIGGER_PLAY_STATE = getPropName('interact-trigger-play-state');

export const ROOT_SCROLLER_ID = 'root';

/**
 * A style() term that's always true, since nothing sets its property, for queries that would only have scroll-state()
 * terms. Chromium stops re-evaluating a scroll-state container's style() queries (e.g. a threshold's) on the elements
 * of a subtree that also holds an element depending on its scroll-state() queries alone.
 */
export const SCROLL_STATE_STYLE_TERM = `not style(${getPropName('interact-none')}: 1)`;

/**
 * Probes of the container query features `CSS.supports()` can't detect: style queries on custom properties and
 * scroll-state's `scrolled`. Each is 0 on the root, which `<head>` inherits, and 1 on `<head>` where its query
 * evaluates against the root, so the runtime tells a probe missing from the page (empty) from an unsupported feature.
 */
export const CONTAINER_QUERY_PROBES = {
  style: getPropName('interact-probe-style'),
  scrolled: getPropName('interact-probe-scrolled'),
};

export type ContainerQueryFeature = keyof typeof CONTAINER_QUERY_PROBES;

const CONTAINER_QUERY_PROBE_QUERIES: Record<ContainerQueryFeature, string> = {
  style: `style(${CONTAINER_QUERY_PROBES.style}: 0)`,
  // either state, since the root's latches the last scroll direction
  scrolled: 'scroll-state(scrolled: none) or (not scroll-state(scrolled: none))',
};

export function buildContainerQueryProbeRules(features: Set<ContainerQueryFeature>): CSSRuleData[] {
  if (!features.size) {
    return [];
  }

  const probed = [...features];
  return [
    {
      childSelector: ':root',
      declarations: [
        ...probed.map((feature) => ({ name: CONTAINER_QUERY_PROBES[feature], value: 0 })),
        ...(features.has('scrolled') ? [{ name: 'container-type', value: 'scroll-state' }] : []),
      ],
    },
    ...probed.map((feature) => ({
      childSelector: 'head',
      containers: { '': CONTAINER_QUERY_PROBE_QUERIES[feature] },
      declarations: [{ name: CONTAINER_QUERY_PROBES[feature], value: 1 }],
    })),
  ];
}

// A scroller has a single container-name, which the configs on a page share since their instances' trees can
// overlap, so its id depends only on its selector. Characters a name can't hold, and `_`, are escaped by their code.
export function getScrollerId(selector: string): string {
  return `s${selector.replace(/[^a-zA-Z0-9-]/g, (char) => `_${char.charCodeAt(0).toString(16)}_`)}`;
}

export function getScrollerContainerName(id: string): string {
  return id === ROOT_SCROLLER_ID
    ? SCROLL_STATE_CONTAINER
    : `${getPropName('interact-scroller')}-${id}`;
}

export function getScrollThresholdName(index: number, configIndex?: number): string {
  return getCustomPropName(SCROLL_THRESHOLD, index, false, configIndex);
}

type ScrollStateOffset = NonNullable<ScrollStateParams['offset']>;

// a number is in pixels, and a percentage is of the scroller's scroll range, like fizban's
export function getScrollStateOffsetCss(offset: ScrollStateOffset): string {
  return typeof offset === 'number' ? `${offset}px` : `${offset.value}${getCssUnits(offset.unit)}`;
}

export function isZeroScrollStateOffset(offset: ScrollStateOffset): boolean {
  return (typeof offset === 'number' ? offset : offset.value) === 0;
}

// active past the offset, with an unreachable after phase since a scroll timeline's progress is clamped
export function getScrollStateRangeCss(offsetCss: string): string {
  return `calc(${offsetCss} + 0.1px) max(calc(${offsetCss} + 1px), calc(100% + 1px))`;
}

// whether a scroller object names a container without a selector, so CSS can't select it
function isNameOnlyScroller(scroller: ScrollStateScroller): boolean {
  return typeof scroller === 'object' && !scroller.scrollerSelector;
}

/**
 * Whether a toggled state effect queries a threshold of its scroller. A scroller past its start is scrollable towards
 * it, so at offset 0 the effect queries that instead when it has a direction, or when its scroller is a container the
 * page only names, which can't hold a threshold.
 */
export function usesScrollStateThreshold({
  offset = 0,
  direction,
  scroller = 'root',
}: ScrollStateParams): boolean {
  return !(isZeroScrollStateOffset(offset) && (direction || isNameOnlyScroller(scroller)));
}

/**
 * What generate() can wire of a scrollState interaction's effects (outside its sequences). CSS can't select an
 * element's own or nearest scroll container, so neither is wired for `'self'` and `'nearest'`.
 * - `trigger`: time effects, by a timeline trigger, unless they have a direction, since switching an animation
 *   between triggers by the scroll direction re-applies their actions, which in current browsers rewinds an animation
 *   that's already finished in its direction
 * - `container`: toggled state effects, by a container query, unless the scroller is a container the page only names
 *   and there's an offset, since such a container can't hold the offset's threshold
 */
export function getScrollStateCSSSupport({
  offset = 0,
  direction,
  scroller = 'root',
}: ScrollStateParams): { trigger: boolean; container: boolean } {
  const hasHost =
    scroller === 'root' ||
    (typeof scroller === 'object' && !!(scroller.scrollerSelector || scroller.containerName));

  return {
    trigger: hasHost && !direction,
    container: hasHost && (!isNameOnlyScroller(scroller) || isZeroScrollStateOffset(offset)),
  };
}

// plays the triggered animations where triggers are supported
export function buildTriggerPlayStateRule(): string {
  return `@supports ${SCROLL_TRIGGER_SUPPORTS} {\n:root {\n  ${TRIGGER_PLAY_STATE}: running;\n}\n}`;
}
