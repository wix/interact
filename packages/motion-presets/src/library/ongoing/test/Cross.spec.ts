import { describe, expect, test } from 'vitest';

import * as Cross from '../Cross';
import type {
  Cross as CrossType,
  EffectEightDirections,
  TimeAnimationOptions,
} from '../../../types';
import { baseMockOptions } from './testUtils';

describe('Cross', () => {
  describe('web function', () => {
    test('default values', () => {
      const mockOptions: TimeAnimationOptions = {
        ...baseMockOptions,
        namedEffect: {} as CrossType,
      };

      const expectedResult = [
        {
          ...baseMockOptions,
          namedEffect: {} as CrossType,
          name: 'motion-cross',
          easing: 'linear',
          duration: 1,
          custom: {
            '--motion-left': '0px',
            '--motion-top': '0px',
            '--motion-width': '100%',
            '--motion-height': '100%',
            '--motion-parent-width': '100vw',
            '--motion-parent-height': '100vh',
          },
          keyframes: [
            {
              offset: 0,
              translate: '0 0',
            },
            {
              easing: 'step-start',
              offset: 0,
              translate: 'calc(var(--motion-parent-width, 100vw) - var(--motion-left, 0px)) 0',
            },
            {
              offset: 0,
              translate: 'calc(var(--motion-left, 0px) * -1 - var(--motion-width, 100%)) 0',
            },
            {
              offset: 1,
              translate: '0 0',
            },
            {
              offset: 1,
              translate: '0 0',
            },
          ],
        },
      ];

      const result = Cross.web(mockOptions);

      expect(result).toMatchObject(expectedResult);
    });

    test('custom duration', () => {
      const mockOptions: TimeAnimationOptions = {
        ...baseMockOptions,
        duration: 1000,
        namedEffect: { iterationDelay: 500 } as CrossType,
      };

      const expectedResult = [
        {
          ...baseMockOptions,
          namedEffect: {} as CrossType,
          name: 'motion-cross',
          easing: 'linear',
          duration: 1500,
          custom: {
            '--motion-left': '0px',
            '--motion-top': '0px',
            '--motion-width': '100%',
            '--motion-height': '100%',
            '--motion-parent-width': '100vw',
            '--motion-parent-height': '100vh',
          },
          keyframes: [
            {
              offset: 0,
              translate: '0 0',
            },
            {
              easing: 'step-start',
              offset: 0,
              translate: 'calc(var(--motion-parent-width, 100vw) - var(--motion-left, 0px)) 0',
            },
            {
              offset: 0,
              translate: 'calc(var(--motion-left, 0px) * -1 - var(--motion-width, 100%)) 0',
            },
            {
              offset: 0.67,
              translate: '0 0',
            },
            {
              offset: 1,
              translate: '0 0',
            },
          ],
        },
      ];

      const result = Cross.web(mockOptions);

      expect(result).toMatchObject(expectedResult);
    });

    test('custom direction - top', () => {
      const mockOptions: TimeAnimationOptions = {
        ...baseMockOptions,
        namedEffect: { direction: 'top' } as CrossType,
      };

      const expectedResult = [
        {
          ...baseMockOptions,
          namedEffect: { direction: 'top' } as CrossType,
          name: 'motion-cross',
          easing: 'linear',
          duration: 1,
          custom: {
            '--motion-left': '0px',
            '--motion-top': '0px',
            '--motion-width': '100%',
            '--motion-height': '100%',
            '--motion-parent-width': '100vw',
            '--motion-parent-height': '100vh',
          },
          keyframes: [
            {
              offset: 0,
              translate: '0 0',
            },
            {
              easing: 'step-start',
              offset: 0,
              translate: '0 calc(var(--motion-top, 0px) * -1 - var(--motion-height, 100%))',
            },
            {
              offset: 0,
              translate: '0 calc(var(--motion-parent-height, 100vh) - var(--motion-top, 0px))',
            },
            {
              offset: 1,
              translate: '0 0',
            },
            {
              offset: 1,
              translate: '0 0',
            },
          ],
        },
      ];

      const result = Cross.web(mockOptions);

      expect(result).toMatchObject(expectedResult);
    });

    test('custom direction - bottom', () => {
      const mockOptions: TimeAnimationOptions = {
        ...baseMockOptions,
        namedEffect: { direction: 'bottom' } as CrossType,
      };

      const expectedResult = [
        {
          ...baseMockOptions,
          namedEffect: { direction: 'bottom' } as CrossType,
          name: 'motion-cross',
          easing: 'linear',
          duration: 1,
          custom: {
            '--motion-left': '0px',
            '--motion-top': '0px',
            '--motion-width': '100%',
            '--motion-height': '100%',
            '--motion-parent-width': '100vw',
            '--motion-parent-height': '100vh',
          },
          keyframes: [
            {
              offset: 0,
              translate: '0 0',
            },
            {
              easing: 'step-start',
              offset: 0,
              translate: '0 calc(var(--motion-parent-height, 100vh) - var(--motion-top, 0px))',
            },
            {
              offset: 0,
              translate: '0 calc(var(--motion-top, 0px) * -1 - var(--motion-height, 100%))',
            },
            {
              offset: 1,
              translate: '0 0',
            },
            {
              offset: 1,
              translate: '0 0',
            },
          ],
        },
      ];

      const result = Cross.web(mockOptions);

      expect(result).toMatchObject(expectedResult);
    });

    test('custom direction - left', () => {
      const mockOptions: TimeAnimationOptions = {
        ...baseMockOptions,
        namedEffect: { direction: 'left' } as CrossType,
      };

      const expectedResult = [
        {
          ...baseMockOptions,
          namedEffect: { direction: 'left' } as CrossType,
          name: 'motion-cross',
          easing: 'linear',
          duration: 1,
          custom: {
            '--motion-left': '0px',
            '--motion-top': '0px',
            '--motion-width': '100%',
            '--motion-height': '100%',
            '--motion-parent-width': '100vw',
            '--motion-parent-height': '100vh',
          },
          keyframes: [
            {
              offset: 0,
              translate: '0 0',
            },
            {
              easing: 'step-start',
              offset: 0,
              translate: 'calc(var(--motion-left, 0px) * -1 - var(--motion-width, 100%)) 0',
            },
            {
              offset: 0,
              translate: 'calc(var(--motion-parent-width, 100vw) - var(--motion-left, 0px)) 0',
            },
            {
              offset: 1,
              translate: '0 0',
            },
            {
              offset: 1,
              translate: '0 0',
            },
          ],
        },
      ];

      const result = Cross.web(mockOptions);

      expect(result).toMatchObject(expectedResult);
    });

    test('custom direction - top-left', () => {
      const mockOptions: TimeAnimationOptions = {
        ...baseMockOptions,
        namedEffect: { direction: 'top-left' } as CrossType,
      };

      const expectedResult = [
        {
          ...baseMockOptions,
          namedEffect: { direction: 'top-left' } as CrossType,
          name: 'motion-cross',
          easing: 'linear',
          duration: 1,
          custom: {
            '--motion-left': '0px',
            '--motion-top': '0px',
            '--motion-width': '100%',
            '--motion-height': '100%',
            '--motion-parent-width': '100vw',
            '--motion-parent-height': '100vh',
          },
          keyframes: [
            {
              offset: 0,
              translate: '0 0',
            },
            {
              easing: 'step-start',
              offset: 0,
              translate:
                'calc(min(calc(calc(var(--motion-left, 0px) * -1 - var(--motion-width, 100%)) * -1), calc(calc(var(--motion-top, 0px) * -1 - var(--motion-height, 100%)) * -1)) * -1) calc(min(calc(calc(var(--motion-left, 0px) * -1 - var(--motion-width, 100%)) * -1), calc(calc(var(--motion-top, 0px) * -1 - var(--motion-height, 100%)) * -1)) * -1)',
            },
            {
              offset: 0,
              translate:
                'calc(min(calc(var(--motion-parent-width, 100vw) - var(--motion-left, 0px)), calc(var(--motion-parent-height, 100vh) - var(--motion-top, 0px))) * 1) calc(min(calc(var(--motion-parent-width, 100vw) - var(--motion-left, 0px)), calc(var(--motion-parent-height, 100vh) - var(--motion-top, 0px))) * 1)',
            },
            {
              offset: 1,
              translate: '0 0',
            },
            {
              offset: 1,
              translate: '0 0',
            },
          ],
        },
      ];

      const result = Cross.web(mockOptions);

      expect(result).toMatchObject(expectedResult);
    });

    test('custom direction - top-right', () => {
      const mockOptions: TimeAnimationOptions = {
        ...baseMockOptions,
        namedEffect: { direction: 'top-right' } as CrossType,
      };

      const expectedResult = [
        {
          ...baseMockOptions,
          namedEffect: { direction: 'top-right' } as CrossType,
          name: 'motion-cross',
          easing: 'linear',
          duration: 1,
          custom: {
            '--motion-left': '0px',
            '--motion-top': '0px',
            '--motion-width': '100%',
            '--motion-height': '100%',
            '--motion-parent-width': '100vw',
            '--motion-parent-height': '100vh',
          },
          keyframes: [
            {
              offset: 0,
              translate: '0 0',
            },
            {
              easing: 'step-start',
              offset: 0,
              translate:
                'calc(min(calc(var(--motion-parent-width, 100vw) - var(--motion-left, 0px)), calc(calc(var(--motion-top, 0px) * -1 - var(--motion-height, 100%)) * -1)) * 1) calc(min(calc(var(--motion-parent-width, 100vw) - var(--motion-left, 0px)), calc(calc(var(--motion-top, 0px) * -1 - var(--motion-height, 100%)) * -1)) * -1)',
            },
            {
              offset: 0,
              translate:
                'calc(min(calc(calc(var(--motion-left, 0px) * -1 - var(--motion-width, 100%)) * -1), calc(var(--motion-parent-height, 100vh) - var(--motion-top, 0px))) * -1) calc(min(calc(calc(var(--motion-left, 0px) * -1 - var(--motion-width, 100%)) * -1), calc(var(--motion-parent-height, 100vh) - var(--motion-top, 0px))) * 1)',
            },
            {
              offset: 1,
              translate: '0 0',
            },
            {
              offset: 1,
              translate: '0 0',
            },
          ],
        },
      ];

      const result = Cross.web(mockOptions);

      expect(result).toMatchObject(expectedResult);
    });

    test('custom direction - bottom-left', () => {
      const mockOptions: TimeAnimationOptions = {
        ...baseMockOptions,
        namedEffect: { direction: 'bottom-left' } as CrossType,
      };

      const expectedResult = [
        {
          ...baseMockOptions,
          namedEffect: { direction: 'bottom-left' } as CrossType,
          name: 'motion-cross',
          easing: 'linear',
          duration: 1,
          custom: {
            '--motion-left': '0px',
            '--motion-top': '0px',
            '--motion-width': '100%',
            '--motion-height': '100%',
            '--motion-parent-width': '100vw',
            '--motion-parent-height': '100vh',
          },
          keyframes: [
            {
              offset: 0,
              translate: '0 0',
            },
            {
              easing: 'step-start',
              offset: 0,
              translate:
                'calc(min(calc(calc(var(--motion-left, 0px) * -1 - var(--motion-width, 100%)) * -1), calc(var(--motion-parent-height, 100vh) - var(--motion-top, 0px))) * -1) calc(min(calc(calc(var(--motion-left, 0px) * -1 - var(--motion-width, 100%)) * -1), calc(var(--motion-parent-height, 100vh) - var(--motion-top, 0px))) * 1)',
            },
            {
              offset: 0,
              translate:
                'calc(min(calc(var(--motion-parent-width, 100vw) - var(--motion-left, 0px)), calc(calc(var(--motion-top, 0px) * -1 - var(--motion-height, 100%)) * -1)) * 1) calc(min(calc(var(--motion-parent-width, 100vw) - var(--motion-left, 0px)), calc(calc(var(--motion-top, 0px) * -1 - var(--motion-height, 100%)) * -1)) * -1)',
            },
            {
              offset: 1,
              translate: '0 0',
            },
            {
              offset: 1,
              translate: '0 0',
            },
          ],
        },
      ];

      const result = Cross.web(mockOptions);

      expect(result).toMatchObject(expectedResult);
    });

    test('custom direction - bottom-right', () => {
      const mockOptions: TimeAnimationOptions = {
        ...baseMockOptions,
        namedEffect: { direction: 'bottom-right' } as CrossType,
      };

      const expectedResult = [
        {
          ...baseMockOptions,
          namedEffect: { direction: 'bottom-right' } as CrossType,
          name: 'motion-cross',
          easing: 'linear',
          duration: 1,
          custom: {
            '--motion-left': '0px',
            '--motion-top': '0px',
            '--motion-width': '100%',
            '--motion-height': '100%',
            '--motion-parent-width': '100vw',
            '--motion-parent-height': '100vh',
          },
          keyframes: [
            {
              offset: 0,
              translate: '0 0',
            },
            {
              easing: 'step-start',
              offset: 0,
              translate:
                'calc(min(calc(var(--motion-parent-width, 100vw) - var(--motion-left, 0px)), calc(var(--motion-parent-height, 100vh) - var(--motion-top, 0px))) * 1) calc(min(calc(var(--motion-parent-width, 100vw) - var(--motion-left, 0px)), calc(var(--motion-parent-height, 100vh) - var(--motion-top, 0px))) * 1)',
            },
            {
              offset: 0,
              translate:
                'calc(min(calc(calc(var(--motion-left, 0px) * -1 - var(--motion-width, 100%)) * -1), calc(calc(var(--motion-top, 0px) * -1 - var(--motion-height, 100%)) * -1)) * -1) calc(min(calc(calc(var(--motion-left, 0px) * -1 - var(--motion-width, 100%)) * -1), calc(calc(var(--motion-top, 0px) * -1 - var(--motion-height, 100%)) * -1)) * -1)',
            },
            {
              offset: 1,
              translate: '0 0',
            },
            {
              offset: 1,
              translate: '0 0',
            },
          ],
        },
      ];

      const result = Cross.web(mockOptions);

      expect(result).toMatchObject(expectedResult);
    });

    test('no duration specified uses default', () => {
      const mockOptions: TimeAnimationOptions = {
        ...baseMockOptions,
        duration: undefined,
        namedEffect: {} as CrossType,
      };

      const expectedResult = [
        {
          ...baseMockOptions,
          namedEffect: {} as CrossType,
          name: 'motion-cross',
          easing: 'linear',
          duration: 1,
          custom: {
            '--motion-left': '0px',
            '--motion-top': '0px',
            '--motion-width': '100%',
            '--motion-height': '100%',
            '--motion-parent-width': '100vw',
            '--motion-parent-height': '100vh',
          },
        },
      ];

      const result = Cross.web(mockOptions);

      expect(result).toMatchObject(expectedResult);
    });

    test('equal duration and delay', () => {
      const mockOptions: TimeAnimationOptions = {
        ...baseMockOptions,
        duration: 1000,
        namedEffect: { iterationDelay: 1000 } as CrossType,
      };

      const expectedResult = [
        {
          ...baseMockOptions,
          namedEffect: {} as CrossType,
          name: 'motion-cross',
          easing: 'linear',
          duration: 2000,
          custom: {
            '--motion-left': '0px',
            '--motion-top': '0px',
            '--motion-width': '100%',
            '--motion-height': '100%',
            '--motion-parent-width': '100vw',
            '--motion-parent-height': '100vh',
          },
          keyframes: [
            {
              offset: 0,
              translate: '0 0',
            },
            {
              easing: 'step-start',
              offset: 0,
              translate: 'calc(var(--motion-parent-width, 100vw) - var(--motion-left, 0px)) 0',
            },
            {
              offset: 0,
              translate: 'calc(var(--motion-left, 0px) * -1 - var(--motion-width, 100%)) 0',
            },
            {
              offset: 0.5,
              translate: '0 0',
            },
            {
              offset: 1,
              translate: '0 0',
            },
          ],
        },
      ];

      const result = Cross.web(mockOptions);

      expect(result).toMatchObject(expectedResult);
    });

    test('delay longer than duration', () => {
      const mockOptions: TimeAnimationOptions = {
        ...baseMockOptions,
        duration: 500,
        namedEffect: { iterationDelay: 1500 } as CrossType,
      };

      const expectedResult = [
        {
          ...baseMockOptions,
          namedEffect: {} as CrossType,
          name: 'motion-cross',
          easing: 'linear',
          duration: 2000,
          custom: {
            '--motion-left': '0px',
            '--motion-top': '0px',
            '--motion-width': '100%',
            '--motion-height': '100%',
            '--motion-parent-width': '100vw',
            '--motion-parent-height': '100vh',
          },
          keyframes: [
            {
              offset: 0,
              translate: '0 0',
            },
            {
              easing: 'step-start',
              offset: 0,
              translate: 'calc(var(--motion-parent-width, 100vw) - var(--motion-left, 0px)) 0',
            },
            {
              offset: 0,
              translate: 'calc(var(--motion-left, 0px) * -1 - var(--motion-width, 100%)) 0',
            },
            {
              offset: 0.25,
              translate: '0 0',
            },
            {
              offset: 1,
              translate: '0 0',
            },
          ],
        },
      ];

      const result = Cross.web(mockOptions);

      expect(result).toMatchObject(expectedResult);
    });
  });

  describe('target outside its parent in the direction it moves', () => {
    const offsetsWhenOutside = (
      direction: EffectEightDirections,
      position: { left?: number; top?: number },
    ) => {
      const parent = document.createElement('div');
      const target = document.createElement('div');
      parent.appendChild(target);
      Object.defineProperties(parent, {
        offsetWidth: { value: 1000 },
        offsetHeight: { value: 800 },
      });
      Object.defineProperties(target, {
        offsetParent: { value: parent },
        offsetLeft: { value: position.left ?? 0 },
        offsetTop: { value: position.top ?? 0 },
        offsetWidth: { value: 200 },
        offsetHeight: { value: 50 },
      });

      const [effect] = Cross.web(
        {
          ...baseMockOptions,
          duration: 1000,
          namedEffect: { type: 'Cross', direction, iterationDelay: 1000 } as CrossType,
        },
        { measure: (fn) => fn(target), mutate: (fn) => fn(target) },
      );

      return (effect.keyframes as Keyframe[]).map((keyframe) => keyframe.offset);
    };

    test.each<[EffectEightDirections, { left?: number; top?: number }]>([
      ['left', { left: -500 }],
      ['right', { left: 1100 }],
      ['top', { top: -300 }],
      ['bottom', { top: 900 }],
      ['bottom-right', { left: -500, top: 100 }],
      ['bottom-left', { left: 1100, top: 100 }],
      ['top-right', { left: 1100, top: 100 }],
      ['top-left', { left: 1100, top: 100 }],
    ])('%s exits at offset 0 when it is already past its exit edge', (direction, position) => {
      expect(offsetsWhenOutside(direction, position)).toEqual([0, 0, 0, 0.5, 1]);
    });

    test.each<[EffectEightDirections, { left?: number; top?: number }]>([
      ['right', { left: -500 }],
      ['left', { left: 1100 }],
      ['bottom', { top: -300 }],
      ['top', { top: 900 }],
    ])(
      '%s exits at the end of the active duration when it is behind its entry edge',
      (direction, position) => {
        expect(offsetsWhenOutside(direction, position)).toEqual([0, 0.5, 0.5, 0.5, 1]);
      },
    );
  });

  describe('target without an offsetParent', () => {
    const measureWithoutParent = (rendered: boolean) => {
      const target = document.createElement('div');
      document.body.appendChild(target);
      Object.defineProperties(target, {
        offsetParent: { value: null },
        offsetLeft: { value: 100 },
        offsetTop: { value: 50 },
        offsetWidth: { value: 200 },
        offsetHeight: { value: 100 },
        getClientRects: { value: () => (rendered ? [{}] : []) },
      });
      Object.defineProperties(document.documentElement, {
        clientWidth: { value: 1200, configurable: true },
        clientHeight: { value: 800, configurable: true },
      });

      const [effect] = Cross.web(
        {
          ...baseMockOptions,
          duration: 1000,
          namedEffect: { type: 'Cross', direction: 'right' } as CrossType,
        },
        { measure: (fn) => fn(target), mutate: (fn) => fn(target) },
      );
      target.remove();

      return {
        offsets: (effect.keyframes as Keyframe[]).map((keyframe) => keyframe.offset),
        parentWidth: target.style.getPropertyValue('--motion-parent-width'),
        parentHeight: target.style.getPropertyValue('--motion-parent-height'),
      };
    };

    test('a fixed target crosses the viewport', () => {
      const { offsets, parentWidth, parentHeight } = measureWithoutParent(true);

      expect(parentWidth).toBe('1200px');
      expect(parentHeight).toBe('800px');
      // (viewport width - left) / (viewport width + width) = 1100 / 1400
      expect(offsets[1]).toBeCloseTo(1100 / 1400);
    });

    test('a hidden target measures a 0 parent', () => {
      const { offsets, parentWidth, parentHeight } = measureWithoutParent(false);

      expect(parentWidth).toBe('0px');
      expect(parentHeight).toBe('0px');
      expect(offsets).toEqual([0, 0, 0, 1, 1]);
    });
  });
});
