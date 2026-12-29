import type { Path, SemanticIssue, AnyEffect, AnyInteraction, AnySequence } from '../types';
import { RETRIGGER_TYPES, SCRUB_TRIGGERS } from '../types';

function isKeyframeEffect(effect: AnyEffect): boolean {
  return !!(effect.namedEffect || effect.keyframeEffect);
}

function isTimeEffect(effect: AnyEffect): boolean {
  return (
    isKeyframeEffect(effect) || (effect as { customEffect?: unknown }).customEffect !== undefined
  );
}

// a scrollState time effect outside a sequence defaults to 'alternate'
function getTriggerType(
  effect: AnyEffect,
  owner?: AnyInteraction,
  sequence?: AnySequence,
): string | undefined {
  if (effect.triggerType !== undefined) return effect.triggerType;
  return owner?.trigger === 'scrollState' && !sequence && isTimeEffect(effect)
    ? 'alternate'
    : undefined;
}

// recommended fill for scrubbed, toggling, and viewEnter entrance effects
export function checkRecommendedFill(
  path: Path,
  effect: AnyEffect,
  owner?: AnyInteraction,
  sequence?: AnySequence,
): SemanticIssue[] {
  if (effect.fill === 'both') return [];
  const isScrubbed = !!owner?.trigger && SCRUB_TRIGGERS.includes(owner.trigger);
  const triggerType = getTriggerType(effect, owner, sequence);
  const isToggling = triggerType !== undefined && RETRIGGER_TYPES.includes(triggerType);

  if (isScrubbed || isToggling) {
    const reason = isScrubbed
      ? `${owner?.trigger} (scrubbed) effects`
      : `triggerType '${triggerType}' effects`;
    return [
      {
        code: 'custom',
        params: { domainCode: 'RECOMMENDED_FILL_BOTH' },
        path: [...path, 'fill'],
        message: `Include \`fill: 'both'\` for ${reason} so the effect stays applied and is not garbage-collected.`,
        severity: 'info',
      },
    ];
  }

  if (!owner || owner.trigger !== 'viewEnter') return [];
  if ((triggerType ?? 'once') !== 'once') return [];
  if (!isKeyframeEffect(effect)) return [];
  if (effect.fill === 'backwards' || effect.fill === 'both') return [];

  return [
    {
      code: 'custom',
      params: { domainCode: 'RECOMMENDED_FILL_BACKWARDS' },
      path: [...path, 'fill'],
      message: `Include \`fill: 'backwards'\` (or \`'both'\` when the final keyframe must persist) so the starting keyframe applies before the animation starts on a target without FOUC hiding rules.`,
      severity: 'info',
    },
  ];
}
