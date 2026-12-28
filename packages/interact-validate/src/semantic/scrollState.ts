import type { Path, SemanticIssue, AnyEffect, AnyInteraction, AnySequence } from '../types';

// Mirrors `getScrollStateCSSSupport` in @wix/interact: CSS can't select a scroller by its container
// name, so it can't hold the threshold animation for a nonzero offset, and generate() leaves the
// toggled state to the runtime.
export function checkScrollStateNameOnlyOffset(
  path: Path,
  effect: AnyEffect,
  owner?: AnyInteraction,
  sequence?: AnySequence,
): SemanticIssue[] {
  if (!owner || owner.trigger !== 'scrollState' || sequence) return [];
  const { offset, scroller } = owner.params ?? {};
  if (typeof scroller !== 'object' || !scroller.containerName || scroller.scrollerSelector) {
    return [];
  }
  const offsetValue = typeof offset === 'object' ? offset.value : offset;
  if (!offsetValue) return [];
  const isState = !!(effect.transition || effect.transitionProperties);
  if (!isState || (effect.stateAction ?? 'toggle') !== 'toggle') return [];
  return [
    {
      code: 'custom',
      params: { domainCode: 'SCROLL_STATE_NAME_ONLY_OFFSET' },
      path: [...path],
      message:
        "generate() does not render this state: a scroller given only by `containerName` cannot hold the threshold for a nonzero `offset`, so the state applies only once `Interact.create()` runs. Add the scroller's `scrollerSelector` to render it in static CSS.",
      severity: 'info',
    },
  ];
}
