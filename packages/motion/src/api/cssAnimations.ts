import type {
  AnimationData,
  AnimationDataForScrub,
  AnimationEffectAPI,
  AnimationOptions,
  ScrubAnimationOptions,
  SequenceOptions,
  TriggerVariant,
} from '../types';
import { escapeCSSIdentifier, getJsEasingInCSS, normalizeKeyframes } from '../utils';
import {
  getEffectsData,
  getRanges,
  getProvidedViewOffsets,
  getNamedEffect,
  isNotAScrubTrigger,
} from './common';

function getAnimationAsCSS(
  data: {
    effect: AnimationData;
    options: KeyframeEffectOptions;
    id: string | undefined;
    part: string | undefined;
  },
  isRunning?: boolean,
  sequenceOptions?: SequenceOptions,
) {
  const { duration, delay, iterations = 1, fill, easing = 'linear', direction } = data.options;
  // names and ids are written into CSS text, so characters like `@` must be escaped
  const animationName = data.effect.name && escapeCSSIdentifier(data.effect.name);
  const isAutoDuration = duration === 'auto';

  const { sequenceId, delay: seqDelay, offset, offsetEasing = 'linear' } = sequenceOptions || {};
  let delayStr = `${delay ?? 0}ms`;

  if (sequenceId && typeof offsetEasing === 'string') {
    const calcEasing = getJsEasingInCSS(offsetEasing);

    if (calcEasing) {
      const baseDelay = (delay ?? 0) + (seqDelay ?? 0);

      if (offset) {
        // `Sequence` sets these properties with the raw id; the escaped id names the same property
        const id = escapeCSSIdentifier(sequenceId);
        const easing = calcEasing(`(var(--motion-${id}-index, 0) / var(--motion-${id}-last, 1))`);
        const stagger = `(${baseDelay} + ${easing} * ${offset} * var(--motion-${id}-last, 1))`;
        delayStr = `calc(${stagger} * 1ms)`;
      } else {
        delayStr = `${baseDelay}ms`;
      }
    }
  }

  return `${animationName} ${isAutoDuration ? 'auto' : `${duration}ms`}${
    isAutoDuration ? ' ' : ` ${delayStr} `
  }${easing}${fill && fill !== 'none' ? ` ${fill}` : ''} ${
    !iterations || iterations === Infinity ? 'infinite' : iterations
  }${direction === 'normal' ? '' : ` ${direction}`} ${isRunning ? '' : 'paused'}`;
}

function getCSSAnimationEffect(
  preset: AnimationEffectAPI<any> | null,
  animation: AnimationOptions,
  trigger?: Partial<TriggerVariant>,
): AnimationData[] {
  if (preset?.style) {
    // validate duration is a number over 0
    if (isNotAScrubTrigger(trigger)) {
      animation.duration = animation.duration || 1;
    }

    return preset.style(animation);
  }

  return [];
}

function getCSSAnimation(
  _: string | null,
  animationOptions: AnimationOptions,
  trigger?: TriggerVariant,
  sequenceOptions?: SequenceOptions,
) {
  // get the preset for the given animation options
  const namedEffect = getNamedEffect(animationOptions) as AnimationEffectAPI<any> | null;

  const animationsData = getCSSAnimationEffect(namedEffect, animationOptions);
  const data = getEffectsData(animationsData, trigger, animationOptions.effectId, true);
  const isViewProgress = trigger?.trigger === 'view-progress';

  const getRangeText = (effect: AnimationDataForScrub) => {
    const { start, end } = getRanges(effect);
    return `${start} ${end}`;
  };

  return data.map((item, index) => {
    const effect = item.effect as AnimationDataForScrub;

    return {
      part: item.part,
      animation: getAnimationAsCSS(item, isViewProgress, sequenceOptions),
      composition: item.options.composite,
      custom: item.effect.custom,
      name: item.effect.name,
      keyframes: normalizeKeyframes(item.effect.keyframes),
      id: item.id && `${item.id}-${index + 1}`,
      animationTimeline: isViewProgress ? `--${trigger?.id}` : '',
      animationRange: isViewProgress ? getRangeText(effect) : '',
      // replaces `animationRange` when the target's container provides its view source
      providedViewRange: isViewProgress
        ? getRangeText(getProvidedViewOffsets(effect, animationOptions as ScrubAnimationOptions))
        : '',
    };
  });
}

export { getCSSAnimation, getCSSAnimationEffect, getAnimationAsCSS };
