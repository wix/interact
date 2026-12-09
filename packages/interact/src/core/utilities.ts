import type { Interaction, ElementIdentifier, TimeAnimationTriggerType } from '../types';

export function _processKeysForInterpolation(key: string) {
  return [...key.matchAll(/\[([^\]]+)]/g)].map(([_, _instanceKey]) => _instanceKey);
}

// TODO: currently only supports simple one-to-one mapping, e.g. item[0] -> item[0], item[1] -> item[1]
export function getInterpolatedKey(template: string, key: string) {
  const keys = _processKeysForInterpolation(key);
  let index = 0;
  return keys.length
    ? template.replace(/\[]/g, () => {
        const k = keys[index++];
        return k !== undefined ? `[${k}]` : '[]';
      })
    : template;
}

/**
 * The keys of connected elements that fit a key whose list segments (`[]`) are still open, e.g.
 * `list/[]/button` fits `list/[a]/button` and `list/[b]/button`.
 */
export function getKeysMatchingTemplate(template: string, keys: Iterable<string>): string[] {
  const pattern = new RegExp(`^${template.split('[]').map(escapeRegExp).join('\\[[-\\w]+\\]')}$`);
  return [...keys].filter((key) => pattern.test(key));
}

function escapeRegExp(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function shouldUseInitial(
  interaction: Interaction,
  effect: ElementIdentifier & { triggerType: TimeAnimationTriggerType },
) {
  return (
    interaction.trigger === 'viewEnter' &&
    effect.triggerType === 'once' &&
    getElementHash(interaction) === getElementHash(effect)
  );
}

export function getElementHash(elementIdentifier: ElementIdentifier): string {
  const { key, listContainer, listItemSelector, selector } = elementIdentifier;
  return `${key}\0${listContainer || ''}\0${listItemSelector || ''}\0${selector || ''}`;
}
