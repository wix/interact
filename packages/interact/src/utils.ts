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

  // Build selectors, applying condition if present
  const stateSelector = `:is(:state(${effectId}), :--${effectId}) ${childSelector}`;
  const dataAttrSelector = `[data-interact-effect~="${effectId}"] ${childSelector}`;

  const finalStateSelector = selectorCondition
    ? applySelectorCondition(stateSelector, selectorCondition)
    : stateSelector;
  const finalDataAttrSelector = selectorCondition
    ? applySelectorCondition(dataAttrSelector, selectorCondition)
    : dataAttrSelector;

  const result = [
    `${finalStateSelector},
    ${finalDataAttrSelector} {
      ${styleProperties.join(`
      `)}
    }`,
  ];

  if (transitions.length) {
    const transitionSelector = `[data-interact-key="${escapedKey}"] ${childSelector}`;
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
  const containerConditions = (conditionNames || []).filter(
    (conditionName) =>
      conditions[conditionName]?.type === 'container' && conditions[conditionName].predicate,
  );
  const named = containerConditions.filter((conditionName) =>
    NAMED_CONTAINER_QUERY.test(conditions[conditionName].predicate),
  );
  const unnamed = getFullPredicateByType(
    containerConditions.filter((conditionName) => !named.includes(conditionName)),
    conditions,
    'container',
  );

  return named.reduce(
    (containers, conditionName) => {
      const [, name, query] = conditions[conditionName].predicate.match(NAMED_CONTAINER_QUERY)!;
      return withContainerQuery(containers, name, query);
    },
    (unnamed ? { '': unnamed } : {}) as Record<string, string>,
  );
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
