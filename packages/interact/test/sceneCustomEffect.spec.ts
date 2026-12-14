import { afterEach, describe, expect, it, vi } from 'vitest';
import { effectToAnimationOptions } from '../src/handlers/utilities';
import { SCENE_EVENT } from '../src';
import type { SceneEventDetail, ScrubEffect, TimeEffect } from '../src';

const resolveCustomEffect = (effect: TimeEffect | ScrubEffect, axis?: 'x' | 'y') =>
  effectToAnimationOptions(effect, axis).customEffect as (
    element: Element | null,
    progress: number | { x: number; y: number } | null,
  ) => void;

const listen = () => {
  const details: SceneEventDetail[] = [];
  const listener = (event: Event) => details.push((event as CustomEvent<SceneEventDetail>).detail);
  document.addEventListener(SCENE_EVENT, listener);
  return { details, stop: () => document.removeEventListener(SCENE_EVENT, listener) };
};

describe('scene customEffect values', () => {
  let stop = () => {};

  afterEach(() => {
    stop();
    document.body.innerHTML = '';
  });

  it('turns customEffect values into a callback that sends them to the scene', () => {
    const listener = listen();
    stop = listener.stop;
    const element = document.body.appendChild(document.createElement('div'));
    const customEffect = resolveCustomEffect({
      sceneId: 'swirl',
      duration: 1000,
      customEffect: { time: [0, 10] },
    } as TimeEffect);

    customEffect(element, 0.5);

    expect(listener.details).toEqual([{ sceneId: 'swirl', values: { time: 5 } }]);
  });

  it('interpolates evenly spaced stops and holds single values', () => {
    const listener = listen();
    stop = listener.stop;
    const element = document.body.appendChild(document.createElement('div'));
    const customEffect = resolveCustomEffect({
      sceneId: 'swirl',
      rangeStart: { name: 'cover' },
      rangeEnd: { name: 'cover' },
      customEffect: { position: [-10, 10], strength: [0, 1, 0], hue: [120] },
    } as ScrubEffect);

    [0, 0.25, 0.75, 1].forEach((progress) => customEffect(element, progress));

    expect(listener.details.map(({ values }) => values)).toEqual([
      { position: -10, strength: 0, hue: 120 },
      { position: -5, strength: 0.5, hue: 120 },
      { position: 5, strength: 0.5, hue: 120 },
      { position: 10, strength: 0, hue: 120 },
    ]);
  });

  it('dispatches on the effect target so the event bubbles from it', () => {
    const element = document.body.appendChild(document.createElement('div'));
    const onTarget = vi.fn();
    element.addEventListener(SCENE_EVENT, onTarget);
    const customEffect = resolveCustomEffect({
      sceneId: 'swirl',
      duration: 1000,
      customEffect: { time: [0, 1] },
    } as TimeEffect);

    customEffect(element, 1);

    expect(onTarget).toHaveBeenCalledTimes(1);
    expect(onTarget.mock.calls[0][0].bubbles).toBe(true);
  });

  it('sends nothing when the animation is canceled or has no target', () => {
    const listener = listen();
    stop = listener.stop;
    const element = document.body.appendChild(document.createElement('div'));
    const customEffect = resolveCustomEffect({
      sceneId: 'swirl',
      duration: 1000,
      customEffect: { time: [0, 1] },
    } as TimeEffect);

    customEffect(element, null);
    customEffect(null, 0.5);

    expect(listener.details).toEqual([]);
  });

  it('leaves function customEffects as they are', () => {
    const fn = vi.fn();
    const options = effectToAnimationOptions({ duration: 1000, customEffect: fn } as TimeEffect);

    expect(options.customEffect).toBe(fn);
  });

  describe('with pointer progress', () => {
    const pointer = { x: 0.25, y: 0.75 };

    it('reads flat values from the pointer axis', () => {
      const listener = listen();
      stop = listener.stop;
      const element = document.body.appendChild(document.createElement('div'));
      const effect = { sceneId: 'orb', customEffect: { rotation: [0, 360] } } as ScrubEffect;

      resolveCustomEffect(effect, 'x')(element, pointer);
      resolveCustomEffect(effect, 'y')(element, pointer);

      expect(listener.details.map(({ values }) => values)).toEqual([
        { rotation: 90 },
        { rotation: 270 },
      ]);
    });

    it('reads values grouped by axis from both axes', () => {
      const listener = listen();
      stop = listener.stop;
      const element = document.body.appendChild(document.createElement('div'));
      const customEffect = resolveCustomEffect(
        {
          sceneId: 'orb',
          customEffect: { x: { tiltY: [-20, 20] }, y: { tiltX: [20, -20], glow: [0, 1, 0] } },
        } as ScrubEffect,
        'y',
      );

      customEffect(element, pointer);

      expect(listener.details).toEqual([
        { sceneId: 'orb', values: { tiltY: -10, tiltX: -10, glow: 0.5 } },
      ]);
    });

    it('reads a single axis group alone', () => {
      const listener = listen();
      stop = listener.stop;
      const element = document.body.appendChild(document.createElement('div'));

      resolveCustomEffect({
        sceneId: 'orb',
        customEffect: { x: { pan: [0, 100] } },
      } as ScrubEffect)(element, pointer);

      expect(listener.details[0].values).toEqual({ pan: 25 });
    });
  });
});
