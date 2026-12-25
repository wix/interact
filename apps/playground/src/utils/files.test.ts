// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PlaygroundStore } from '../store/PlaygroundStore';
import { undo } from '../store/actions';
import { toPlainConfig } from '../model/operations';
import { importConfigFile } from './files';

afterEach(() => vi.restoreAllMocks());

/** Answers the file dialog `importConfigFile()` opens with one file holding `text`. */
function choose(text: string | null) {
  vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(function (
    this: HTMLInputElement,
  ) {
    if (text === null) {
      this.dispatchEvent(new Event('cancel'));
      return;
    }
    // jsdom's File has no text(); importConfigFile() reads nothing else.
    const file = { name: 'config.json', text: () => Promise.resolve(text) };
    Object.defineProperty(this, 'files', { value: [file] });
    this.dispatchEvent(new Event('change'));
  });
}

describe('Import JSON', () => {
  it('loads a valid file, without an effects map, as one undoable edit', async () => {
    const store = new PlaygroundStore();
    const before = store.getState().config;
    const input = {
      interactions: [
        {
          key: 'grid',
          trigger: 'click',
          $custom: { a: 1 },
          effects: [{ duration: 200, namedEffect: { type: 'FadeIn' } }],
        },
      ],
    };
    choose(JSON.stringify(input));
    expect(await importConfigFile(store)).toBe(true);
    expect(toPlainConfig(store.getState().config)).toEqual(input);
    expect(store.getState().previewConfig).toBe(store.getState().config);
    expect(store.getState().bottomPanel).not.toBe('json');
    store.dispatch(undo());
    expect(store.getState().config).toEqual(before);
  });

  it.each([
    ['broken JSON', '{"interactions": ['],
    ['a config without interactions', '{"effects": {}}'],
    ['an invalid effect', '{"interactions":[{"key":"grid","trigger":"hover","effects":[null]}]}'],
    [
      'an interaction without motion',
      '{"interactions":[{"key":"grid","trigger":"hover","effects":[]}]}',
    ],
  ])('opens %s in the JSON panel and keeps the working config', async (_name, text) => {
    const store = new PlaygroundStore();
    const before = store.getState();
    choose(text);
    expect(await importConfigFile(store)).toBe(true);
    const after = store.getState();
    expect(after.config).toBe(before.config);
    expect(after.previewConfig).toBe(before.previewConfig);
    expect(after.jsonDraft?.text).toBe(text);
    expect(after.jsonDraft?.issues.some((i) => i.severity === 'error')).toBe(true);
    expect(after.bottomPanel).toBe('json');
    expect(store.canUndo).toBe(false);
  });

  it('changes nothing when the dialog is cancelled', async () => {
    const store = new PlaygroundStore();
    const before = store.getState();
    choose(null);
    expect(await importConfigFile(store)).toBe(false);
    expect(store.getState()).toBe(before);
  });
});
