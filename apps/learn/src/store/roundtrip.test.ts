import { describe, expect, it } from 'vitest';
import type { InteractConfig } from '@wix/interact';
import { everyField } from '../../../playground/src/test/everyField';
import { parseRoute } from '../../../playground/src/router';
import { LearnStore, STORAGE_KEY } from './LearnStore';
import { plainConfig, setEffectField } from '../model/draft';
import { formatJson } from '../model/json';
import { playgroundHandoff } from '../model/handoff';
import { checkConfig } from '../model/validate';

/**
 * The playground's fixture: every serializable field Interact accepts, with the falsy values
 * where "drop the default" logic loses data, an unknown plugin and a container condition.
 */
const fixture = () => structuredClone(everyField) as InteractConfig;
const exported = (store: LearnStore) =>
  JSON.parse(JSON.stringify(plainConfig(store.getState().draft.config), null, 2));

class MemoryStorage implements Storage {
  private data = new Map<string, string>();
  get length() {
    return this.data.size;
  }
  clear() {
    this.data.clear();
  }
  getItem(key: string) {
    return this.data.get(key) ?? null;
  }
  key(index: number) {
    return [...this.data.keys()][index] ?? null;
  }
  removeItem(key: string) {
    this.data.delete(key);
  }
  setItem(key: string, value: string) {
    this.data.set(key, value);
  }
}

describe('config round-trips', () => {
  it('starts from a fixture the learn app accepts as it is', () => {
    const result = checkConfig(fixture());
    expect(result.ok ? [] : result.errors).toEqual([]);
  });

  it('exports what Edit JSON took in, field for field', () => {
    const store = new LearnStore(null);
    expect(store.setJsonText(JSON.stringify(fixture()))).toBe(true);
    expect(exported(store)).toEqual(fixture());
    // The JSON panel shows the same text Copy writes.
    expect(JSON.parse(formatJson(plainConfig(store.getState().draft.config)).text)).toEqual(
      fixture(),
    );
  });

  it('imports a file losslessly and as one undo step', () => {
    const store = new LearnStore(null);
    const before = exported(store);
    expect(store.importJson(JSON.stringify(fixture(), null, 2))).toBe(true);
    expect(exported(store)).toEqual(fixture());
    expect(store.getState().draft.config.interactions[0].$analytics).toEqual({
      event: 'hover',
      sample: 0,
    });
    expect(store.getState().draft.config.conditions?.roomy).toEqual({
      type: 'container',
      predicate: '(min-width: 400px)',
    });
    store.undo();
    expect(exported(store)).toEqual(before);
  });

  it('opens a file that does not validate in Edit JSON, keeping the running config', () => {
    const store = new LearnStore(null);
    const before = store.getState().draft.config;
    const broken = { ...fixture(), interactions: [{ key: 'card', trigger: 'hovr' }] };
    expect(store.importJson(JSON.stringify(broken))).toBe(false);
    const { draft, jsonMode } = store.getState();
    expect(jsonMode).toBe('edit');
    expect(draft.config).toBe(before);
    expect(draft.jsonIssues?.[0].path.slice(0, 3)).toEqual(['interactions', 0, 'trigger']);
    expect(store.canUndo).toBe(false);
  });

  it('leaves every other field alone when a guided edit changes one, and undo restores it', () => {
    const store = new LearnStore(null);
    store.setJsonText(JSON.stringify(fixture()));
    const { config, focus } = store.getState().draft;
    expect(store.apply(setEffectField(config, focus, 'duration', 450))).toEqual([]);
    const expected = fixture();
    // The first interaction's first effect is inline, so that is where the duration goes.
    (expected.interactions[0].effects![0] as { duration?: number }).duration = 450;
    expect(exported(store)).toEqual(expected);
    store.undo();
    expect(exported(store)).toEqual(fixture());
  });

  it('comes back unchanged after a reload, with JSON in progress kept aside', () => {
    const storage = new MemoryStorage();
    const first = new LearnStore(storage);
    first.setJsonText(JSON.stringify(fixture()));
    first.setJsonText('{ "interactions": [ ');
    const second = new LearnStore(storage);
    expect(exported(second)).toEqual(fixture());
    expect(second.getState().draft.jsonText).toBe('{ "interactions": [ ');
    expect(second.getState().draft.jsonIssues?.[0].text).toMatch(/Not valid JSON/);
    // What is saved is the draft, never the problems worked out from it.
    expect(storage.getItem(STORAGE_KEY)).not.toContain('jsonIssues');
  });

  it('opens in the playground exactly as exported', () => {
    const handoff = playgroundHandoff('card', fixture());
    expect(handoff.inLink).toBe(true);
    expect(JSON.parse(handoff.json)).toEqual(fixture());
    const route = parseRoute(handoff.href.slice(handoff.href.indexOf('#')));
    expect(route).toMatchObject({ view: 'editor', id: 'card', mode: 'edit' });
    expect(JSON.parse((route as { config?: string }).config!)).toEqual(fixture());
  });

  it('drops only what the runtime writes and empty registries on export', () => {
    const config = fixture();
    (config.interactions[0].effects![0] as Record<string, unknown>).interactionId = 'runtime-1';
    const bare: InteractConfig = { interactions: [], effects: {}, sequences: {}, conditions: {} };
    expect(plainConfig(config)).toEqual(fixture());
    expect(plainConfig(bare)).toEqual({ interactions: [] });
  });
});
