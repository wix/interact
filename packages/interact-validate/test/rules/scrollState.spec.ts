import { describe, expect, it } from 'vitest';
import { validateInteractConfig } from '../../src';

const stateEffect = {
  key: 'header',
  transition: { duration: 200, styleProperties: [{ name: 'opacity', value: '0.5' }] },
};
const timeEffect = {
  key: 'top',
  keyframeEffect: { name: 'show', keyframes: [{ opacity: '0' }, { opacity: '1' }] },
  duration: 300,
  fill: 'both',
};

function scrollState(params?: unknown, effects: unknown[] = [stateEffect], extra = {}) {
  return validateInteractConfig({
    interactions: [{ key: 'page', trigger: 'scrollState', params, effects, ...extra }],
  });
}

describe('scrollState schema', () => {
  it.each([
    ['no params', undefined],
    ['a pixel offset', { offset: 80 }],
    ['a length offset', { offset: { value: 10, unit: 'vh' } }],
    ['a percentage offset', { offset: { value: 50, unit: 'percentage' } }],
    ['a zero offset', { offset: 0 }],
    ['direction and axis', { offset: 80, direction: 'end', axis: 'x' }],
    ['a keyword scroller', { scroller: 'nearest' }],
    ['a scrollerSelector', { scroller: { scrollerSelector: 'main' } }],
    ['a containerName', { scroller: { containerName: 'feed' } }],
    ['both scroller fields', { scroller: { scrollerSelector: 'main', containerName: 'feed' } }],
  ])('accepts %s', (_, params) => {
    const result = scrollState(params, [stateEffect, timeEffect]);
    expect(result.errors.filter((e) => e.severity === 'error')).toEqual([]);
    expect(result.valid).toBe(true);
  });

  it('accepts sequences', () => {
    const result = scrollState({ offset: 80 }, undefined, {
      effects: undefined,
      sequences: [{ effects: [timeEffect] }],
    });
    expect(result.valid).toBe(true);
  });

  it.each([
    ['a negative number', -1],
    ['a negative length', { value: -10, unit: 'px' }],
    ['a negative percentage', { value: -5, unit: 'percentage' }],
  ])('rejects %s offset with NEGATIVE_OFFSET', (_, offset) => {
    const result = scrollState({ offset });
    expect(result.valid).toBe(false);
    expect(result.errors).toContainEqual(
      expect.objectContaining({
        code: 'NEGATIVE_OFFSET',
        path: ['interactions', 0, 'params', 'offset'],
      }),
    );
  });

  it('rejects an offset unit outside LengthPercentage', () => {
    const result = scrollState({ offset: { value: 10, unit: 'dvh' } });
    expect(result.valid).toBe(false);
    expect(result.errors[0].path.slice(0, 5)).toEqual(['interactions', 0, 'params', 'offset']);
  });

  it.each([
    ['an empty scroller object', {}],
    ['an unknown scroller key', { selector: 'main' }],
    ['an unknown keyword', 'window'],
  ])('rejects %s', (_, scroller) => {
    const result = scrollState({ scroller });
    expect(result.valid).toBe(false);
    expect(result.errors).toContainEqual(
      expect.objectContaining({
        code: 'SCHEMA_INVALID_UNION',
        path: ['interactions', 0, 'params', 'scroller'],
      }),
    );
  });

  it('rejects an empty scrollerSelector', () => {
    const result = scrollState({ scroller: { scrollerSelector: '' } });
    expect(result.errors).toContainEqual(
      expect.objectContaining({
        code: 'SCHEMA_TOO_SMALL',
        path: ['interactions', 0, 'params', 'scroller', 'scrollerSelector'],
      }),
    );
  });

  it.each([
    ['an unknown direction', { direction: 'down' }],
    ['an unknown axis', { axis: 'z' }],
    ['an unknown param', { threshold: 0.5 }],
  ])('rejects %s', (_, params) => {
    expect(scrollState(params).valid).toBe(false);
  });

  it('rejects scrub effect fields', () => {
    const result = scrollState(undefined, [{ ...timeEffect, rangeStart: { name: 'entry' } }]);
    expect(result.valid).toBe(false);
  });

  it('rejects an interaction without effects or sequences', () => {
    const result = scrollState({ offset: 80 }, []);
    expect(result.errors).toContainEqual(expect.objectContaining({ code: 'INTERACTION_EMPTY' }));
  });
});

describe('scrollState — SCROLL_STATE_NAME_ONLY_OFFSET', () => {
  const CODE = 'SCROLL_STATE_NAME_ONLY_OFFSET';
  const nameOnly = { containerName: 'feed' };

  it('notes a toggled state on a containerName-only scroller with an offset', () => {
    const result = scrollState({ offset: 80, scroller: nameOnly });
    const issue = result.errors.find((e) => e.code === CODE);
    expect(issue).toMatchObject({ severity: 'info', path: ['interactions', 0, 'effects', 0] });
    expect(result.valid).toBe(true);
  });

  it('resolves referenced state effects', () => {
    const result = validateInteractConfig({
      effects: { dim: stateEffect },
      interactions: [
        {
          key: 'page',
          trigger: 'scrollState',
          params: { offset: { value: 10, unit: 'percentage' }, scroller: nameOnly },
          effects: [{ effectId: 'dim' }],
        },
      ],
    });
    expect(result.errors.some((e) => e.code === CODE)).toBe(true);
  });

  it.each([
    ['a zero offset', { offset: 0, scroller: nameOnly }],
    ['a zero length offset', { offset: { value: 0, unit: 'px' }, scroller: nameOnly }],
    ['no offset', { scroller: nameOnly }],
    ['a scrollerSelector', { offset: 80, scroller: { ...nameOnly, scrollerSelector: 'main' } }],
    ['the root scroller', { offset: 80 }],
  ])('does not note %s', (_, params) => {
    expect(scrollState(params).errors.some((e) => e.code === CODE)).toBe(false);
  });

  it('does not note time effects or one-way state actions', () => {
    const result = scrollState({ offset: 80, scroller: nameOnly }, [
      timeEffect,
      { ...stateEffect, stateAction: 'add' },
    ]);
    expect(result.errors.some((e) => e.code === CODE)).toBe(false);
  });

  it('can be turned off with severityOverrides', () => {
    const result = validateInteractConfig(
      {
        interactions: [
          {
            key: 'page',
            trigger: 'scrollState',
            params: { offset: 80, scroller: nameOnly },
            effects: [stateEffect],
          },
        ],
      },
      { severityOverrides: { SCROLL_STATE: 'off' } },
    );
    expect(result.errors.some((e) => e.code === CODE)).toBe(false);
  });
});
