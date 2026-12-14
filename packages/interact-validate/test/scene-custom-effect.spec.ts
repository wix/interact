import { describe, expect, it } from 'vitest';
import { validateInteractConfig } from '../src';

const withEffects = (effects: Record<string, unknown>) => ({
  effects,
  interactions: [
    {
      key: 'media',
      trigger: 'viewEnter',
      $canvas: { sceneId: 'swirl', effect: 'ripple' },
      effects: [{ effectId: 'clock', selector: '.media', triggerType: 'state' }],
    },
    { key: 'runway', trigger: 'viewProgress', effects: [{ effectId: 'ripples' }] },
  ],
});

describe('scene customEffect values', () => {
  it('accepts customEffect values bound to a scene', () => {
    const result = validateInteractConfig(
      withEffects({
        clock: {
          sceneId: 'swirl',
          duration: 600000,
          easing: 'linear',
          fill: 'both',
          customEffect: { time: [0, 600] },
        },
        ripples: {
          sceneId: 'swirl',
          rangeStart: { name: 'contain' },
          rangeEnd: { name: 'contain' },
          fill: 'both',
          customEffect: { position: [-10, 10], strength: [0, 1, 0], hue: [120] },
        },
      }),
    );

    expect(result.errors).toEqual([]);
    expect(result.valid).toBe(true);
  });

  it.each([
    ['an empty stops list', { time: [] }],
    ['non-numeric stops', { time: ['0', '1'] }],
    ['a bare number', { time: 1 }],
  ])('rejects customEffect values with %s', (_, customEffect) => {
    const result = validateInteractConfig(
      withEffects({
        clock: { sceneId: 'swirl', duration: 1000, customEffect },
        ripples: { sceneId: 'swirl', customEffect: { position: [0, 1] } },
      }),
    );

    expect(result.valid).toBe(false);
  });

  it('rejects a non-string sceneId', () => {
    const result = validateInteractConfig(
      withEffects({
        clock: { sceneId: 3, duration: 1000, customEffect: { time: [0, 1] } },
        ripples: { sceneId: 'swirl', customEffect: { position: [0, 1] } },
      }),
    );

    expect(result.valid).toBe(false);
  });
});
