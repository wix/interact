import type {
  AnimationData,
  AnimationDataForScrub,
  AnimationEffectAPI,
  AnimationOptions,
  MouseAnimationFactory,
  MouseAnimationInstance,
  ScrubAnimationOptions,
  TriggerVariant,
  WebAnimationEffectFactory,
} from '../types';
import { CustomAnimation } from '../CustomAnimation';
import { AnimationGroup } from '../AnimationGroup';
import { normalizeKeyframes } from '../utils';
import {
  getElement,
  getElementMotionPart,
  measure,
  mutate,
  mutateAfterMeasure,
  getRanges,
  getProvidedViewSource,
  getProvidedViewOffsets,
  getNamedEffect,
  getEffectsData,
  isNotAScrubTrigger,
} from './common';
import { setViewProgressRanges } from './viewProgressAnimation';

function getWebAnimationEffect(
  preset: AnimationEffectAPI<any> | WebAnimationEffectFactory<any> | null,
  animation: AnimationOptions,
  target: Element | string | null,
  trigger?: Partial<TriggerVariant>,
  options?: Record<string, any>,
): AnimationData[] | MouseAnimationFactory {
  if (preset) {
    // validate duration is a number over 0
    if (isNotAScrubTrigger(trigger)) {
      animation.duration = animation.duration || 1;

      if (options?.reducedMotion) {
        if (animation.iterations === 1 || animation.iterations == undefined) {
          animation = { ...animation, duration: 1 };
        } else {
          return [];
        }
      }
    }

    let domApi;
    if (target instanceof HTMLElement) {
      domApi = { measure: measure(target), mutate: mutate(target) };
    }

    return (preset as AnimationEffectAPI<any>).web
      ? (preset as AnimationEffectAPI<any>).web(animation, domApi, options)
      : (preset as WebAnimationEffectFactory<any>)(animation, domApi, options);
  }

  return [];
}

function getWebAnimation(
  target: Element | string | null,
  animationOptions: AnimationOptions,
  trigger?: Partial<TriggerVariant> & { element?: HTMLElement },
  options?: Record<string, any>,
  ownerDocument?: Document,
): AnimationGroup | MouseAnimationInstance | null {
  const element = typeof target === 'string' ? getElement(target, ownerDocument) : target;

  if (trigger?.trigger === 'pointer-move' && !animationOptions.keyframeEffect) {
    let effectOptions = animationOptions;

    if (animationOptions.customEffect) {
      effectOptions = {
        ...animationOptions,
        namedEffect: { id: '', type: 'CustomMouse' },
      };
    }

    // TODO: need to fix the type here, currently lying about the returned type to be WebAnimationEffectFactory instead of MouseAnimationFactoryCreate
    const mouseAnimationPreset = getNamedEffect(
      effectOptions,
    ) as WebAnimationEffectFactory<'scrub'>;
    const mouseAnimationFactory = getWebAnimationEffect(
      mouseAnimationPreset,
      animationOptions,
      element,
      trigger,
      options,
    ) as MouseAnimationFactory;

    if (typeof mouseAnimationFactory !== 'function') {
      return null;
    }

    return mouseAnimationFactory(element as HTMLElement);
  }

  // get the preset for the given animation options
  const namedEffect = getNamedEffect(animationOptions) as AnimationEffectAPI<any> | null;

  const animationsData = getWebAnimationEffect(
    namedEffect,
    animationOptions,
    element,
    trigger,
    options,
  ) as AnimationData[];

  // Return null if animation data cannot be generated
  if (!animationsData || animationsData.length === 0) {
    return null;
  }

  const data = getEffectsData(animationsData, trigger, animationOptions.effectId);

  let timeline: typeof window.ViewTimeline | undefined;
  const isViewProgress = trigger?.trigger === 'view-progress';
  const providedViewSource = isViewProgress ? getProvidedViewSource(element, trigger) : null;

  // if this is a ScrubAnimation with view-progress trigger and the browser supports the ViewTimeline API
  if (isViewProgress && window.ViewTimeline) {
    // generate the timeline object
    // @ts-expect-error
    timeline = new ViewTimeline({
      subject: providedViewSource || trigger.element || getElement(trigger.componentId!),
    });
  }

  // generate an Animation object for each data object
  const animations: Animation[] = [];

  data.forEach(({ effect, options: effectOptions, id, part }, index) => {
    const effectTarget = part ? getElementMotionPart(element, part) : element;

    const keyframeEffect = new KeyframeEffect(effectTarget || null, [], effectOptions);

    // set the keyframes for the KeyframeEffect after measurements and mutations
    mutateAfterMeasure(() => {
      if ('timing' in effect) {
        keyframeEffect.updateTiming(effect.timing as OptionalEffectTiming);
      }

      // keyframe property names may be authored in camelCase or kebab-case,
      // WAAPI only understands camelCase
      keyframeEffect.setKeyframes(normalizeKeyframes(effect.keyframes));
    });

    const timingOptions =
      isViewProgress && timeline ? { timeline: timeline as AnimationTimeline } : {};
    const animation: Animation | CustomAnimation =
      typeof effect.customEffect === 'function'
        ? (new CustomAnimation(
            effect.customEffect,
            effectTarget || null,
            effectOptions,
            timingOptions,
          ) as Animation)
        : new Animation(keyframeEffect, timingOptions.timeline);

    if (id) {
      animation.id = id;
    }

    animations[index] = animation;

    // if this is a ScrubAnimation with view-progress trigger and the browser supports the ViewTimeline API
    if (isViewProgress) {
      // only called after measurements and mutations, since the ranges of a preset can depend on them
      const getOffsets = () =>
        providedViewSource
          ? getProvidedViewOffsets(effect, animationOptions as ScrubAnimationOptions)
          : (effect as AnimationDataForScrub);

      if (timeline) {
        // set the ranges for the animation after measurements and mutations
        mutateAfterMeasure(() => {
          // An effect with a missing target throws on a CSS-text range, and there is nothing to animate anyway.
          if (effectTarget) {
            const { start, end } = getRanges(getOffsets());
            animations[index] = setViewProgressRanges(animation, start, end);
          }

          animations[index].play();
        });
      } else {
        const { startOffset, endOffset } = animationOptions as ScrubAnimationOptions;

        // set the ranges for the animation after measurements and mutations
        mutateAfterMeasure(() => {
          const offsets = getOffsets();
          const startOffsetToWrite = offsets.startOffset || startOffset;
          const endOffsetToWrite = offsets.endOffset || endOffset;

          Object.assign(animation, {
            start: {
              name: startOffsetToWrite!.name,
              offset: startOffsetToWrite!.offset?.value,
              add: offsets.startOffsetAdd,
            },
            end: {
              name: endOffsetToWrite!.name,
              offset: endOffsetToWrite!.offset?.value,
              add: offsets.endOffsetAdd,
            },
          });
        });
      }
    }
  });

  // layers of the same effect always cover the ones below them, which the browser would remove once they finish
  if (animations.length > 1) {
    animations.forEach((animation) => animation.persist?.());
  }

  // create an AnimationGroup with the generate animations
  return new AnimationGroup(animations, {
    ...animationOptions,
    trigger: { ...(trigger || ({} as Partial<TriggerVariant>)) },
    // make sure the group is ready after all animation targets are measured and mutated
    measured: new Promise((resolve) => mutateAfterMeasure(resolve)),
  });
}

export { getWebAnimation };
