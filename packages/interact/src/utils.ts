import { getEasing, toCSSPropertyName } from '@wix/motion';
import type { Condition, CreateTransitionCSSParams, StateEffect, StyleProperty } from './types';

export function roundNumber(num: number, precision = 2): number {
  return parseFloat(num.toFixed(precision));
}

export function isTemplatedKey(key: string) {
  return /\[]/g.test(key);
}

export function camelToKebabCase(property: string): string {
  return property.replace(/[A-Z]/g, (char) => `-${char.toLowerCase()}`);
}

/**
 * Applies a selector condition predicate to a base selector.
 * - If `&` is in the predicate, replace `&` with the base selector
 * - If no `&`, assume `&<predicate>` (append predicate to base selector)
 */
export function applySelectorCondition(baseSelector: string, predicate: string): string {
  if (predicate.includes('&')) {
    return predicate.replace(/&/g, baseSelector);
  }
  return `${baseSelector}${predicate}`;
}

export function generateId() {
  return 'wi-12343210'.replace(
    /\d/g,
    (c) =>
      String.fromCharCode(
        (+c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (+c / 4)))) + 97,
      ), // 97 for "a"
  );
}

export function isTransitionEffect(
  effect: object,
): effect is Pick<StateEffect, 'transition' | 'transitionProperties'> {
  return !!((effect as StateEffect).transition || (effect as StateEffect).transitionProperties);
}

/**
 * Resolves the style properties of a state effect - `transition.styleProperties` wins
 * when both are set - with property names normalized to the kebab-case form CSS expects.
 * Property names may be authored in either camelCase or kebab-case.
 */
export function getStateStyleProperties(
  transitionEffect: Pick<StateEffect, 'transition' | 'transitionProperties'>,
): StyleProperty[] {
  const { transition, transitionProperties } = transitionEffect;
  const properties = transition?.styleProperties || transitionProperties || [];

  return properties.map((property) => ({
    ...property,
    name: toCSSPropertyName(property.name),
  }));
}

export function transitionEffectToTransitionsList(transitionEffect: StateEffect) {
  let { transition, transitionProperties } = transitionEffect;
  let transitions: string[] = [];

  if (transition?.styleProperties) {
    const { duration, easing, delay } = transition;

    if (duration || delay) {
      const hasCustomPropertiesTransition = transition.styleProperties.some((styleProperty) =>
        styleProperty.name.startsWith('--'),
      );

      if (hasCustomPropertiesTransition) {
        // If there are custom properties in the transition, we need to fall back to Viewer's legacy implementation
        transitions = [
          `all ${duration || 0}ms ${getEasing(easing || 'ease')}${delay ? ` ${delay}ms` : ''}`,
          'visibility 0s',
        ];
      } else {
        transitions = transition.styleProperties.map(
          (styleProperty) =>
            `${toCSSPropertyName(styleProperty.name)} ${duration || 0}ms ${getEasing(
              easing || 'ease',
            )}${delay ? ` ${delay}ms` : ''}`,
        );
      }
    }
  } else {
    transitions =
      transitionProperties
        ?.filter((property) => property.duration || property.delay)
        .map(
          (property) =>
            `${toCSSPropertyName(property.name)} ${property.duration || 0}ms ${
              getEasing(property.easing) || 'ease'
            }${property.delay ? ` ${property.delay}ms` : ''}`,
        ) || [];
  }

  return transitions;
}

// TODO: createTransitionCSS overlaps with effectToCSS's transition branch and could be
// consolidated once the runtime path migrates to the CSS generation pipeline.
export function createTransitionCSS({
  key,
  effectId,
  transition,
  transitionProperties,
  childSelector = '> :first-child',
  listItemStateSelector,
  selectorCondition,
}: CreateTransitionCSSParams): string[] {
  const transitions: string[] = transitionEffectToTransitionsList({
    transition,
    transitionProperties,
  });

  const styleProperties = getStateStyleProperties({ transition, transitionProperties }).map(
    (property) => `${property.name}: ${property.value};`,
  );
  const escapedKey = key.replace(/"/g, "'");
  const withCondition = (selector: string) =>
    selectorCondition ? applySelectorCondition(selector, selectorCondition) : selector;
  // no child selector targets the keyed element itself, so a condition must apply to it, not its descendants
  const withChild = (selector: string) =>
    childSelector ? `${selector} ${childSelector}` : selector;

  const stateSelectors = listItemStateSelector
    ? [`[data-interact-key="${escapedKey}"] ${listItemStateSelector}`]
    : [
        withChild(`:is(:state(${effectId}), :--${effectId})`),
        withChild(`[data-interact-effect~="${effectId}"]`),
      ];

  const result = [
    `${stateSelectors.map(withCondition).join(`,
    `)} {
      ${styleProperties.join(`
      `)}
    }`,
  ];

  if (transitions.length) {
    const transitionSelector = withChild(`[data-interact-key="${escapedKey}"]`);
    const finalTransitionSelector = selectorCondition
      ? applySelectorCondition(transitionSelector, selectorCondition)
      : transitionSelector;

    result.push(`${finalTransitionSelector} {
      transition: ${transitions.join(', ')};
    }`);
  }
  return result;
}

export function getFullPredicateByType(
  conditionNames: string[] | undefined,
  conditions: Record<string, Condition>,
  type: 'media' | 'container',
) {
  const conditionContent = (conditionNames || [])
    .filter((conditionName) => {
      return conditions[conditionName]?.type === type && conditions[conditionName].predicate;
    })
    .map((conditionName) => {
      return conditions[conditionName].predicate;
    })
    .join(') and (');

  return conditionContent && `(${conditionContent})`;
}

// a query of a named container, e.g. `sidebar (min-width: 300px)`
const NAMED_CONTAINER_QUERY =
  /^\s*(?!(?:none|and|not|or)\s)(-?[_a-zA-Z][\w-]*)\s+((?:\(|not\s|[\w-]+\()[\s\S]*?)\s*$/;

/**
 * ANDs the query with the container's other queries. A prelude can only AND the queries of a single container name,
 * so CSSRuleToString nests the queries of different names.
 */
export function withContainerQuery(
  containers: Record<string, string>,
  name: string,
  query: string,
): Record<string, string> {
  const existing = containers[name];
  return { ...containers, [name]: existing ? `(${existing}) and (${query})` : query };
}

/**
 * The container queries of the conditions by container name: the unnamed ones query the nearest container together,
 * and the named ones query their container together.
 */
export function getContainerQueries(
  conditionNames: string[] | undefined,
  conditions: Record<string, Condition>,
): Record<string, string> {
  const unnamed: string[] = [];
  let named: Record<string, string> = {};

  for (const conditionName of conditionNames || []) {
    const condition = conditions[conditionName];
    if (condition?.type !== 'container' || !condition.predicate) continue;

    const [, name, query] = condition.predicate.match(NAMED_CONTAINER_QUERY) || [];
    if (name) {
      named = withContainerQuery(named, name, query);
    } else {
      unnamed.push(condition.predicate);
    }
  }

  return unnamed.length ? { '': `(${unnamed.join(') and (')})`, ...named } : named;
}

export function getMediaQuery(
  conditionNames: string[] | undefined,
  conditions: Record<string, Condition>,
) {
  const condition = getFullPredicateByType(conditionNames, conditions, 'media');
  const mql = condition && window.matchMedia(condition);

  return mql;
}

export function getSelectorCondition(
  conditionNames: string[] | undefined,
  conditions: Record<string, Condition>,
): string | undefined {
  return (conditionNames || [])
    .filter((conditionName) => {
      return conditions[conditionName]?.type === 'selector' && conditions[conditionName].predicate;
    })
    .map((conditionName) => {
      return `:is(${conditions[conditionName].predicate})`;
    })
    .join('');
}
