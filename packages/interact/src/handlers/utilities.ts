import type {
  TimeEffect,
  ScrubEffect,
  RangeOffset,
  HandlerObject,
  HandlerObjectMap,
  AnimationOptions,
  CustomEffectStops,
  CustomEffectValues,
  EffectBase,
  SceneEventDetail,
  PointerMoveAxis,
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

type PointerProgress = { x: number; y: number };

const interpolateAll = (stops: CustomEffectStops, progress: number) =>
  Object.fromEntries(
    Object.entries(stops).map(([name, values]) => [name, interpolate(values, progress)]),
  );

const isAxisGrouped = (
  values: CustomEffectValues,
): values is { x?: CustomEffectStops; y?: CustomEffectStops } =>
  Object.values(values).some((value) => !Array.isArray(value));

function toSceneCustomEffect(
  sceneId: string | undefined,
  values: CustomEffectValues,
  axis: PointerMoveAxis = 'y',
) {
  const resolve = (progress: number | PointerProgress) => {
    if (typeof progress === 'number') {
      return interpolateAll(values as CustomEffectStops, progress);
    }
    if (isAxisGrouped(values)) {
      return {
        ...interpolateAll(values.x ?? {}, progress.x),
        ...interpolateAll(values.y ?? {}, progress.y),
      };
    }
    return interpolateAll(values, progress[axis]);
  };

  return (element: Element | null, progress: number | PointerProgress | null) => {
    if (!element || progress === null) {
      return;
    }
    const detail: SceneEventDetail = { sceneId, values: resolve(progress) };
    element.dispatchEvent(new CustomEvent(SCENE_EVENT, { bubbles: true, composed: true, detail }));
  };
}

export function effectToAnimationOptions(
  effect: TimeEffect | ScrubEffect,
  pointerAxis?: PointerMoveAxis,
) {
  if ('customEffect' in effect && typeof effect.customEffect === 'object') {
    effect = {
      ...effect,
      customEffect: toSceneCustomEffect(
        (effect as EffectBase).sceneId,
        effect.customEffect as CustomEffectValues,
        pointerAxis,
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
