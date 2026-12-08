import type { Condition, ListPropertyName, CSSRuleData } from '../types';
import { toCSSPropertyName } from '@wix/motion';
import {
  roundNumber,
  getFullPredicateByType,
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

/**
 * The list properties of a config. An animation-trigger entry must line up with its animation list entry, so a
 * config that triggers animations lists it for all of its animations, and after the animation shorthand,
 * which resets it.
 */
export function getListPropertyNames(hasAnimationTriggers: boolean): ListPropertyName[] {
  return hasAnimationTriggers
    ? [...LIST_PROPERTY_NAMES, 'animation-trigger']
    : [...LIST_PROPERTY_NAMES];
}

export const LIST_PROPERTY_FALLBACKS: Record<ListPropertyName, string> = {
  transition: '_',
  animation: 'none',
  'animation-composition': 'replace',
  'animation-timeline': 'auto',
  'animation-range': 'normal',
  'animation-trigger': 'none',
  'view-timeline': 'none',
  // a trigger no animation uses, since `none` can only be the whole value
  'timeline-trigger': '--_ scroll()',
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
  triggerLength: number = 0,
  propertyNames: readonly ListPropertyName[] = LIST_PROPERTY_NAMES,
): string[] {
  const lengths = {
    animation: animationLength,
    transition: transitionLength,
    timeline: timelineLength,
    trigger: triggerLength,
  };
  const slotLengths = {
    animation: animationSlotLength,
    transition: transitionSlotLength,
    timeline: 0,
    trigger: 0,
  };
  const atProperty = (name: ListPropertyName, propName: string) =>
    `@property ${propName} { syntax: "*"; inherits: false; initial-value: ${LIST_PROPERTY_FALLBACKS[name]}; }`;
  return propertyNames.flatMap((name) => [
    ...Array.from({ length: lengths[listKind(name)] }, (_, i) =>
      atProperty(name, getCustomPropName(name, i, false, configIndex)),
    ),
    ...Array.from({ length: slotLengths[listKind(name)] }, (_, i) =>
      atProperty(name, getCustomPropName(name, i, true, configIndex)),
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
    key?: string;
    childSelector?: string;
  } & Partial<Record<ListKind, ListSlots>>,
  conditions?: string[],
  configConditions?: Record<string, Condition>,
  configIndex?: number,
  listPropertyNames: readonly ListPropertyName[] = LIST_PROPERTY_NAMES,
): CSSRuleData | null {
  const propertyNames = listPropertyNames.filter(
    (name) => (target[listKind(name)]?.slotsInSequence || 0) > 0,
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
    rule.media = getFullPredicateByType(conditions, configConditions || {}, 'media');
    rule.selectorCondition = getSelectorCondition(conditions, configConditions || {});
    const container = getFullPredicateByType(conditions, configConditions || {}, 'container');
    if (container) {
      rule.containers = [container];
    }
  }

  return rule;
}

export function buildListsRule(
  targets: { key?: string; childSelector?: string }[],
  animationLength: number,
  transitionLength: number,
  timelineLength: number = 0,
  configIndex?: number,
  triggerLength: number = 0,
  listPropertyNames: readonly ListPropertyName[] = LIST_PROPERTY_NAMES,
): string {
  if (targets.length === 0) {
    return '';
  }

  const lengths = {
    animation: animationLength,
    transition: transitionLength,
    timeline: timelineLength,
    trigger: triggerLength,
  };
  const propertyNames = listPropertyNames.filter((name) => lengths[listKind(name)] > 0);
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

// ----- scrollState -----

export const SCROLL_STATE_CONTAINER = '--intrct-root';
export const SCROLL_TIMELINE_SUPPORTS =
  '((animation-timeline: scroll()) and (animation-range: 0% 100%))';
export const SCROLL_TRIGGER_SUPPORTS =
  '((animation-trigger: --x play) and (animation-timeline: scroll()) and (animation-range: 0% 100%))';
// a triggered animation's play state, which is paused until a trigger can play it
export const TRIGGER_PLAY_STATE = '--intrct-trgr-play-state';

export const ROOT_SCROLLER_ID = 'root';

export function getScrollStateName(name: string, index?: number, configIndex?: number): string {
  const config = configIndex === undefined ? '' : `-c${configIndex}`;
  return `${name}${config}${index === undefined ? '' : `-${index}`}`;
}

// the same in every config, so configs name a scroller's container the same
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

export function buildScrollThresholdAtPropertyRule(propName: string): string {
  return `@property ${propName} { syntax: "<integer>"; inherits: false; initial-value: 0; }`;
}

/**
 * The page-level declarations of a config with scroll-state CSS: the marker of its generated CSS, and where triggers
 * are supported, the play state of its triggered animations.
 */
export function buildScrollStateRule(hasAnimationTriggers: boolean, configIndex?: number): string {
  const marker = `:root {\n  ${getScrollStateName('--intrct-scrl-gen', undefined, configIndex)}: 1;\n}`;
  if (!hasAnimationTriggers) {
    return marker;
  }

  return `${marker}\n@supports ${SCROLL_TRIGGER_SUPPORTS} {\n:root {\n  ${TRIGGER_PLAY_STATE}: running;\n}\n}`;
}
