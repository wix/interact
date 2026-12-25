// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import type { InteractConfig } from '@wix/interact';
import { getComponent, matchReport, type ElementAddress } from '@wix/interact-scenes';
import { cardLesson } from '../lessons/card';
import {
  addInteraction,
  effectEntry,
  plainConfig,
  readScale,
  resolvedEffect,
  sentence,
  setEffectField,
  setScale,
  setSource,
  setTarget,
  setTrigger,
  stepFields,
} from './draft';
import { formatJson } from './json';
import { getAt, pathKey, pathLabel } from './paths';

const focus = { interaction: 0, effect: 0 };
const starter = () => structuredClone(getComponent('card')!.starter!);

function words(config: InteractConfig, at = focus): string {
  return sentence(config, cardLesson, 'card', at)
    .map((part) => (typeof part === 'string' ? part : `[${part.text}]`))
    .join('');
}

describe('the card lesson sentence', () => {
  it('reads the starter as it runs, through the referenced effect', () => {
    expect(words(starter())).toBe(
      'When I [hover over] [Card], scale [Image] to [108%], [and 1 more effect]',
    );
  });

  it('follows every guided edit', () => {
    let config = starter();
    config = setScale(config, focus, 105).config;
    config = setTarget(config, focus, 'card', 'card-title').config;
    config = setTrigger(config, focus, 'click').config;
    expect(words(config)).toBe(
      'When I [click] [Card], scale [Title] to [105%], [and 1 more effect]',
    );
  });

  it('says so when there is no interaction or no effect', () => {
    expect(words({ interactions: [] })).toBe('No interaction yet. [Add one] to start.');
    expect(words({ interactions: [{ key: 'card', trigger: 'hover' }] })).toBe(
      'When I [hover over] [Card], nothing changes yet. [Add an effect]',
    );
  });

  it('names an effect it cannot describe as a scale', () => {
    expect(words(starter(), { interaction: 0, effect: 1 })).toBe(
      'When I [hover over] [Card], animate [Button] with [cta-lift], [and 1 more effect]',
    );
  });
});

describe('retargeting', () => {
  it('replaces the whole address, so the title is found without the photo selector', () => {
    const { config, paths } = setTarget(starter(), focus, 'card', 'card-title');
    const entry = effectEntry(config, focus)!;
    expect(entry).toEqual({ key: 'card-title', effectId: 'photo-zoom' });
    expect(paths.map(pathLabel)).toEqual(['interactions[0].effects[0].key']);
    expect(matchReport('card', entry as ElementAddress)).toEqual({ kind: 'matches', count: 1 });
  });

  it('writes the photo address back in full', () => {
    const away = setTarget(starter(), focus, 'card', 'card-title').config;
    const { config, paths } = setTarget(away, focus, 'card', 'card-photo');
    expect(effectEntry(config, focus)).toEqual({
      key: 'card-image',
      selector: '.media',
      effectId: 'photo-zoom',
    });
    expect(paths.map(pathLabel)).toEqual([
      'interactions[0].effects[0].key',
      'interactions[0].effects[0].selector',
    ]);
    expect(matchReport('card', effectEntry(config, focus) as ElementAddress)).toEqual({
      kind: 'matches',
      count: 1,
    });
  });

  it('moves the source the same way', () => {
    const { config } = setSource(starter(), focus, 'card', 'card-cta');
    expect(config.interactions[0]).toMatchObject({ key: 'card-cta', trigger: 'hover' });
    expect(config.interactions[0]).not.toHaveProperty('selector');
  });
});

describe('effect edits', () => {
  it('write the shared effect the interaction references, where the value runs from', () => {
    const { config, paths } = setScale(starter(), focus, 105);
    expect(paths.map(pathLabel)).toEqual([
      'effects["photo-zoom"].keyframeEffect.keyframes[1].transform',
    ]);
    expect(config.effects!['photo-zoom']).toMatchObject({
      keyframeEffect: { keyframes: [{ transform: 'scale(1)' }, { transform: 'scale(1.05)' }] },
    });
    expect(readScale(resolvedEffect(config, focus))).toBe(105);

    const timed = setEffectField(config, focus, 'duration', 900);
    expect(timed.paths.map(pathLabel)).toEqual(['effects["photo-zoom"].duration']);
    expect(resolvedEffect(timed.config, focus)!.duration).toBe(900);
  });

  it('write an inline effect in place', () => {
    const { config, paths } = setEffectField(
      starter(),
      { interaction: 0, effect: 1 },
      'easing',
      'linear',
    );
    expect(paths.map(pathLabel)).toEqual(['interactions[0].effects[1].easing']);
    expect(getAt(config, paths[0])).toBe('linear');
  });

  it('leave the starter untouched', () => {
    const before = JSON.stringify(getComponent('card')!.starter);
    const config = getComponent('card')!.starter!;
    setScale(config, focus, 150);
    setTarget(config, focus, 'card', 'card-title');
    expect(JSON.stringify(getComponent('card')!.starter)).toBe(before);
  });
});

describe('triggers', () => {
  it('drop params left from another trigger', () => {
    const config = {
      interactions: [
        { key: 'card', trigger: 'viewEnter', params: { threshold: 0.5 }, effects: [] },
      ],
    } as InteractConfig;
    const { config: next, paths } = setTrigger(config, focus, 'hover');
    expect(next.interactions[0]).toEqual({ key: 'card', trigger: 'hover', effects: [] });
    expect(paths.map(pathLabel)).toEqual(['interactions[0].trigger']);
  });
});

describe('new interactions', () => {
  it('zoom the next unused target with a keyframes name of their own', () => {
    const { config, focus: next, paths } = addInteraction(starter(), cardLesson);
    expect(next).toEqual({ interaction: 1, effect: 0 });
    expect(paths).toEqual([['interactions', 1]]);
    expect(config.interactions[1]).toMatchObject({
      key: 'card',
      trigger: 'hover',
      effects: [{ key: 'card-title', keyframeEffect: { name: 'zoom' } }],
    });
    const again = addInteraction(config, cardLesson).config;
    expect(again.interactions[2].effects![0]).toMatchObject({
      key: 'card-image',
      selector: '.media',
      keyframeEffect: { name: 'zoom-2' },
    });
  });

  it('start a blank config on the image', () => {
    const { config } = addInteraction({ interactions: [] }, cardLesson);
    expect(words(config)).toBe('When I [hover over] [Card], scale [Image] to [105%]');
  });
});

describe('step fields', () => {
  it('name what each step writes', () => {
    const config = starter();
    expect(stepFields(config, focus, 'trigger').map(pathLabel)).toEqual([
      'interactions[0].key',
      'interactions[0].trigger',
    ]);
    expect(stepFields(config, focus, 'target').map(pathLabel)).toEqual([
      'interactions[0].effects[0].key',
      'interactions[0].effects[0].selector',
    ]);
    expect(stepFields(config, focus, 'effect').map(pathLabel)).toEqual([
      'effects["photo-zoom"].keyframeEffect',
      'effects["photo-zoom"].duration',
      'effects["photo-zoom"].easing',
    ]);
    expect(stepFields(config, focus, 'test')).toEqual([]);
  });
});

describe('export', () => {
  it('drops runtime ids and empty registries', () => {
    const config = starter() as InteractConfig;
    (config.interactions[0].effects![0] as { interactionId?: string }).interactionId = 'x';
    config.conditions = {};
    const plain = plainConfig(config);
    expect(plain.interactions[0].effects![0]).not.toHaveProperty('interactionId');
    expect(plain).not.toHaveProperty('conditions');
    expect(plain).toEqual(getComponent('card')!.starter);
  });
});

describe('formatJson', () => {
  it('writes what JSON.stringify writes and knows where each field is', () => {
    const config = starter();
    const { text, ranges } = formatJson(config);
    expect(text).toBe(JSON.stringify(config, null, 2));
    const key = ranges.get(pathKey(['interactions', 0, 'effects', 0, 'key']))!;
    expect(text.slice(key.start, key.end)).toBe('"key": "card-image"');
    const frame = ranges.get(pathKey(['effects', 'photo-zoom', 'keyframeEffect', 'keyframes', 1]))!;
    expect(text.slice(frame.start, frame.end).replace(/\s+/g, ' ')).toBe(
      '{ "transform": "scale(1.08)" }',
    );
  });
});
