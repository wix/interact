// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getComponent } from '@wix/interact-scenes';
import { COALESCE_MS, LearnStore, STORAGE_KEY, type ChangeKind } from './LearnStore';
import { readScale, resolvedEffect, setScale, setTarget } from '../model/draft';
import { changeTrigger, setField } from '../model/options';
import { pathLabel } from '../model/paths';

class MemoryStorage implements Storage {
  private items = new Map<string, string>();
  get length() {
    return this.items.size;
  }
  clear() {
    this.items.clear();
  }
  getItem(key: string) {
    return this.items.get(key) ?? null;
  }
  key(index: number) {
    return [...this.items.keys()][index] ?? null;
  }
  removeItem(key: string) {
    this.items.delete(key);
  }
  setItem(key: string, value: string) {
    this.items.set(key, value);
  }
}

function retarget(store: LearnStore) {
  const { draft, lessonId } = store.getState();
  store.apply(setTarget(draft.config, draft.focus, lessonId, 'card-title'));
}

function kinds(store: LearnStore): ChangeKind[] {
  const seen: ChangeKind[] = [];
  store.addEventListener('change', (e) => seen.push((e as CustomEvent).detail.kind));
  return seen;
}

describe('LearnStore', () => {
  it('opens the card lesson on a copy of its starter, on the first step', () => {
    const store = new LearnStore();
    const { lessonId, draft } = store.getState();
    expect(lessonId).toBe('card');
    expect(draft.step).toBe('trigger');
    expect(draft.config).toEqual(getComponent('card')!.starter);
    expect(draft.config).not.toBe(getComponent('card')!.starter);
  });

  it('keeps edits through Back, Next and step jumps, without rebuilding the preview', () => {
    const store = new LearnStore();
    retarget(store);
    const seen = kinds(store);
    store.next();
    store.next();
    store.back();
    store.goTo('test');
    store.goTo('trigger');
    expect(seen).toEqual(['step', 'step', 'step', 'step', 'step']);
    expect(store.getState().draft.config.interactions[0].effects![0]).toMatchObject({
      key: 'card-title',
    });
  });

  it('stops at either end and never waits for a gesture', () => {
    const store = new LearnStore();
    store.back();
    expect(store.getState().draft.step).toBe('trigger');
    store.next();
    store.next();
    store.next();
    store.next();
    expect(store.getState().draft.step).toBe('test');
  });

  it('records the fields the last edit wrote', () => {
    const store = new LearnStore();
    retarget(store);
    expect(store.getState().draft.lastEdit.map(pathLabel)).toEqual([
      'interactions[0].effects[0].key',
    ]);
  });

  it('keeps the draft when switching between guided and JSON editing', () => {
    const store = new LearnStore();
    retarget(store);
    const config = store.getState().draft.config;
    store.setJsonMode('edit');
    store.setJsonMode('field');
    expect(store.getState().draft.config).toBe(config);
  });

  it('applies valid JSON and keeps invalid JSON aside with the last valid config', () => {
    const store = new LearnStore();
    const valid = {
      interactions: [
        {
          key: 'card',
          trigger: 'click',
          effects: [
            {
              key: 'card-title',
              keyframeEffect: { name: 'fade', keyframes: [{ opacity: 0 }] },
              duration: 300,
            },
          ],
        },
      ],
    };
    store.setJsonText(JSON.stringify(valid));
    expect(store.getState().draft.config).toEqual(valid);

    store.setJsonText('{ "interactions": [ { "key": "card" ');
    const { draft } = store.getState();
    expect(draft.config).toEqual(valid);
    expect(draft.jsonText).toContain('"key": "card"');
    expect(draft.jsonErrors?.[0]).toMatch(/Not valid JSON/);

    store.setJsonText(JSON.stringify({ interactions: [{ key: 'card', trigger: 'click' }] }));
    expect(store.getState().draft.config).toEqual(valid);
    expect(store.getState().draft.jsonErrors?.length).toBeGreaterThan(0);

    store.discardJsonText();
    expect(store.getState().draft.jsonText).toBeUndefined();
  });

  it('accepts a config without effects', () => {
    const store = new LearnStore();
    store.setJsonText('{ "interactions": [] }');
    expect(store.getState().draft.config).toEqual({ interactions: [] });
    expect(store.getState().draft.jsonErrors).toBeUndefined();
  });

  it('resets only when asked, back to the starter and the first step', () => {
    const store = new LearnStore();
    retarget(store);
    store.goTo('effect');
    store.reset();
    expect(store.getState().draft.config).toEqual(getComponent('card')!.starter);
    expect(store.getState().draft.step).toBe('trigger');
  });

  it('starts blank and adds interactions, focusing the new one', () => {
    const store = new LearnStore();
    store.startBlank();
    expect(store.getState().draft.config).toEqual({ interactions: [] });
    store.addInteraction();
    store.goTo('effect');
    store.addInteraction();
    const { draft } = store.getState();
    expect(draft.config.interactions).toHaveLength(2);
    expect(draft.focus).toEqual({ interaction: 1, effect: 0 });
    expect(draft.step).toBe('trigger');
    expect(draft.lastEdit).toEqual([['interactions', 1]]);
  });

  it('keeps the focus on an interaction that exists', () => {
    const store = new LearnStore();
    store.setFocus({ interaction: 5, effect: 9 });
    expect(store.getState().draft.focus).toEqual({ interaction: 0, effect: 1 });
    store.setJsonText('{ "interactions": [] }');
    expect(store.getState().draft.focus).toEqual({ interaction: 0, effect: 0 });
  });

  it('brings the lesson back where it was left, edits, step and JSON in progress', () => {
    const storage = new MemoryStorage();
    const first = new LearnStore(storage);
    const { draft } = first.getState();
    first.apply(setScale(draft.config, draft.focus, 120));
    first.goTo('effect');
    first.setJsonText('{ oops');

    const second = new LearnStore(storage);
    const restored = second.getState().draft;
    expect(restored.step).toBe('effect');
    expect(restored.config.effects!['photo-zoom']).toMatchObject({
      keyframeEffect: { keyframes: [{}, { transform: 'scale(1.2)' }] },
    });
    expect(restored.jsonText).toBe('{ oops');
    expect(restored.jsonErrors?.[0]).toMatch(/Not valid JSON/);
  });

  it('starts over from the starter when a saved config no longer validates', () => {
    const storage = new MemoryStorage();
    storage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        lessonId: 'card',
        drafts: {
          card: {
            config: { interactions: [{ key: 'card', trigger: 'hover' }] },
            step: 'effect',
            focus: { interaction: 0, effect: 0 },
            lastEdit: [],
          },
        },
      }),
    );
    const { draft } = new LearnStore(storage).getState();
    expect(draft.config).toEqual(getComponent('card')!.starter);
    expect(draft.step).toBe('trigger');
  });

  it('ignores saved state it cannot read', () => {
    const storage = new MemoryStorage();
    storage.setItem(STORAGE_KEY, '{"lessonId":"card","drafts":{"card":{"config":{}}}}');
    expect(new LearnStore(storage).getState().draft.config).toEqual(getComponent('card')!.starter);
    storage.setItem(STORAGE_KEY, 'not json');
    expect(new LearnStore(storage).getState().lessonId).toBe('card');
  });

  it('keeps preview settings apart from the draft', () => {
    const store = new LearnStore();
    const seen = kinds(store);
    const config = store.getState().draft.config;
    store.setReducedMotion(true);
    store.toggleCode();
    expect(seen).toEqual(['runtime', 'view']);
    expect(store.getState().draft.config).toBe(config);
  });

  it('picks only on the step it belongs to and stops when the step or focus moves', () => {
    const store = new LearnStore();
    store.setPicking('target');
    expect(store.getState().picking).toBeNull();
    store.setPicking('source');
    expect(store.getState().picking).toBe('source');
    store.apply(
      setTarget(store.getState().draft.config, store.getState().draft.focus, 'card', 'card-title'),
    );
    expect(store.getState().picking).toBe('source');
    store.goTo('target');
    expect(store.getState().picking).toBeNull();
    store.setPicking('target');
    store.addInteraction();
    expect(store.getState().picking).toBeNull();
  });

  it('makes and undoes a lesson exercise, focusing the effect it is about', () => {
    const store = new LearnStore();
    store.openLesson('carousel');
    const seen = kinds(store);
    expect(store.exercise('caption-after-image')).toBe(true);
    const { draft } = store.getState();
    expect(draft.focus).toEqual({ interaction: 1, effect: 0 });
    expect(draft.config.interactions[1].trigger).toBe('animationEnd');
    expect(draft.lastEdit.map(pathLabel)).toContain('effects["image-settle"]');
    // Made already: making it again is refused and changes nothing.
    expect(store.exercise('caption-after-image')).toBe(false);
    expect(store.exercise('caption-after-image', true)).toBe(true);
    expect(store.getState().draft.config).toEqual(getComponent('carousel')!.starter);
    expect(store.getState().draft.focus).toEqual({ interaction: 0, effect: 0 });
    expect(store.exercise('no-such-exercise')).toBe(false);
    expect(seen).toEqual(['config', 'config']);
  });

  it('opens lessons whose starter runs a sequence on the sequence’s first effect', () => {
    const store = new LearnStore();
    store.openLesson('header');
    expect(store.getState().draft.focus).toEqual({ interaction: 0, effect: 0, sequence: 0 });
    store.setFocus({ interaction: 0, effect: 7, sequence: 0 });
    expect(store.getState().draft.focus).toEqual({ interaction: 0, effect: 1, sequence: 0 });
  });

  it('moves a saved focus from before sequences onto an effect that exists', () => {
    const storage = new MemoryStorage();
    const config = getComponent('header')!.starter;
    storage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        lessonId: 'header',
        drafts: {
          header: { config, step: 'target', focus: { interaction: 0, effect: 0 }, lastEdit: [] },
        },
      }),
    );
    const { draft } = new LearnStore(storage).getState();
    expect(draft.step).toBe('target');
    expect(draft.focus).toEqual({ interaction: 0, effect: 0, sequence: 0 });
  });

  it('simulates the page setting allowA11yTriggers, apart from the draft and per lesson', () => {
    const store = new LearnStore();
    const seen = kinds(store);
    const config = store.getState().draft.config;
    store.setA11yTriggers(false);
    store.setA11yTriggers(false);
    expect(store.getState().allowA11yTriggers).toBe(false);
    expect(store.getState().draft.config).toBe(config);
    store.openLesson('nav-menu');
    expect(store.getState().allowA11yTriggers).toBe(true);
    expect(seen).toEqual(['runtime', 'lesson']);
  });
});

describe('undo', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  function scale(store: LearnStore): number | undefined {
    const { draft } = store.getState();
    return readScale(resolvedEffect(draft.config, draft.focus));
  }

  function setPercent(store: LearnStore, percent: number) {
    const { draft } = store.getState();
    store.apply(setScale(draft.config, draft.focus, percent));
  }

  it('undoes and redoes guided edits, keeping the step', () => {
    const store = new LearnStore();
    const starter = store.getState().draft.config;
    expect(store.canUndo).toBe(false);
    retarget(store);
    store.goTo('effect');
    store.undo();
    expect(store.getState().draft.config).toBe(starter);
    expect(store.getState().draft.step).toBe('effect');
    expect(store.canRedo).toBe(true);
    store.redo();
    expect(store.getState().draft.config.interactions[0].effects![0].key).toBe('card-title');
    expect(store.canRedo).toBe(false);
  });

  it('undoes a run of edits to one field as one step, and separate runs separately', () => {
    vi.useFakeTimers();
    const store = new LearnStore();
    setPercent(store, 110);
    vi.advanceTimersByTime(COALESCE_MS / 2);
    setPercent(store, 115);
    vi.advanceTimersByTime(COALESCE_MS * 2);
    setPercent(store, 120);
    store.undo();
    expect(scale(store)).toBe(115);
    store.undo();
    expect(scale(store)).toBe(108);
    expect(store.canUndo).toBe(false);
  });

  it('never spends history on moving around the lesson', () => {
    vi.useFakeTimers();
    const store = new LearnStore();
    setPercent(store, 110);
    store.next();
    store.back();
    store.toggleCode(false);
    store.setReducedMotion(true);
    store.setFocus({ interaction: 0, effect: 1 });
    store.setFocus({ interaction: 0, effect: 0 });
    // Moving around ends the run: the next edit of the same field undoes on its own.
    setPercent(store, 120);
    store.undo();
    expect(scale(store)).toBe(110);
    store.undo();
    expect(scale(store)).toBe(108);
    expect(store.canUndo).toBe(false);
  });

  it('keeps one history per lesson', () => {
    const store = new LearnStore();
    retarget(store);
    store.openLesson('figure');
    expect(store.canUndo).toBe(false);
    store.openLesson('card');
    expect(store.canUndo).toBe(true);
  });

  it('undoes resets, blank starts and exercises', () => {
    const store = new LearnStore();
    retarget(store);
    const edited = store.getState().draft.config;
    store.startBlank();
    store.undo();
    expect(store.getState().draft.config).toBe(edited);
    store.reset();
    store.undo();
    expect(store.getState().draft.config).toBe(edited);
  });

  it('drops JSON that did not validate when undoing over it', () => {
    const store = new LearnStore();
    retarget(store);
    store.setJsonText('{ nope');
    store.undo();
    expect(store.getState().draft.jsonText).toBeUndefined();
  });

  it('refuses an edit that would not validate, keeping the last valid config', () => {
    const store = new LearnStore();
    const before = store.getState().draft.config;
    const seen = kinds(store);
    const errors = store.apply(setField(before, ['interactions', 0, 'trigger'], 'wiggle'));
    expect(errors.length).toBeGreaterThan(0);
    expect(store.getState().draft.config).toBe(before);
    expect(store.canUndo).toBe(false);
    expect(seen).toEqual([]);
  });

  it('undoes a trigger switch that converted effects in one step', () => {
    const store = new LearnStore();
    const { draft } = store.getState();
    const before = draft.config;
    const change = changeTrigger(before, draft.focus, 'viewProgress');
    expect(store.apply(change)).toEqual([]);
    store.undo();
    expect(store.getState().draft.config).toBe(before);
  });

  it('undoes two quick removals as two steps', () => {
    vi.useFakeTimers();
    const store = new LearnStore();
    const { focus } = store.getState().draft;
    const path = ['effects', 'photo-zoom'];
    store.apply(setField(store.getState().draft.config, [...path, 'delay'], 100));
    store.apply(setField(store.getState().draft.config, [...path, 'iterations'], 2));
    vi.advanceTimersByTime(COALESCE_MS * 2);
    store.apply(setField(store.getState().draft.config, [...path, 'delay'], undefined), focus);
    store.apply(setField(store.getState().draft.config, [...path, 'iterations'], undefined), focus);
    store.undo();
    expect(store.getState().draft.config.effects!['photo-zoom']).toMatchObject({ iterations: 2 });
    expect(store.getState().draft.config.effects!['photo-zoom']).not.toHaveProperty('delay');
    store.undo();
    expect(store.getState().draft.config.effects!['photo-zoom']).toMatchObject({
      delay: 100,
      iterations: 2,
    });
  });
});
