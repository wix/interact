import { describe, expect, it } from 'vitest';
import type { InteractConfig } from '@wix/interact';
import { getComponent } from '@wix/interact-scenes';
import { routeIssue, routeIssues } from './routing';
import { checkConfig, parseConfigText } from './validate';
import { setAt, type ConfigPath } from './paths';

const card = () => structuredClone(getComponent('card')!.starter!) as InteractConfig;
const list = () => structuredClone(getComponent('card-list')!.starter!) as InteractConfig;
const hero = () => structuredClone(getComponent('hero-section')!.starter!) as InteractConfig;

/** The routes of the problems the validator finds once `value` is put at `path`. */
function routesAfter(config: InteractConfig, path: ConfigPath, value: unknown) {
  const broken = setAt(config, path, value);
  const result = checkConfig(broken);
  expect(result.ok, JSON.stringify(path)).toBe(false);
  return result.ok ? [] : result.issues.map((issue) => routeIssue(broken, issue.path));
}

describe('routing config problems to lesson steps', () => {
  it('keeps the validator’s location with every message', () => {
    const result = checkConfig(setAt(card(), ['interactions', 0, 'trigger'], 'hovr'));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issues[0].path.slice(0, 3)).toEqual(['interactions', 0, 'trigger']);
    expect(result.errors).toEqual(result.issues.map((i) => i.text));
    expect(result.issues[0].text).toMatch(/^interactions\[0\]\.trigger: /);
  });

  it('sends the trigger, source and trigger parameters to the Trigger step', () => {
    expect(routesAfter(card(), ['interactions', 0, 'trigger'], 'hovr')).toContainEqual({
      step: 'trigger',
      focus: { interaction: 0, effect: 0 },
      control: 'trigger-event',
    });
    expect(routesAfter(card(), ['interactions', 0, 'key'], '')).toContainEqual(
      expect.objectContaining({ step: 'trigger', control: 'trigger-source' }),
    );
    const carousel = structuredClone(getComponent('carousel')!.starter!) as InteractConfig;
    expect(routesAfter(carousel, ['interactions', 0, 'params', 'threshold'], 5)).toContainEqual(
      expect.objectContaining({ step: 'trigger', control: 'param-threshold' }),
    );
  });

  it('sends a problem in an effect to that effect, its address to Target', () => {
    // The card's button lift is the interaction's second effect, written inline. Effects are a
    // union, so the validator places a wrong field on the effect as a whole.
    expect(routesAfter(card(), ['interactions', 0, 'effects', 1, 'easing'], 5)).toContainEqual({
      step: 'effect',
      focus: { interaction: 0, effect: 1 },
    });
    expect(routeIssue(card(), ['interactions', 0, 'effects', 1, 'duration'])).toEqual({
      step: 'effect',
      focus: { interaction: 0, effect: 1 },
      control: 'duration',
    });
    for (const field of ['key', 'selector', 'listContainer', 'listItemSelector'])
      expect(routeIssue(card(), ['interactions', 0, 'effects', 1, field])).toEqual({
        step: 'target',
        focus: { interaction: 0, effect: 1 },
        control: 'target-element',
      });
  });

  it('sends a shared effect’s problem to the first effect that uses it', () => {
    expect(routesAfter(card(), ['effects', 'photo-zoom', 'duration'], -5)).toContainEqual({
      step: 'effect',
      focus: { interaction: 0, effect: 0 },
      control: 'duration',
    });
  });

  it('sends a sequence’s stagger and its effects to the steps that edit them', () => {
    expect(routesAfter(list(), ['interactions', 0, 'sequences', 0, 'offset'], -1)).toContainEqual({
      step: 'effect',
      focus: { interaction: 0, effect: 0, sequence: 0 },
      control: 'sequence-offset',
    });
    expect(
      routesAfter(list(), ['interactions', 0, 'sequences', 0, 'effects', 0, 'duration'], -1),
    ).toContainEqual(expect.objectContaining({ step: 'effect', control: 'duration' }));
  });

  it('sends SplitText options to Target, where the lesson groups them', () => {
    expect(
      routesAfter(hero(), ['interactions', 0, '$splitText', 'type'], 'letters'),
    ).toContainEqual({ step: 'target', focus: { interaction: 0, effect: 0 } });
  });

  it('sends conditions and reduced-motion policies to Effect', () => {
    expect(
      routesAfter(card(), ['interactions', 0, 'conditions'], ['nowhere']).map((r) => r?.step),
    ).toContain('effect');
    expect(routesAfter(card(), ['interactions', 0, 'reducedMotionPolicy'], 5)).toContainEqual({
      step: 'effect',
      focus: { interaction: 0, effect: 0 },
      control: 'policy-interaction',
    });
  });

  it('leaves problems with the whole config to the JSON panel', () => {
    const result = parseConfigText('{ "interactions": ');
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issues).toEqual([{ text: expect.stringMatching(/Not valid JSON/), path: [] }]);
    expect(routeIssues('{ "interactions": ', result.issues)).toEqual([
      { text: result.issues[0].text, route: undefined },
    ]);
    expect(routeIssue({}, ['interactions'])).toBeUndefined();
  });
});
