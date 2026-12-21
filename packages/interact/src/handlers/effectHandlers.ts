import { getAnimation } from '@wix/motion';
import type { AnimationGroup } from '@wix/motion';
import type {
  TimeEffect,
  StateEffect,
  EffectBase,
  IInteractionController,
  EventTriggerConfigEnterLeave,
  TimeEffectHandler,
} from '../types';
import { effectToAnimationOptions } from './utilities';
import fastdom from 'fastdom';

export function createTimeEffectHandler(
  element: HTMLElement,
  effect: TimeEffect & EffectBase,
  selectorCondition?: string,
  enterLeave?: EventTriggerConfigEnterLeave,
  preCreatedAnimation?: AnimationGroup,
): TimeEffectHandler | null {
  const animation =
    preCreatedAnimation ||
    (getAnimation(element, effectToAnimationOptions(effect)) as AnimationGroup | null);

  if (!animation) {
    return null;
  }

  let initialPlay = true;
  let isActive = false;
  const type = effect.triggerType || 'alternate';

  const handler = (event: Event) => {
    const isToggle = !enterLeave;
    const isEnter = enterLeave?.enter?.includes(event.type);
    const isLeave = enterLeave?.leave?.includes(event.type);
    const wasActive = isActive;

    if (isLeave) isActive = false;

    if (selectorCondition && !element.matches(selectorCondition)) return;

    // Pointer and focus can overlap: clicking a hovered element also focuses it. The first enter activates
    // the effect and the first leave ends it, so the other input's enter or leave must not replay or reverse it.
    // 'once' plays once per input method and has no leave, so it is exempt.
    if (type !== 'once' && ((isEnter && wasActive) || (isLeave && !wasActive))) return;

    if (isEnter) isActive = true;

    if (isEnter || isToggle) {
      if (type === 'alternate' || type === 'state') {
        if (initialPlay) {
          initialPlay = false;
          animation.play();
        } else if (type === 'alternate') {
          animation.reverse();
        } else if (type === 'state') {
          if (animation.playState === 'running') {
            animation.pause();
          } else if (animation.playState !== 'finished') {
            animation.play();
          }
        }
      } else {
        animation.progress(0);
        delete element.dataset.interactEnter;
        if (animation.isCSS) {
          const setEnterDone = () => {
            fastdom.mutate(() => {
              element.dataset.interactEnter = 'done';
            });
          };

          animation.onFinish(setEnterDone);
          animation.onAbort(setEnterDone);
        }
        animation.play();
      }
      return;
    }

    if (isLeave) {
      if (type === 'alternate') {
        animation.reverse();
      } else if (type === 'repeat') {
        animation.cancel();
        fastdom.mutate(() => {
          delete element.dataset.interactEnter;
        });
      } else if (type === 'state' && animation.playState === 'running') {
        animation.pause();
      }
    }
  };

  return {
    handler,
    cleanup: () => animation.cancel(),
  };
}

/**
 * The item of `root`'s list that holds `element`, or is `element` itself: a state toggled from the list is
 * written on it. The list is the first `listContainer` in `root`, as targets are resolved.
 */
export function listItemOf(
  element: HTMLElement,
  root: HTMLElement,
  listContainer: string,
  listItemSelector?: string,
): HTMLElement | null {
  const container = root.querySelector(listContainer);
  let node: HTMLElement | null = element;
  while (node && node.parentElement !== container) {
    node = node.parentElement;
  }
  return node && (!listItemSelector || node.matches(listItemSelector)) ? node : null;
}

export function createTransitionHandler(
  element: HTMLElement,
  targetController: IInteractionController,
  {
    effectId,
    listContainer,
    listItemSelector,
    stateAction,
  }: StateEffect & EffectBase & { effectId: string },
  selectorCondition?: string,
  enterLeave?: EventTriggerConfigEnterLeave,
): (event: Event) => void {
  const shouldSetStateOnElement = !!listContainer;
  const action = stateAction ?? 'toggle';
  const isToggle = action === 'toggle';

  return (event: Event) => {
    if (selectorCondition && !element.matches(selectorCondition)) return;

    const item: HTMLElement | null | undefined = shouldSetStateOnElement
      ? listItemOf(element, targetController.element, listContainer, listItemSelector)
      : undefined; // undefined when no listContainer so controller delegates to element.toggleEffect
    const isToggleMode = !enterLeave;
    const isEnter = enterLeave?.enter?.includes(event.type);
    const isLeave = enterLeave?.leave?.includes(event.type);

    if (isToggleMode) {
      targetController.toggleEffect(effectId, action, item);
    } else {
      if (isEnter) {
        targetController.toggleEffect(effectId, isToggle ? 'add' : action, item);
      }
      if (isLeave && isToggle) {
        targetController.toggleEffect(effectId, 'remove', item);
      }
    }
  };
}
