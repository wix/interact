import type {
  TimeEffect,
  ScrubEffect,
  RangeOffset,
  HandlerObject,
  HandlerObjectMap,
  AnimationOptions,
  CustomEffectValues,
  EffectBase,
  SceneEventDetail,
} from '../types';

const DEFAULT_RANGE_VALUES = {
  rangeStart: { name: 'cover' as const, offset: { value: 0, unit: 'percentage' as const } },
  rangeEnd: { name: 'cover' as const, offset: { value: 100, unit: 'percentage' as const } },
};

function resolveRangeOffsets(
  rangeStart: RangeOffset | undefined,
  rangeEnd: RangeOffset | undefined,
): { startOffset: RangeOffset; endOffset: RangeOffset } {
  const startName = rangeStart?.name ?? DEFAULT_RANGE_VALUES.rangeStart.name;
  const endName = rangeEnd?.name ?? rangeStart?.name ?? DEFAULT_RANGE_VALUES.rangeEnd.name;

  const startOffset: RangeOffset = {
    name: startName,
    offset: rangeStart?.offset || DEFAULT_RANGE_VALUES.rangeStart.offset,
  };

  const endOffset: RangeOffset = {
    name: endName,
    offset: rangeEnd?.offset || DEFAULT_RANGE_VALUES.rangeEnd.offset,
  };

  return { startOffset, endOffset };
}

export const SCENE_EVENT = 'interact:scene';

function interpolate(stops: number[], progress: number) {
  if (stops.length === 1) {
    return stops[0];
  }
  const position = progress * (stops.length - 1);
  const index = Math.min(Math.floor(position), stops.length - 2);
  return stops[index] + (stops[index + 1] - stops[index]) * (position - index);
}

function toSceneCustomEffect(sceneId: string | undefined, values: CustomEffectValues) {
  const entries = Object.entries(values);

  return (element: Element | null, progress: number | null) => {
    if (!element || progress === null) {
      return;
    }
    const detail: SceneEventDetail = {
      sceneId,
      values: Object.fromEntries(
        entries.map(([name, stops]) => [name, interpolate(stops, progress)]),
      ),
    };
    element.dispatchEvent(new CustomEvent(SCENE_EVENT, { bubbles: true, composed: true, detail }));
  };
}

export function effectToAnimationOptions(effect: TimeEffect | ScrubEffect) {
  if ('customEffect' in effect && typeof effect.customEffect === 'object') {
    effect = {
      ...effect,
      customEffect: toSceneCustomEffect(
        (effect as EffectBase).sceneId,
        effect.customEffect as CustomEffectValues,
      ),
    };
  }

  if ('keyframeEffect' in effect && !effect.keyframeEffect.name && 'effectId' in effect) {
    effect.keyframeEffect.name = effect.effectId as string;
  }

  if ('duration' in effect) {
    return {
      id: '',
      ...effect,
    } as AnimationOptions<'time'>;
  }

  const { rangeStart, rangeEnd, ...rest } = effect;
  const { startOffset, endOffset } = resolveRangeOffsets(rangeStart, rangeEnd);

  return {
    id: '',
    startOffset,
    endOffset,
    ...rest,
  } as AnimationOptions<'scrub'>;
}

export function addHandlerToMap(
  handlersMap: HandlerObjectMap,
  element: HTMLElement,
  handlerObj: HandlerObject,
) {
  let handlers = handlersMap.get(element);

  if (!handlers) {
    handlers = new Set();
    handlersMap.set(element, handlers);
  }

  handlers.add(handlerObj);
}

export function removeElementFromHandlerMap(handlerMap: HandlerObjectMap, element: HTMLElement) {
  const handlers = handlerMap.get(element);

  handlers?.forEach((handlerObj) => {
    const { source, target, cleanup } = handlerObj;
    cleanup();

    const otherKey = source === element ? target : source;
    const otherHandlers = handlerMap.get(otherKey);
    otherHandlers?.delete(handlerObj);
  });

  handlerMap.delete(element);
}
