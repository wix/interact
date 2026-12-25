import { describe, expect, it } from 'vitest';
import { editContext, fieldPath } from '../model/editing';
import { toPlainConfig } from '../model/operations';
import { hasErrors, parseConfigText } from '../model/validation';
import { PlaygroundStore } from './PlaygroundStore';
import { createComponentDraft, editedExamples } from './reducer';
import { components } from '@wix/interact-scenes';
import {
  detach,
  duplicate,
  makeShared,
  move,
  redo,
  remove,
  rename,
  resetToStarter,
  selectComponent,
  setConfig,
  setField,
  setJsonDraft,
  undo,
} from './actions';

const effect = {
  duration: 300,
  namedEffect: { type: 'FadeIn' },
  $custom: { flags: [false, 0, null] },
};
const inline = {
  interactions: [
    {
      key: 'card',
      trigger: 'hover',
      $analytics: { event: 'open' },
      effects: [{ selector: '.title', ...effect }],
    },
  ],
};
const first = ['interactions', 0, 'effects', 0];
const second = ['interactions', 0, 'effects', 1];

function load(input: unknown) {
  const { config, issues } = parseConfigText(JSON.stringify(input));
  expect(hasErrors(issues), JSON.stringify(issues)).toBe(false);
  const store = new PlaygroundStore();
  store.dispatch(setConfig(config!));
  return store;
}

describe('config round trips', () => {
  it('preserves unknown plugins through inline → shared → inline without exporting editor state', () => {
    const store = load(inline);
    expect(store.getState().issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: 'EXTERNAL_PLUGIN',
          severity: 'info',
          path: [...first, '$custom'],
        }),
        expect.objectContaining({
          code: 'EXTERNAL_PLUGIN',
          path: ['interactions', 0, '$analytics'],
        }),
      ]),
    );
    store.dispatch(makeShared(first, 'fade'));
    const shared = toPlainConfig(store.getState().config);
    expect(shared.effects).toEqual({ fade: effect });
    expect(shared.interactions[0].effects).toEqual([{ selector: '.title', effectId: 'fade' }]);
    const imported = load(shared);
    imported.dispatch(remove(['effects', 'fade']));
    expect(toPlainConfig(imported.getState().config)).toEqual(inline);
  });

  it('keeps overrides and targeting on the exact usage across reorder, rename and detach', () => {
    const store = load(inline);
    store.dispatch(makeShared(first, 'fade'));
    store.dispatch(duplicate(first));
    const local = editContext(store.getState().config, { path: second })!;
    expect(local.scope).toBe('local');
    store.dispatch(setField(fieldPath(local, 'duration'), 600));
    const shared = editContext(store.getState().config, { path: second, scope: 'shared' })!;
    store.dispatch(setField(fieldPath(shared, 'selector'), '.caption'));
    store.dispatch(setField(fieldPath(shared, 'duration'), 400));
    store.dispatch(move(second, 0));
    expect(store.getState().selection?.path).toEqual(first);
    store.dispatch(rename('effects', 'fade', 'reveal'));
    store.dispatch(detach(first));
    const plain = toPlainConfig(store.getState().config);
    expect(plain.effects).toEqual({ reveal: { ...effect, duration: 400 } });
    expect(plain.interactions[0].effects).toEqual([
      { ...effect, selector: '.caption', duration: 600 },
      { effectId: 'reveal', selector: '.title' },
    ]);
    expect(toPlainConfig(load(plain).getState().config)).toEqual(plain);
  });

  it('retains nested effects when sharing and detaching a sequence', () => {
    const input = {
      interactions: [
        { key: 'card', trigger: 'click', sequences: [{ delay: 100, effects: [effect] }] },
      ],
    };
    const path = ['interactions', 0, 'sequences', 0];
    const store = load(input);
    store.dispatch(makeShared(path, 'intro'));
    const restored = load(toPlainConfig(store.getState().config));
    restored.dispatch(remove(['sequences', 'intro']));
    expect(toPlainConfig(restored.getState().config)).toEqual(input);
  });
});

describe('draft isolation', () => {
  it.each([
    '{',
    'null',
    '{"interactions":[null]}',
    '{"interactions":[{"effects":{}}]}',
    '{"interactions":[{"key":"card","trigger":"hover","effects":[null]}]}',
    '{"interactions":[],"sequences":{"bad":null}}',
  ])('rejects %s without changing the working config', (text) => {
    const store = new PlaygroundStore();
    const before = store.getState().config;
    const { config, issues } = parseConfigText(text);
    expect(config).toBeUndefined();
    expect(hasErrors(issues)).toBe(true);
    store.dispatch(setJsonDraft({ text, issues }));
    expect(store.getState().jsonDraft?.text).toBe(text);
    expect(store.getState().config).toBe(before);
    expect(store.getState().previewConfig).toBe(before);
  });

  it('links invalid SplitText fields and retains the last working preview until corrected', () => {
    const store = load(inline);
    const before = store.getState().previewConfig;
    const path = [...first, '$splitText'];
    store.dispatch(setField(path, { container: '.title', type: 'invalid' }));
    expect(store.getState().issues).toContainEqual(
      expect.objectContaining({
        code: 'SPLIT_TEXT',
        severity: 'error',
        path: [...path, 'type'],
      }),
    );
    expect(store.getState().previewConfig).toBe(before);
    store.dispatch(setField(path, { container: '.title', type: 'words' }));
    expect(store.getState().previewConfig).toBe(store.getState().config);
  });

  it('keeps each example’s last working preview while another example is open', () => {
    const store = load(inline);
    const working = store.getState().previewConfig;
    store.dispatch(setField([...first, 'duration'], -5));
    expect(hasErrors(store.getState().issues)).toBe(true);
    store.dispatch(selectComponent('card'));
    store.dispatch(selectComponent('card-grid'));
    expect(hasErrors(store.getState().issues)).toBe(true);
    expect(store.getState().previewConfig).toBe(working);
  });

  it('restores each component’s edits and undo stack independently', () => {
    const store = load(inline);
    store.dispatch(setField([...first, 'duration'], 800));
    store.dispatch(selectComponent('card'));
    expect(store.canUndo).toBe(false);
    store.dispatch(selectComponent('card-grid'));
    const edited = store.getState().config;
    store.dispatch(undo());
    expect(toPlainConfig(store.getState().config)).toEqual(inline);
    store.dispatch(redo());
    expect(store.getState().config).toEqual(edited);
  });
});

describe('every example', () => {
  it('keeps its edits and undo history while the others are opened and edited', () => {
    const store = new PlaygroundStore();
    const ids = components.map((c) => c.id);
    expect(ids).toHaveLength(8);
    // Gallery → Customize → edit → Back, for each example in turn.
    for (const id of ids) {
      store.dispatch(selectComponent(id));
      store.dispatch(setField(['interactions', 0, 'conditions'], [`edited-${id}`]));
    }
    expect(editedExamples(store.getState()).sort()).toEqual([...ids].sort());
    for (const id of [...ids].reverse()) {
      store.dispatch(selectComponent(id));
      expect(store.getState().config.interactions[0].conditions, id).toEqual([`edited-${id}`]);
      expect(store.canUndo, id).toBe(true);
      store.dispatch(undo());
      expect(toPlainConfig(store.getState().config), id).toEqual(
        toPlainConfig(createComponentDraft(id).config),
      );
      store.dispatch(redo());
    }
    expect(editedExamples(store.getState())).toHaveLength(8);
  });
});

describe('reset to starter', () => {
  it('restores the active example’s starter as one undoable step, and only when it differs', () => {
    const store = new PlaygroundStore();
    const starter = toPlainConfig(store.getState().config);
    expect(editedExamples(store.getState())).toEqual([]);

    store.dispatch(setField(['interactions', 0, 'trigger'], 'click'));
    store.dispatch(selectComponent('hero-section'));
    store.dispatch(setConfig({ interactions: [] }));
    expect(editedExamples(store.getState()).sort()).toEqual(['card-grid', 'hero-section']);

    store.dispatch(selectComponent('card-grid'));
    store.dispatch(resetToStarter());
    expect(toPlainConfig(store.getState().config)).toEqual(starter);
    expect(store.getState().selection).toEqual({ path: ['interactions', 0] });
    expect(editedExamples(store.getState())).toEqual(['hero-section']);

    const before = store.getState();
    store.dispatch(resetToStarter());
    expect(store.getState()).toBe(before);

    store.dispatch(undo());
    expect(store.getState().config.interactions[0].trigger).toBe('click');
  });

  it('ignores key order, so removing a field and setting it back is not an edit', () => {
    const store = new PlaygroundStore();
    const trigger = store.getState().config.interactions[0].trigger;
    store.dispatch(setField(['interactions', 0, 'trigger'], undefined));
    store.dispatch(setField(['interactions', 0, 'trigger'], trigger));
    expect(editedExamples(store.getState())).toEqual([]);
  });
});

describe('export', () => {
  it('exports an import without an effects map as it came, after an unrelated edit', () => {
    const input = {
      interactions: [
        {
          key: 'card',
          trigger: 'hover',
          $tracking: { event: 'card-hover' },
          effects: [
            { duration: 300, keyframeEffect: { name: 'k', keyframes: [{ opacity: 0.5 }] } },
          ],
        },
      ],
    };
    const store = load(input);
    store.dispatch(setField(['interactions', 0, 'effects', 0, 'duration'], 450));
    const plain = toPlainConfig(store.getState().config) as Record<string, unknown>;
    expect(Object.keys(plain)).toEqual(['interactions']);
    expect(plain.interactions).toEqual([
      {
        ...input.interactions[0],
        effects: [{ ...input.interactions[0].effects[0], duration: 450 }],
      },
    ]);
  });
});

describe('container conditions', () => {
  it('warns that Interact does not evaluate a used container condition', () => {
    const store = load({
      conditions: {
        wide: { type: 'container', predicate: '(min-width: 400px)' },
        idle: { type: 'container', predicate: '(min-width: 1px)' },
      },
      interactions: [{ ...inline.interactions[0], conditions: ['wide'] }],
    });
    const warnings = store.getState().issues.filter((i) => i.code === 'CONTAINER_CONDITION');
    expect(warnings).toEqual([
      expect.objectContaining({ path: ['conditions', 'wide', 'type'], severity: 'warning' }),
    ]);
    expect(store.getState().previewConfig).toBe(store.getState().config);
  });
});
