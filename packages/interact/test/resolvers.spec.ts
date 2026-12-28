import { describe, expect, it } from 'vitest';
import { resolveEffectForCSS, resolveSequenceForCSS } from '../src/core/resolvers';
import type { TriggerType, Effect, EffectRef } from '../src/types';

const EMPTY_CONFIG = {
  effects: {},
  interactions: [],
};
const BASE_INTERACTION = {
  key: 'interactionKey',
  trigger: 'viewEnter' as const,
};
const BASE_CONDITION = {
  type: 'media' as const,
  predicate: '(min-width: 100px)',
};
const BASE_SEQUENCE = { effects: [{}] };

describe('css resolvers', () => {
  describe('effect', () => {
    describe('key', () => {
      it('should use effect key if exists', () => {
        const result = resolveEffectForCSS({ key: 'effectKey' }, BASE_INTERACTION, EMPTY_CONFIG);
        expect(result?.key).toBe('effectKey');
      });
      it('should return null if key is a template', () => {
        expect(resolveEffectForCSS({ key: 'key[]' }, BASE_INTERACTION, EMPTY_CONFIG)).toBeNull();
      });
      it('should inherit key from interaction if does not exist on effect', () => {
        const result = resolveEffectForCSS({}, BASE_INTERACTION, EMPTY_CONFIG);
        expect(result?.key).toBe(BASE_INTERACTION.key);
      });
      it('should return null if both interaction and effect have no key', () => {
        expect(resolveEffectForCSS({}, { ...BASE_INTERACTION, key: '' }, EMPTY_CONFIG)).toBeNull();
      });
    });

    describe('ElementIdentifier', () => {
      it('should use selector refinements from effect', () => {
        const result = resolveEffectForCSS(
          {
            key: 'effectKey',
            selector: '.selector',
            listContainer: '.listContainer',
            listItemSelector: '.itemSelector',
          } as Effect,
          BASE_INTERACTION,
          EMPTY_CONFIG,
        );
        expect(result).toMatchObject({
          selector: '.selector',
          listContainer: '.listContainer',
          listItemSelector: '.itemSelector',
        });
      });
    });

    describe('effectId', () => {
      it('should use data from referenced effect if effectId exists', () => {
        const result = resolveEffectForCSS({ effectId: 'effectId' }, BASE_INTERACTION, {
          interactions: [],
          effects: { effectId: { namedEffect: { type: 'FadeIn' } } },
        });
        expect(result).toMatchObject({ effectId: 'effectId' });
        expect(result).toHaveProperty('namedEffect');
      });
      it('should generate id if effectId does not exist', () => {
        expect(resolveEffectForCSS({}, BASE_INTERACTION, EMPTY_CONFIG)?.effectId).toBeTruthy();
      });
      it('should prefer the deterministic fallback id over a generated one', () => {
        const effect = {};
        const result = resolveEffectForCSS(effect, BASE_INTERACTION, EMPTY_CONFIG, 'eff-0-1');
        expect(result?.effectId).toBe('eff-0-1');
        expect((effect as EffectRef).effectId).toBe('eff-0-1');
      });
      it('should not override an existing effectId with the fallback id', () => {
        const result = resolveEffectForCSS(
          { effectId: 'mine' },
          BASE_INTERACTION,
          EMPTY_CONFIG,
          'eff-0-1',
        );
        expect(result?.effectId).toBe('mine');
      });
    });

    describe('conditions', () => {
      it('should create empty array if conditions is undefined', () => {
        expect(resolveEffectForCSS({}, BASE_INTERACTION, EMPTY_CONFIG)?.conditions).toEqual([]);
      });
      it('should filter duplications from conditions', () => {
        const result = resolveEffectForCSS(
          { conditions: ['condition', 'condition'] },
          BASE_INTERACTION,
          { interactions: [], effects: {}, conditions: { condition: BASE_CONDITION } },
        );
        expect(result?.conditions).toEqual(['condition']);
      });
      it('should filter non-existing condition names from conditions', () => {
        const result = resolveEffectForCSS(
          { conditions: ['condition', 'garbage'] },
          BASE_INTERACTION,
          { interactions: [], effects: {}, conditions: { condition: BASE_CONDITION } },
        );
        expect(result?.conditions).toEqual(['condition']);
      });
      it('should cascade interaction-level media conditions (but not container or selector)', () => {
        const result = resolveEffectForCSS(
          { conditions: ['effectCond'] },
          {
            ...BASE_INTERACTION,
            conditions: ['mediaCond', 'containerCond', 'selectorCond'],
          },
          {
            interactions: [],
            effects: {},
            conditions: {
              effectCond: BASE_CONDITION,
              mediaCond: { type: 'media', predicate: '(min-width: 768px)' },
              containerCond: { type: 'container', predicate: '(min-width: 350px)' },
              selectorCond: { type: 'selector', predicate: '.active' },
            },
          },
        );
        expect(result?.conditions).toEqual(['effectCond', 'mediaCond']);
      });
    });

    describe('triggerType', () => {
      it('should default to once for viewEnter trigger', () => {
        expect(resolveEffectForCSS({}, BASE_INTERACTION, EMPTY_CONFIG)?.triggerType).toBe('once');
      });
      it('should default to alternate for hover trigger', () => {
        expect(
          resolveEffectForCSS({}, { ...BASE_INTERACTION, trigger: 'hover' }, EMPTY_CONFIG)
            ?.triggerType,
        ).toBe('alternate');
      });
      it('should default to alternate for click trigger', () => {
        expect(
          resolveEffectForCSS({}, { ...BASE_INTERACTION, trigger: 'click' }, EMPTY_CONFIG)
            ?.triggerType,
        ).toBe('alternate');
      });
      it('should default to alternate for scrollState trigger', () => {
        expect(
          resolveEffectForCSS({}, { ...BASE_INTERACTION, trigger: 'scrollState' }, EMPTY_CONFIG)
            ?.triggerType,
        ).toBe('alternate');
      });
      it('should respect explicit triggerType regardless of trigger', () => {
        expect(
          resolveEffectForCSS(
            { triggerType: 'repeat' } as unknown as Effect,
            { ...BASE_INTERACTION, trigger: 'hover' },
            EMPTY_CONFIG,
          )?.triggerType,
        ).toBe('repeat');
      });
    });

    describe('initial', () => {
      it('should be false when trigger is not viewEnter', () => {
        const triggers: TriggerType[] = ['click', 'hover', 'viewProgress', 'pointerMove'];
        triggers.forEach((trigger) => {
          expect(
            resolveEffectForCSS({}, { ...BASE_INTERACTION, trigger }, EMPTY_CONFIG)?.initial,
          ).toBe(false);
        });
      });
      it('should be false when trigger is viewEnter and type is different than once', () => {
        expect(
          resolveEffectForCSS(
            { triggerType: 'repeat' } as unknown as Effect,
            BASE_INTERACTION,
            EMPTY_CONFIG,
          )?.initial,
        ).toBe(false);
      });
      it('should be true when trigger is viewEnter and type is once', () => {
        expect(
          resolveEffectForCSS(
            { triggerType: 'once' } as unknown as Effect,
            BASE_INTERACTION,
            EMPTY_CONFIG,
          )?.initial,
        ).toBe(true);
      });
      it('should be true when trigger is viewEnter and type is undefined (default to once)', () => {
        expect(resolveEffectForCSS({}, BASE_INTERACTION, EMPTY_CONFIG)?.initial).toBe(true);
      });
    });

    describe('EffectProperty', () => {
      it('should have exactly one type of effect property if more are provided', () => {
        const result = resolveEffectForCSS(
          {
            namedEffect: { type: 'FadeIn' },
            keyframeEffect: { name: 'kf', keyframes: [{}] },
            customEffect: () => {},
            transition: { styleProperties: [] },
            transitionProperties: [],
          },
          BASE_INTERACTION,
          EMPTY_CONFIG,
        );
        expect(result).toHaveProperty('namedEffect');
        expect(result).not.toHaveProperty('keyframeEffect');
        expect(result).not.toHaveProperty('customEffect');
        expect(result).not.toHaveProperty('transition');
        expect(result).not.toHaveProperty('transitionProperties');
      });
      it('should return no effect property if none are provided', () => {
        const result = resolveEffectForCSS({}, BASE_INTERACTION, EMPTY_CONFIG);
        expect(result).not.toHaveProperty('namedEffect');
        expect(result).not.toHaveProperty('keyframeEffect');
        expect(result).not.toHaveProperty('customEffect');
        expect(result).not.toHaveProperty('transition');
        expect(result).not.toHaveProperty('transitionProperties');
      });
      it('should return null for namedEffect with no type', () => {
        expect(
          resolveEffectForCSS(
            { namedEffect: {} } as unknown as Effect,
            BASE_INTERACTION,
            EMPTY_CONFIG,
          ),
        ).toBeNull();
      });
      it('should return null for pointerMove with namedEffect', () => {
        expect(
          resolveEffectForCSS(
            { namedEffect: { type: 'BlurMouse' } },
            { ...BASE_INTERACTION, trigger: 'pointerMove' },
            EMPTY_CONFIG,
          ),
        ).toBeNull();
      });
      it('should return null for pointerMove with customEffect', () => {
        expect(
          resolveEffectForCSS(
            { customEffect: () => {} },
            { ...BASE_INTERACTION, trigger: 'pointerMove' },
            EMPTY_CONFIG,
          ),
        ).toBeNull();
      });
      it('should use effectId as keyframes name if name does not exist and has reference', () => {
        const result = resolveEffectForCSS({ effectId: 'effectId' }, BASE_INTERACTION, {
          interactions: [],
          effects: {
            effectId: { keyframeEffect: { name: '', keyframes: [{}] } },
          },
        });
        expect(result).toMatchObject({ keyframeEffect: { name: 'effectId' } });
      });
      it('should use effectId as keyframes name if name does not exist and has no reference', () => {
        const result = resolveEffectForCSS(
          { effectId: 'effectId', keyframeEffect: { name: '', keyframes: [{}] } },
          BASE_INTERACTION,
          EMPTY_CONFIG,
        );
        expect(result).toMatchObject({ keyframeEffect: { name: 'effectId' } });
      });
      it('should generate new name for keyframes if name does not exist and referenced keyframes are overrided', () => {
        const result = resolveEffectForCSS(
          { effectId: 'effectId', keyframeEffect: { name: '', keyframes: [{}] } },
          BASE_INTERACTION,
          {
            interactions: [],
            effects: {
              effectId: { keyframeEffect: { name: 'orig', keyframes: [{}] } },
            },
          },
        );
        expect(result?.keyframeEffect?.name).toBeTruthy();
        expect(result?.keyframeEffect?.name).not.toEqual('orig');
      });
    });

    describe('scrollStateWiring', () => {
      const SCROLL_STATE_INTERACTION = { ...BASE_INTERACTION, trigger: 'scrollState' as const };
      const timeEffect = {
        keyframeEffect: { name: 'fade', keyframes: [{ opacity: 0 }, { opacity: 1 }] },
        duration: 300,
      } as Effect;
      const stateEffect = {
        transition: { duration: 200, styleProperties: [{ name: 'opacity', value: '1' }] },
      } as Effect;

      it('should wire a time effect by a trigger and a toggled state effect by a container', () => {
        const time = resolveEffectForCSS(timeEffect, SCROLL_STATE_INTERACTION, EMPTY_CONFIG);
        const state = resolveEffectForCSS(stateEffect, SCROLL_STATE_INTERACTION, EMPTY_CONFIG);

        expect(time?.scrollStateWiring).toBe('trigger');
        expect(time?.variants?.map((v) => v.scrollStateWiring)).toEqual(['trigger', 'trigger']);
        expect(state?.scrollStateWiring).toBe('container');
      });
      it('should not wire what CSS cannot drive', () => {
        const withDirection = { ...SCROLL_STATE_INTERACTION, params: { direction: 'end' } };
        const added = { ...stateEffect, stateAction: 'add' } as Effect;

        expect(
          resolveEffectForCSS(timeEffect, withDirection, EMPTY_CONFIG)?.scrollStateWiring,
        ).toBeUndefined();
        expect(
          resolveEffectForCSS(added, SCROLL_STATE_INTERACTION, EMPTY_CONFIG)?.scrollStateWiring,
        ).toBeUndefined();
        expect(
          resolveEffectForCSS(timeEffect, BASE_INTERACTION, EMPTY_CONFIG)?.scrollStateWiring,
        ).toBeUndefined();
      });
      it('should wire each reduced-motion variant by its own body', () => {
        const result = resolveEffectForCSS(
          { ...timeEffect, reducedMotionPolicy: 'still' } as Effect,
          SCROLL_STATE_INTERACTION,
          { interactions: [], effects: { still: { customEffect: () => {}, duration: 300 } } },
        );

        expect(result?.variants?.map((v) => v.scrollStateWiring)).toEqual(['trigger', undefined]);
      });
      it("should not wire a sequence's effects", () => {
        const result = resolveSequenceForCSS(
          { effects: [timeEffect, stateEffect] },
          SCROLL_STATE_INTERACTION,
          EMPTY_CONFIG,
        );

        expect(result?.effects.map((effect) => effect.scrollStateWiring)).toEqual([
          undefined,
          undefined,
        ]);
      });
    });
  });

  describe('sequence', () => {
    describe('sequenceId', () => {
      it('should use data from referenced sequence if sequenceId exists', () => {
        const result = resolveSequenceForCSS({ sequenceId: 'sequenceId' }, BASE_INTERACTION, {
          interactions: [],
          effects: {},
          sequences: {
            sequenceId: { sequenceId: 'sequenceId', effects: [{}], delay: 100 },
          },
        });
        expect(result).toMatchObject({ sequenceId: 'sequenceId', effects: [{}], delay: 100 });
      });
      it('should generate id if sequenceId does not exist', () => {
        expect(
          resolveSequenceForCSS(BASE_SEQUENCE, BASE_INTERACTION, EMPTY_CONFIG)?.sequenceId,
        ).toBeTruthy();
      });
      it('should prefer the deterministic fallback id, so CSS and runtime agree on the var names', () => {
        const sequence = { effects: [{}] };
        const result = resolveSequenceForCSS(sequence, BASE_INTERACTION, EMPTY_CONFIG, 'seq-0-1');
        expect(result?.sequenceId).toBe('seq-0-1');
        expect(sequence).toMatchObject({ sequenceId: 'seq-0-1' });
      });
    });

    describe('delay, offset, offsetEasing', () => {
      it("should default to 0, 0, 'linear'", () => {
        const result = resolveSequenceForCSS(BASE_SEQUENCE, BASE_INTERACTION, EMPTY_CONFIG);
        expect(result).toMatchObject({ delay: 0, offset: 0, offsetEasing: 'linear' });
      });
      it('should pass the offsetEasing string through untouched for the CSS calc()', () => {
        const result = resolveSequenceForCSS(
          { ...BASE_SEQUENCE, offsetEasing: 'cubic-bezier(0.25, 0.1, 0.25, 1)' },
          BASE_INTERACTION,
          EMPTY_CONFIG,
        );
        expect(result?.offsetEasing).toBe('cubic-bezier(0.25, 0.1, 0.25, 1)');
      });
      it('should return null for a function offsetEasing - CSS cannot express it', () => {
        expect(
          resolveSequenceForCSS(
            { ...BASE_SEQUENCE, offsetEasing: (p: number) => p ** 2 },
            BASE_INTERACTION,
            EMPTY_CONFIG,
          ),
        ).toBeNull();
      });
    });

    describe('triggerType', () => {
      it('should default to once for viewEnter trigger', () => {
        expect(
          resolveSequenceForCSS(BASE_SEQUENCE, BASE_INTERACTION, EMPTY_CONFIG)?.triggerType,
        ).toBe('once');
      });
      it('should default to alternate for hover trigger', () => {
        expect(
          resolveSequenceForCSS(
            BASE_SEQUENCE,
            { ...BASE_INTERACTION, trigger: 'hover' },
            EMPTY_CONFIG,
          )?.triggerType,
        ).toBe('alternate');
      });
      it('should default to alternate for click trigger', () => {
        expect(
          resolveSequenceForCSS(
            BASE_SEQUENCE,
            { ...BASE_INTERACTION, trigger: 'click' },
            EMPTY_CONFIG,
          )?.triggerType,
        ).toBe('alternate');
      });
      it('should default to alternate for scrollState trigger', () => {
        expect(
          resolveSequenceForCSS(
            BASE_SEQUENCE,
            { ...BASE_INTERACTION, trigger: 'scrollState' },
            EMPTY_CONFIG,
          )?.triggerType,
        ).toBe('alternate');
      });
      it('should respect explicit sequence-level triggerType', () => {
        expect(
          resolveSequenceForCSS(
            { ...BASE_SEQUENCE, triggerType: 'repeat' },
            { ...BASE_INTERACTION, trigger: 'hover' },
            EMPTY_CONFIG,
          )?.triggerType,
        ).toBe('repeat');
      });
      it('should propagate triggerType to all effects in the sequence', () => {
        const result = resolveSequenceForCSS(
          { effects: [{ effectId: 'e1' }, { effectId: 'e2' }] },
          { ...BASE_INTERACTION, trigger: 'click' },
          EMPTY_CONFIG,
        );
        expect(result?.effects[0].triggerType).toBe('alternate');
        expect(result?.effects[1].triggerType).toBe('alternate');
      });
      it('should override effect-level triggerType with sequence-level triggerType', () => {
        const result = resolveSequenceForCSS(
          {
            triggerType: 'once',
            effects: [
              { effectId: 'e1', triggerType: 'repeat' },
              { effectId: 'e2', triggerType: 'alternate' },
            ],
          },
          BASE_INTERACTION,
          EMPTY_CONFIG,
        );
        expect(result?.effects[0].triggerType).toBe('once');
        expect(result?.effects[1].triggerType).toBe('once');
      });
    });

    describe('conditions', () => {
      it('should create empty array if conditions is undefined', () => {
        expect(
          resolveSequenceForCSS(BASE_SEQUENCE, BASE_INTERACTION, EMPTY_CONFIG)?.conditions,
        ).toEqual([]);
      });
      it('should filter duplications from conditions', () => {
        const result = resolveSequenceForCSS(
          { ...BASE_SEQUENCE, conditions: ['condition', 'condition'] },
          BASE_INTERACTION,
          { interactions: [], effects: {}, conditions: { condition: BASE_CONDITION } },
        );
        expect(result?.conditions).toEqual(['condition']);
      });
      it('should filter non-existing condition names from conditions', () => {
        const result = resolveSequenceForCSS(
          { ...BASE_SEQUENCE, conditions: ['condition', 'garbage'] },
          BASE_INTERACTION,
          { interactions: [], effects: {}, conditions: { condition: BASE_CONDITION } },
        );
        expect(result?.conditions).toEqual(['condition']);
      });
      it("shouldn't cascade interaction-level container conditions to sequence and its effects", () => {
        const result = resolveSequenceForCSS(
          { effects: [{ effectId: 'e1' }] },
          { ...BASE_INTERACTION, conditions: ['mediaCond', 'containerCond', 'selectorCond'] },
          {
            interactions: [],
            effects: {},
            conditions: {
              mediaCond: { type: 'media', predicate: '(min-width: 768px)' },
              containerCond: { type: 'container', predicate: '(min-width: 350px)' },
              selectorCond: { type: 'selector', predicate: '.active' },
            },
          },
        );
        expect(result?.conditions).toEqual(['mediaCond']);
        expect(result?.effects[0].conditions).toEqual(['mediaCond']);
      });
    });

    describe('effects', () => {
      it('should pass on conditions to all effects in sequence', () => {
        const effects = [{ effectId: 'e1' }, { effectId: 'e2' }];
        const result = resolveSequenceForCSS(
          { ...BASE_SEQUENCE, effects, conditions: ['condition'] },
          BASE_INTERACTION,
          { interactions: [], effects: {}, conditions: { condition: BASE_CONDITION } },
        );
        expect(result?.effects[0].conditions).toContain('condition');
        expect(result?.effects[1].conditions).toContain('condition');
      });
      it('should leave effect delays untouched - stagger is applied by the CSS calc()', () => {
        const result = resolveSequenceForCSS(
          {
            delay: 100,
            offset: 50,
            effects: [{ effectId: 'e1' }, { effectId: 'e2', delay: 20 }],
          },
          BASE_INTERACTION,
          EMPTY_CONFIG,
        );
        expect((result?.effects[0] as any).delay).toBeUndefined();
        expect((result?.effects[1] as any).delay).toBe(20);
        expect(result).toMatchObject({ delay: 100, offset: 50 });
      });
      it('should drop unsupported effects while keeping the sequence timing', () => {
        const result = resolveSequenceForCSS(
          {
            offset: 100,
            effects: [
              { effectId: 'e1' } as EffectRef,
              { effectId: 'e2', key: 'x[]' } as Effect,
              { effectId: 'e3' } as EffectRef,
            ],
          },
          BASE_INTERACTION,
          EMPTY_CONFIG,
        );
        expect(result?.effects).toHaveLength(2);
        expect(result?.effects.map((e) => e.effectId)).toEqual(['e1', 'e3']);
        expect(result?.offset).toBe(100);
      });
    });
  });
});
