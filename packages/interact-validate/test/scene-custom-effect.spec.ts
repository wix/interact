import { describe, expect, it } from 'vitest';
import { Interact } from '@wix/interact';
import { validateInteractConfig } from '../src';

// `$canvas` is registered (without a value schema) so it is not reported as PLUGIN_NOT_REGISTERED.
Interact.use('canvas', () => {});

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

  describe('with pointerMove', () => {
    const pointerConfig = (customEffect: unknown, axis?: 'x' | 'y') => ({
      interactions: [
        {
          key: 'orb',
          trigger: 'pointerMove',
          params: axis ? { axis } : {},
          $canvas: { sceneId: 'orb', effect: 'ripple' },
          effects: [{ sceneId: 'orb', customEffect }],
        },
      ],
    });
    const codes = (config: unknown) =>
      validateInteractConfig(config).errors.map(({ code }) => code);

    it('accepts flat values following params.axis', () => {
      const result = validateInteractConfig(pointerConfig({ rotation: [0, 360] }, 'x'));

      expect(result.valid).toBe(true);
      expect(codes(pointerConfig({ rotation: [0, 360] }, 'x'))).not.toContain(
        'POINTER_AXIS_IGNORED',
      );
    });

    it('accepts values grouped by axis', () => {
      const result = validateInteractConfig(
        pointerConfig({ x: { tiltY: [-20, 20] }, y: { tiltX: [20, -20] } }),
      );

      expect(result.valid).toBe(true);
    });

    it('warns that params.axis is ignored for values grouped by axis', () => {
      expect(codes(pointerConfig({ x: { tiltY: [-20, 20] } }, 'x'))).toContain(
        'POINTER_AXIS_IGNORED',
      );
    });

    it('rejects axis groups other than x and y', () => {
      expect(validateInteractConfig(pointerConfig({ z: { depth: [0, 1] } })).valid).toBe(false);
    });
  });
});
