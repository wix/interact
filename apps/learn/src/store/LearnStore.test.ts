// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { getComponent } from '@wix/interact-scenes';
import { LearnStore, STORAGE_KEY, type ChangeKind } from './LearnStore';
import { setScale, setTarget } from '../model/draft';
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
});
