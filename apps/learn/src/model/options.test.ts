import { describe, expect, it } from 'vitest';
import type { InteractConfig } from '@wix/interact';
import { getComponent } from '@wix/interact-scenes';
import { effectFieldPath, resolvedEffect, type Focus } from './draft';
import {
  PRESETS,
  TRIGGERS,
  addKeyframeProperty,
  addTransitionRow,
  changeTrigger,
  defineCondition,
  effectKind,
  effectivePolicy,
  keyframeRows,
  keyframes,
  motionSource,
  parseLength,
  pluginUses,
  policyLevels,
  presetCategories,
  removeKeyframeProperty,
  removeTransitionRow,
  setField,
  setKeyframeValue,
  setMotionSource,
  setPreset,
  setTransitionFormat,
  toggleCondition,
  transitionRows,
} from './options';
import { getAt } from './paths';
import { checkConfig } from './validate';

const FIRST: Focus = { interaction: 0, effect: 0 };

function starter(id: string): InteractConfig {
  return structuredClone(getComponent(id)!.starter!);
}

function valid(config: InteractConfig): void {
  const result = checkConfig(config);
  expect(result.ok ? [] : result.errors).toEqual([]);
}

describe('triggers', () => {
  it('offers the eight lesson triggers and leaves scrollState to the JSON', () => {
    expect(TRIGGERS.map((t) => t.value).sort()).toEqual(
      [
        'activate',
        'animationEnd',
        'click',
        'hover',
        'interest',
        'pointerMove',
        'viewEnter',
        'viewProgress',
      ].sort(),
    );
  });

  it('swaps the pointer and press triggers without touching anything else', () => {
    const config = starter('card');
    const change = changeTrigger(config, FIRST, 'click');
    expect(change.notes).toEqual([]);
    expect(change.paths).toEqual([['interactions', 0, 'trigger']]);
    expect(change.config.interactions[0].effects).toBe(config.interactions[0].effects);
    valid(change.config);
  });

  it('converts time effects for a scrubbed trigger and says so first', () => {
    const change = changeTrigger(starter('card'), FIRST, 'viewProgress');
    const effect = resolvedEffect(change.config, FIRST)!;
    expect(effectKind(effect)).toBe('scrub');
    expect(effect.duration).toBeUndefined();
    expect(effect.rangeStart).toEqual({ name: 'cover', offset: { value: 0, unit: 'percentage' } });
    // The keyframes survive the switch: it is the same zoom, now on scroll.
    expect(effect.keyframeEffect).toEqual(resolvedEffect(starter('card'), FIRST)!.keyframeEffect);
    expect(change.notes.join(' ')).toMatch(/drops .*`duration`/);
    expect(change.notes.join(' ')).toMatch(/gains .*`rangeStart`/);
    valid(change.config);
  });

  it('drops parameters the new trigger does not take', () => {
    const change = changeTrigger(starter('carousel'), FIRST, 'hover');
    expect(change.config.interactions[0].params).toBeUndefined();
    expect(change.notes[0]).toMatch(/params\.threshold/);
    valid(change.config);
  });

  it('turns sequences into plain effects where the trigger runs none', () => {
    const change = changeTrigger(starter('card-list'), FIRST, 'viewProgress');
    const interaction = change.config.interactions[0];
    expect(interaction.sequences).toBeUndefined();
    expect(interaction.effects).toHaveLength(1);
    // The shared effect only this interaction uses is converted where it lives.
    expect(effectKind(change.config.effects!['row-rise'] as never)).toBe('scrub');
    expect(change.notes.join(' ')).toMatch(/runs no sequences/);
    valid(change.config);
  });

  it('waits for an existing effect id, or explains why animationEnd cannot be used', () => {
    expect(changeTrigger(starter('nav-menu'), FIRST, 'animationEnd').blocked).toMatch(/effectId/);
    const change = changeTrigger(starter('carousel'), FIRST, 'animationEnd');
    expect(change.config.interactions[0].params).toEqual({ effectId: 'caption-rise' });
    expect(change.notes.join(' ')).toMatch(/params\.effectId/);
  });

  it('removes a cleared parameter and the empty params with it', () => {
    const { config } = setField(
      starter('carousel'),
      ['interactions', 0, 'params', 'threshold'],
      undefined,
    );
    expect('params' in config.interactions[0]).toBe(false);
  });
});

describe('keyframes', () => {
  it('reads keyframes as a table of properties', () => {
    const frames = keyframes(starter('header'), { interaction: 0, effect: 0, sequence: 0 })!;
    expect(keyframeRows(frames).map((r) => r.property)).toEqual(['opacity', 'clipPath']);
  });

  it('edits, adds and removes properties, keeping numbers as numbers', () => {
    let config = starter('card-list');
    const focus = { interaction: 0, effect: 0, sequence: 0 };
    config = setKeyframeValue(config, focus, 0, 'opacity', '0.2').config;
    // The row's keyframes live in the shared effect the sequence references.
    expect(
      getAt(config, ['effects', 'row-rise', 'keyframeEffect', 'keyframes', 0, 'opacity']),
    ).toBe(0.2);
    const added = addKeyframeProperty(config, focus, 'filter', 'blur(4px)', 'blur(0)');
    expect(added.paths).toHaveLength(2);
    config = added.config;
    expect(keyframes(config, focus)!.map((f) => f.filter)).toEqual(['blur(4px)', 'blur(0)']);
    config = removeKeyframeProperty(config, focus, 'filter').config;
    expect(keyframeRows(keyframes(config, focus)!).map((r) => r.property)).toEqual([
      'opacity',
      'transform',
    ]);
    valid(config);
  });

  it('writes CSS property names as keyframes take them', () => {
    const { config } = addKeyframeProperty(starter('card'), FIRST, 'background-color', '', 'gold');
    expect(keyframes(config, FIRST)!.at(-1)!.backgroundColor).toBe('gold');
  });
});

describe('presets and transitions', () => {
  it('lists presets from their schemas, by the categories a trigger runs', () => {
    expect(PRESETS.find((p) => p.name === 'SlideIn')?.params.map((p) => p.name)).toEqual([
      'from',
      'start',
    ]);
    expect(PRESETS.some((p) => p.name.startsWith('Bg') || p.name === 'CustomMouse')).toBe(false);
    expect(presetCategories('pointerMove')).toEqual(['Mouse']);
    expect(presetCategories('hover')).toEqual(['Entrance', 'Ongoing']);
  });

  it('switches between keyframes, a preset and a transition, each valid', () => {
    let config = starter('card');
    config = setMotionSource(config, FIRST, 'preset').config;
    expect(motionSource(resolvedEffect(config, FIRST))).toBe('preset');
    valid(config);
    config = setPreset(config, FIRST, 'SlideIn').config;
    // The card's photo zoom lives in `effects["photo-zoom"]`, so its preset does too.
    const from = [...effectFieldPath(config, FIRST, 'namedEffect'), 'from'];
    expect(from).toEqual(['effects', 'photo-zoom', 'namedEffect', 'from']);
    config = setField(config, from, 'top').config;
    valid(config);
    config = setMotionSource(config, FIRST, 'transition').config;
    const effect = resolvedEffect(config, FIRST)!;
    expect(effectKind(effect)).toBe('state');
    expect(effect.duration).toBeUndefined();
    valid(config);
    config = setMotionSource(config, FIRST, 'keyframes').config;
    // Back to keyframes that end where the transition did.
    expect(keyframes(config, FIRST)).toEqual([{ transform: 'scale(1.05)' }]);
    expect(effectKind(resolvedEffect(config, FIRST))).toBe('time');
    valid(config);
  });

  it('checks preset parameters against the preset’s schema', () => {
    let config = setMotionSource(starter('card'), FIRST, 'preset').config;
    config = setPreset(config, FIRST, 'SlideIn').config;
    const bad = setField(
      config,
      [...effectFieldPath(config, FIRST, 'namedEffect'), 'from'],
      'sideways',
    );
    expect(checkConfig(bad.config).ok).toBe(false);
  });

  it('moves a transition between its two formats without losing a property', () => {
    let config = setMotionSource(starter('card'), FIRST, 'transition').config;
    config = addTransitionRow(config, FIRST, 'opacity', '0.8').config;
    config = setTransitionFormat(config, FIRST, 'transitionProperties').config;
    const rows = transitionRows(resolvedEffect(config, FIRST));
    expect(rows.map((r) => r.name)).toEqual(['transform', 'opacity']);
    expect(rows.every((r) => r.duration === 300)).toBe(true);
    valid(config);
    config = setTransitionFormat(config, FIRST, 'transition').config;
    expect(resolvedEffect(config, FIRST)!.transition).toEqual({
      duration: 300,
      easing: 'ease-out',
      styleProperties: [
        { name: 'transform', value: 'scale(1.05)' },
        { name: 'opacity', value: '0.8' },
      ],
    });
    config = removeTransitionRow(config, FIRST, 0).config;
    expect(transitionRows(resolvedEffect(config, FIRST))).toHaveLength(1);
    valid(config);
  });

  it('reads lengths as presets take them', () => {
    expect(parseLength('50%')).toEqual({ value: 50, unit: 'percentage' });
    expect(parseLength('200')).toEqual({ value: 200, unit: 'px' });
    expect(parseLength('wide')).toBeUndefined();
  });
});

describe('conditions, policy and plugins', () => {
  it('defines a condition, applies it, and keeps its definition when unticked', () => {
    let config = defineCondition(
      starter('card'),
      FIRST,
      'wide',
      'media',
      '(min-width: 1000px)',
    ).config;
    expect(config.interactions[0].effects![0].conditions).toEqual(['wide']);
    valid(config);
    config = toggleCondition(config, FIRST, 'wide', false).config;
    expect(config.interactions[0].effects![0].conditions).toBeUndefined();
    expect(config.conditions?.wide).toEqual({ type: 'media', predicate: '(min-width: 1000px)' });
  });

  it('finds the policy that applies, most specific level first, never at the root', () => {
    const focus = { interaction: 0, effect: 0, sequence: 0 };
    let config = starter('card-list');
    expect(effectivePolicy(policyLevels(config, focus))).toEqual({
      value: 'collapse',
      from: 'the default',
    });
    const levels = policyLevels(config, focus);
    expect(levels.map((l) => l.level)).toEqual(['effect', 'sequence', 'interaction']);
    // The effect's fields live in the shared effect it references, so its policy does too.
    expect(levels[0].path).toEqual(['effects', 'row-rise', 'reducedMotionPolicy']);
    config = setField(config, levels[2].path, 'cancel').config;
    config = setField(config, levels[1].path, 'ignore').config;
    expect(effectivePolicy(policyLevels(config, focus))).toEqual({
      value: 'ignore',
      from: 'its sequence',
    });
    valid(config);
  });

  it('names the setup each plugin field needs and keeps unknown ones', () => {
    expect(pluginUses(starter('hero-section'))).toEqual([
      expect.objectContaining({ name: 'splitText', runs: true }),
    ]);
    const custom = setField(starter('card'), ['interactions', 0, '$sparkle'], {
      color: 'gold',
    }).config;
    valid(custom);
    expect(pluginUses(custom)).toEqual([
      { name: 'sparkle', setup: "Interact.use('sparkle', yourPlugin);", runs: false },
    ]);
  });
});
