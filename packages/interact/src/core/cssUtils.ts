import type { Condition, ListPropertyName, CSSRuleData, ScrollStateParams } from '../types';
import { getCssUnits, toCSSPropertyName } from '@wix/motion';
import {
  roundNumber,
  getFullPredicateByType,
  getSelectorCondition,
  getContainerPredicates,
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

  return `@keyframes ${name} {\n  ${keyframeBlocks}\n}`;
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
  } = rule;
  if (!declarations.length) {
    return '';
  }

  let selector = rule.selector ?? `[data-interact-key="${key}"]`;

  // maybe nesting is simpler? - no need for `:is` only adding `&` before every option
  if (states && states.length) {
    const statesSelector = states
      .map((state) => `:state(${state}), :--${state}, [data-interact-effect~="${state}"]`)
      .join(', ');
    selector = `${selector}:is(${statesSelector})`;
  }

  // here nesting might be confusing due to spaces already being handled?
  if (childSelector) {
    selector = `${selector} ${childSelector}`;
  }

  if (selectorSuffix) {
    selector = `${selector}${selectorSuffix}`;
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

  // the first container is the outermost, since each prelude can query a single container name
  const contained = (containers || []).reduceRight(
    (inner, container) => `@container ${container} {\n${inner}\n}`,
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
] as const satisfies readonly ListPropertyName[];
export const LIST_PROPERTY_NAMES = [
  ...LIST_ANIMATION_PROPERTY_NAMES,
  'transition',
  'view-timeline',
] as const satisfies readonly ListPropertyName[];
export const LIST_KINDS = ['animation', 'transition', 'timeline'] as const;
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
  return name === 'view-timeline' ? 'timeline' : 'animation';
}

export const LIST_PROPERTY_FALLBACKS: Record<ListPropertyName, string> = {
  transition: '_',
  animation: 'none',
  'animation-composition': 'replace',
  'animation-timeline': 'auto',
  'animation-range': 'normal',
  'animation-trigger': 'none',
  'view-timeline': 'none',
};

function abbreviate(name: string): string {
  return name.replace(/(?<!(^|-))([aeiou]|tion)/g, '');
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
export function getConfigListPropName(name: string, configIndex: number): string {
  return `--${abbreviate(name)}-c${configIndex}`;
}

function configListsOf(name: ListPropertyName, configIndex: number): string {
  return Array.from(
    { length: configIndex + 1 },
    (_, i) => `var(${getConfigListPropName(name, i)})`,
  ).join(', ');
}

export function buildAtPropertyRules(
  animationLength: number,
  transitionLength: number,
  animationSlotLength: number,
  transitionSlotLength: number,
  timelineLength: number = 0,
  configIndex?: number,
  hasAnimationTriggers: boolean = false,
): string[] {
  const lengths = {
    animation: animationLength,
    transition: transitionLength,
    timeline: timelineLength,
  };
  const slotLengths = {
    animation: animationSlotLength,
    transition: transitionSlotLength,
    timeline: 0,
  };
  const atProperty = (name: ListPropertyName, propName: string) =>
    `@property ${propName} { syntax: "*"; inherits: false; initial-value: ${LIST_PROPERTY_FALLBACKS[name]}; }`;
  // sequences are triggered at runtime, so animation-trigger has no slots
  const names: ListPropertyName[] = hasAnimationTriggers
    ? [...LIST_PROPERTY_NAMES, 'animation-trigger']
    : [...LIST_PROPERTY_NAMES];
  return names.flatMap((name) => [
    ...Array.from({ length: lengths[listKind(name)] }, (_, i) =>
      atProperty(name, getCustomPropName(name, i, false, configIndex)),
    ),
    ...Array.from(
      { length: name === 'animation-trigger' ? 0 : slotLengths[listKind(name)] },
      (_, i) => atProperty(name, getCustomPropName(name, i, true, configIndex)),
    ),
    // registers the lists of the configs before it too, for elements they don't target
    ...Array.from(
      { length: configIndex !== undefined && lengths[listKind(name)] ? configIndex + 1 : 0 },
      (_, i) => atProperty(name, getConfigListPropName(name, i)),
    ),
  ]);
}

export function buildSequenceListsRule(
  target: {
    key: string;
    childSelector?: string;
    animation: ListSlots;
    transition: ListSlots;
    timeline: ListSlots;
  },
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
    const { listIndex, slotCursor, slotsInSequence } = target[listKind(name)];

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
    rule.media = getFullPredicateByType(conditions, configConditions || {}, 'media');
    rule.selectorCondition = getSelectorCondition(conditions, configConditions || {});
    const containers = getContainerPredicates(conditions, configConditions || {});
    if (containers.length) {
      rule.containers = containers;
    }
  }

  return rule;
}

export function buildListsRule(
  targets: { key: string; childSelector?: string }[],
  animationLength: number,
  transitionLength: number,
  timelineLength: number = 0,
  configIndex?: number,
): string {
  if (targets.length === 0) {
    return '';
  }

  const lengths = {
    animation: animationLength,
    transition: transitionLength,
    timeline: timelineLength,
  };
  const propertyNames = LIST_PROPERTY_NAMES.filter((name) => lengths[listKind(name)] > 0);
  if (propertyNames.length === 0) {
    return '';
  }

  const declarations = propertyNames.flatMap((name) =>
    listDeclarations(name, lengths[listKind(name)], configIndex),
  );

  return listsRuleToString(targets, declarations);
}

function listDeclarations(
  name: ListPropertyName,
  length: number,
  configIndex?: number,
): { name: string; value: string }[] {
  const value = Array.from(
    { length },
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
}

function listsRuleToString(
  targets: { key: string; childSelector?: string }[],
  declarations: { name: string; value: string }[],
): string {
  const joinedSelector = targets
    .map(
      ({ key, childSelector }) =>
        `[data-interact-key="${key}"]${childSelector ? ` ${childSelector}` : ''}`,
    )
    .join(', ');

  return `${joinedSelector} {\n${declarations.map(({ name, value }) => `  ${name}: ${value};`).join('\n')}\n}`;
}

export const ANIMATION_TRIGGER_SUPPORTS = '(animation-trigger: --x play)';

// must come after buildListsRule's rule, since the animation shorthand resets animation-trigger
export function buildAnimationTriggerListsRule(
  targets: { key: string; childSelector?: string }[],
  animationLength: number,
  configIndex?: number,
): string {
  if (targets.length === 0 || animationLength === 0) {
    return '';
  }

  const rule = listsRuleToString(
    targets,
    listDeclarations('animation-trigger', animationLength, configIndex),
  );
  return `@supports ${ANIMATION_TRIGGER_SUPPORTS} {\n${rule}\n}`;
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

// ----- scrollState -----

export const SCROLL_STATE_CONTAINER = '--intrct-root';
export const SCROLL_TIMELINE_SUPPORTS =
  '((animation-timeline: scroll()) and (animation-range: 0% 100%))';
export const SCROLL_TRIGGER_SUPPORTS =
  '((animation-trigger: --x play) and (animation-timeline: scroll()) and (animation-range: 0% 100%))';
// a list entry of a config without timeline triggers, since `none` can't be in a list
const NO_TIMELINE_TRIGGER = '--_ scroll()';

export const ROOT_SCROLLER_ID = 'root';

/**
 * A scroller of scrollState interactions: its threshold animations and timeline triggers are set on it by
 * its selector, and its targets query its container by name.
 */
export type ScrollStateHost = {
  // names its lists, so a selector's lists are concatenated across configs
  id: string;
  // none for a container the page only names, which CSS can't set anything on
  selector?: string;
  containerName: string;
  // whether generate() sets the container's name and type, or the page does
  ownsContainer: boolean;
  usesScrolled: boolean;
  used: boolean;
};

export type ScrollThreshold = {
  host: ScrollStateHost;
  propName: string;
  keyframesName: string;
  axisCss: string;
  rangeCss: string;
};

export type TimelineTriggerSource = { key: string; childSelector?: string };

export type TimelineTrigger = {
  host: ScrollStateHost;
  // holds the trigger by its nearest scroller when its host has no selector
  source?: TimelineTriggerSource;
  name: string;
  axisCss: string;
  rangeCss: string;
};

export function getScrollStateName(name: string, index?: number, configIndex?: number): string {
  const config = configIndex === undefined ? '' : `-c${configIndex}`;
  return `${name}${config}${index === undefined ? '' : `-${index}`}`;
}

// the same in every config, so configs setting the same selector's lists concatenate them
export function getScrollerId(selector: string): string {
  let hash = 5381;
  for (let i = 0; i < selector.length; i++) {
    hash = ((hash << 5) + hash + selector.charCodeAt(i)) | 0;
  }
  return `s${(hash >>> 0).toString(36)}`;
}

export function getScrollerContainerName(id: string): string {
  return id === ROOT_SCROLLER_ID ? SCROLL_STATE_CONTAINER : `--intrct-scrlr-${id}`;
}

export function getScrollStateOffsetCss(offset: NonNullable<ScrollStateParams['offset']>): string {
  return typeof offset === 'number' ? `${offset}px` : `${offset.value}${getCssUnits(offset.unit)}`;
}

// active past the offset, with an unreachable after phase since a scroll timeline's progress is clamped
export function getScrollStateRangeCss(offsetCss: string): string {
  return `calc(${offsetCss} + 0.1px) max(calc(${offsetCss} + 1px), calc(100% + 1px))`;
}

export function isZeroScrollStateOffset(offset: NonNullable<ScrollStateParams['offset']>): boolean {
  return (typeof offset === 'number' ? offset : offset.value) === 0;
}

// a scroller past its start is scrollable towards it, so at offset 0 a toggled state effect queries that instead of a
// threshold when it has a direction, or when its scroller is a container the page only names (which can't hold one)
export function usesScrollStateThreshold({
  offset = 0,
  direction,
  scroller = 'root',
}: ScrollStateParams): boolean {
  const isNamedOnly = typeof scroller === 'object' && !scroller.selector;
  return !(isZeroScrollStateOffset(offset) && (direction || isNamedOnly));
}

// a list property of a scroller, concatenated with the configs' before it like buildListsRule's
function scrollStateListDeclarations(
  name: string,
  configListName: string,
  fallback: string,
  values: string[],
  configIndex?: number,
): { name: string; value: string }[] {
  const value = values.join(', ');
  if (configIndex === undefined) {
    return [{ name, value }];
  }

  const configLists = Array.from(
    { length: configIndex + 1 },
    (_, i) => `var(${getScrollStateName(configListName, undefined, i)}, ${fallback})`,
  ).join(', ');
  return [
    { name: getScrollStateName(configListName, undefined, configIndex), value },
    { name, value: configLists },
  ];
}

// only state effects query a scroller's container, by its thresholds or its scroll-state, while time effects find
// its timeline triggers by their global names, so a scroller of time effects alone keeps the page's container-name
function isScrollerQueried(host: ScrollStateHost, thresholds: ScrollThreshold[]): boolean {
  return host.usesScrolled || thresholds.some((threshold) => threshold.host === host);
}

// the rules a scroller's selector sets: its container, threshold animations and timeline triggers
function scrollerRules(
  host: ScrollStateHost,
  thresholds: ScrollThreshold[],
  triggers: TimelineTrigger[],
  configIndex?: number,
): CSSRuleData[] {
  const { id, selector } = host;
  if (!selector) {
    return [];
  }

  const isRoot = id === ROOT_SCROLLER_ID;
  const listSuffix = isRoot ? '' : `-${id}`;
  const scroll = isRoot ? 'root' : 'self';
  const rules: CSSRuleData[] = [];

  // the root's container-name is set by buildScrollStateSetupRules' first rule
  if (host.ownsContainer && !isRoot && isScrollerQueried(host, thresholds)) {
    rules.push({ selector, declarations: [{ name: 'container-name', value: host.containerName }] });
  }

  // separate longhands, so a config's container-name doesn't reset another's container-type
  if (host.ownsContainer && host.usesScrolled) {
    rules.push({
      selector,
      supports: '(container-type: scroll-state)',
      declarations: [{ name: 'container-type', value: 'scroll-state' }],
    });
  }

  if (thresholds.length) {
    rules.push({
      selector,
      supports: SCROLL_TIMELINE_SUPPORTS,
      declarations: [
        ...scrollStateListDeclarations(
          'animation',
          `--intrct-anm${listSuffix}`,
          'none',
          thresholds.map(({ keyframesName }) => `${keyframesName} auto linear`),
          configIndex,
        ),
        ...scrollStateListDeclarations(
          'animation-timeline',
          `--intrct-tmln${listSuffix}`,
          'auto',
          thresholds.map(({ axisCss }) => `scroll(${scroll} ${axisCss})`),
          configIndex,
        ),
        ...scrollStateListDeclarations(
          'animation-range',
          `--intrct-rng${listSuffix}`,
          'normal',
          thresholds.map(({ rangeCss }) => rangeCss),
          configIndex,
        ),
      ],
    });
  }

  if (triggers.length) {
    rules.push({
      selector,
      supports: SCROLL_TRIGGER_SUPPORTS,
      declarations: scrollStateListDeclarations(
        'timeline-trigger',
        `--tmln-trgr-${id}`,
        NO_TIMELINE_TRIGGER,
        triggers.map(
          ({ name, axisCss, rangeCss }) => `${name} scroll(${scroll} ${axisCss}) ${rangeCss}`,
        ),
        configIndex,
      ),
    });
  }

  return rules;
}

// the timeline triggers of containers the page only names, on their sources by their nearest scroller,
// in lists named by the source so a source's lists are concatenated across configs
function sourceTriggerRules(triggers: TimelineTrigger[], configIndex?: number): CSSRuleData[] {
  const bySource = new Map<
    string,
    { source: TimelineTriggerSource; triggers: TimelineTrigger[] }
  >();
  triggers.forEach((trigger) => {
    const { source } = trigger;
    if (!source) {
      return;
    }
    const sourceKey = `[data-interact-key="${source.key}"] ${source.childSelector || ''}`;
    const entry = bySource.get(sourceKey) || { source, triggers: [] };
    entry.triggers.push(trigger);
    bySource.set(sourceKey, entry);
  });

  return [...bySource].map(([sourceKey, { source, triggers: sourceTriggers }]) => ({
    key: source.key,
    childSelector: source.childSelector,
    supports: SCROLL_TRIGGER_SUPPORTS,
    declarations: scrollStateListDeclarations(
      'timeline-trigger',
      `--tmln-trgr-${getScrollerId(sourceKey)}`,
      NO_TIMELINE_TRIGGER,
      sourceTriggers.map(
        ({ name, axisCss, rangeCss }) => `${name} scroll(nearest ${axisCss}) ${rangeCss}`,
      ),
      configIndex,
    ),
  }));
}

/**
 * The page-level rules of the config's scrollState interactions: the generation marker on :root, on each
 * scroller its container, the threshold animations of its transitions, and the timeline triggers of its animations,
 * and the timeline triggers of containers the page only names on their sources.
 */
export function buildScrollStateSetupRules({
  hosts,
  thresholds,
  triggers,
  configIndex,
}: {
  hosts: ScrollStateHost[];
  thresholds: ScrollThreshold[];
  triggers: TimelineTrigger[];
  configIndex?: number;
}): { atProperty: string[]; rules: string[] } {
  const usedHosts = hosts
    .filter(({ used }) => used)
    .sort((a, b) => Number(b.id === ROOT_SCROLLER_ID) - Number(a.id === ROOT_SCROLLER_ID));
  if (!usedHosts.length) {
    return { atProperty: [], rules: [] };
  }

  const atProperty = thresholds.map(
    ({ propName }) =>
      `@property ${propName} { syntax: "<integer>"; inherits: false; initial-value: 0; }`,
  );
  const keyframes = thresholds.map(
    ({ propName, keyframesName }) =>
      `@keyframes ${keyframesName} {\n  0%, 100% {\n    ${propName}: 1;\n  }\n}`,
  );

  const root = usedHosts[0].id === ROOT_SCROLLER_ID ? usedHosts[0] : undefined;
  const rules: CSSRuleData[] = [
    {
      selector: ':root',
      declarations: [
        { name: getScrollStateName('--intrct-scrl-gen', undefined, configIndex), value: 1 },
        ...(root && isScrollerQueried(root, thresholds)
          ? [{ name: 'container-name', value: SCROLL_STATE_CONTAINER }]
          : []),
      ],
    },
    ...usedHosts.flatMap((host) =>
      scrollerRules(
        host,
        thresholds.filter((threshold) => threshold.host === host),
        triggers.filter((trigger) => trigger.host === host),
        configIndex,
      ),
    ),
    ...sourceTriggerRules(triggers, configIndex),
  ];

  return { atProperty, rules: [...keyframes, ...rules.map(CSSRuleToString)] };
}
