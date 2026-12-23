// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { InteractConfig } from '@wix/interact';
import { store } from '../../store/PlaygroundStore';
import { resetConfig, select, setConfig } from '../../store/actions';
import { toPlainConfig } from '../../model/operations';
import { hasErrors, validateConfig } from '../../model/validation';
import { getAt, setAt, type ConfigPath } from '../../model/paths';
import { ensurePresetsRegistered } from '../../interact/preset-registry';
import { everyField } from '../../test/everyField';
import {
  change,
  control,
  deepAll,
  fieldKeys,
  groups,
  importInspector,
  mount,
  open,
  unmountAll,
} from '../../test/dom';

// jsdom doesn't implement constructable stylesheet replacement or scrolling.
vi.hoisted(() => {
  CSSStyleSheet.prototype.replaceSync ??= () => {};
  Element.prototype.scrollIntoView ??= () => {};
});

beforeAll(async () => {
  ensurePresetsRegistered();
  await importInspector();
  await import('../sidebar/pg-interaction-list');
});
afterEach(unmountAll);

type Obj = Record<string, unknown>;
const fixture = () => structuredClone(everyField) as InteractConfig;
const exported = () => toPlainConfig(store.getState().config);

/** Every node the inspector edits in a config, with the editor that shows it. */
function nodes(config: InteractConfig): { tag: string; path: ConfigPath }[] {
  const found: { tag: string; path: ConfigPath }[] = [];
  const sequence = (path: ConfigPath, seq: Obj) => {
    found.push({ tag: 'sequence-editor', path });
    (seq.effects as Obj[] | undefined)?.forEach((_, j) =>
      found.push({ tag: 'effect-editor', path: [...path, 'effects', j] }),
    );
  };
  for (const id of Object.keys(config.conditions ?? {}))
    found.push({ tag: 'condition-editor', path: ['conditions', id] });
  for (const id of Object.keys(config.effects ?? {}))
    found.push({ tag: 'effect-editor', path: ['effects', id] });
  for (const [id, seq] of Object.entries(config.sequences ?? {}))
    sequence(['sequences', id], seq as Obj);
  config.interactions.forEach((interaction, i) => {
    found.push({ tag: 'interaction-editor', path: ['interactions', i] });
    interaction.effects?.forEach((_, j) =>
      found.push({ tag: 'effect-editor', path: ['interactions', i, 'effects', j] }),
    );
    interaction.sequences?.forEach((seq, j) => {
      const path = ['interactions', i, 'sequences', j];
      if ('effects' in seq) sequence(path, seq as Obj);
      else found.push({ tag: 'sequence-editor', path });
    });
  });
  return found;
}

/** The keys of `values` that the editor has no control for. */
function uncovered(el: HTMLElement, values: Obj): string[] {
  const root = el.shadowRoot!;
  const keys = fieldKeys(root);
  const within = (tag: string, inner: Obj) => {
    const host = deepAll(root, tag)[0];
    if (!host) return Object.keys(inner);
    const found = fieldKeys(host.shadowRoot!);
    return Object.keys(inner).filter((key) => !found.has(key));
  };
  return Object.entries(values).flatMap(([key, value]): string[] => {
    switch (key) {
      // Lists of child nodes: each child is checked on its own.
      case 'effects':
      case 'sequences':
        return [];
      // References: the header names the shared definition.
      case 'effectId':
      case 'sequenceId':
        return root.textContent!.includes(`“${value}”`) ? [] : [key];
      case 'keyframeEffect':
        return deepAll(root, 'pg-keyframe-editor').length ? [] : [key];
      case 'transition':
      case 'transitionProperties':
        return deepAll(root, 'pg-transition-effect-editor').length ? [] : [key];
      case 'namedEffect': {
        const { type: _type, ...params } = value as Obj;
        return within('pg-named-effect-picker', params).map((p) => `namedEffect.${p}`);
      }
      case 'params':
        return within('pg-trigger-editor', value as Obj).map((p) => `params.${p}`);
      case '$splitText':
        return within('pg-plugin-editor', value as Obj).map((p) => `$splitText.${p}`);
      default:
        if (key.startsWith('$'))
          return deepAll(root, `.raw[data-field="${key}"]`).length ? [] : [key];
        return keys.has(key) ? [] : [key];
    }
  });
}

describe('every built-in field', () => {
  it('fixture is a valid config, and exports unchanged', () => {
    const config = fixture();
    expect(hasErrors(validateConfig(config))).toBe(false);
    store.dispatch(setConfig(config));
    expect(exported()).toEqual(everyField);
  });

  it.each(nodes(fixture()).map((n) => [n.path.join('.'), n] as const))(
    '%s: every field set on it has a control',
    (_label, { tag, path }) => {
      const el = open(tag, fixture(), path);
      const values = getAt(everyField, path) as Obj;
      expect(uncovered(el, values)).toEqual([]);
    },
  );
});

/**
 * Each case changes one control the way a person would and expects the export to differ in that
 * field only. Editors that rewrite a whole object (keyframes, transitions, SplitText, preset and
 * trigger parameters) are where sibling values could be lost.
 */
describe('an unrelated edit keeps every other field', () => {
  const effect0 = ['interactions', 0, 'effects', 0];
  type Case = {
    name: string;
    tag: string;
    path: ConfigPath;
    scope?: 'local' | 'shared';
    edit: (root: ShadowRoot) => void;
    expect: [ConfigPath, unknown];
  };
  const cases: Case[] = [
    {
      name: 'trigger parameter',
      tag: 'interaction-editor',
      path: ['interactions', 4],
      edit: (root) => change(control(root, 'threshold'), '0.5'),
      expect: [['interactions', 4, 'params', 'threshold'], 0.5],
    },
    {
      name: 'pointer parameter',
      tag: 'interaction-editor',
      path: ['interactions', 6],
      edit: (root) => change(control(root, 'axis'), 'y'),
      expect: [['interactions', 6, 'params', 'axis'], 'y'],
    },
    {
      name: 'timed duration',
      tag: 'effect-editor',
      path: effect0,
      edit: (root) => change(control(root, 'duration'), '450'),
      expect: [[...effect0, 'duration'], 450],
    },
    {
      name: 'keyframe value beside per-frame offset, easing and composite',
      tag: 'effect-editor',
      path: effect0,
      edit: (root) => {
        const editor = deepAll(root, 'pg-keyframe-editor')[0].shadowRoot!;
        change(
          editor.querySelector('[data-kf="1"] [data-field="value"][data-prop="transform"]')!,
          'scale(1)',
        );
      },
      expect: [[...effect0, 'keyframeEffect', 'keyframes', 1, 'transform'], 'scale(1)'],
    },
    {
      name: 'keyframe metadata',
      tag: 'effect-editor',
      path: effect0,
      edit: (root) => {
        const editor = deepAll(root, 'pg-keyframe-editor')[0].shadowRoot!;
        change(editor.querySelector('[data-kf="0"] [data-meta="easing"]')!, 'linear');
      },
      expect: [[...effect0, 'keyframeEffect', 'keyframes', 0, 'easing'], 'linear'],
    },
    {
      name: 'SplitText option',
      tag: 'interaction-editor',
      path: ['interactions', 0],
      edit: (root) => change(control(root, 'wordGlue'), 'adjacent'),
      expect: [['interactions', 0, '$splitText', 'wordGlue'], 'adjacent'],
    },
    {
      name: 'SplitText on an effect',
      tag: 'effect-editor',
      path: effect0,
      edit: (root) => change(control(root, 'container'), '.caption'),
      expect: [[...effect0, '$splitText', 'container'], '.caption'],
    },
    {
      name: 'shared transition property',
      tag: 'effect-editor',
      path: ['interactions', 1, 'effects', 0],
      edit: (root) => {
        const editor = deepAll(root, 'pg-transition-effect-editor')[0].shadowRoot!;
        change(editor.querySelector('[data-index="1"] [data-key="value"]')!, 'white');
      },
      expect: [
        ['interactions', 1, 'effects', 0, 'transition', 'styleProperties', 1, 'value'],
        'white',
      ],
    },
    {
      name: 'shared transition timing',
      tag: 'effect-editor',
      path: ['interactions', 1, 'effects', 0],
      edit: (root) => change(control(root, 'duration'), '250'),
      expect: [['interactions', 1, 'effects', 0, 'transition', 'duration'], 250],
    },
    {
      name: 'per-property transition timing',
      tag: 'effect-editor',
      path: ['interactions', 2, 'effects', 0],
      edit: (root) => {
        const editor = deepAll(root, 'pg-transition-effect-editor')[0].shadowRoot!;
        change(editor.querySelector('[data-index="1"] [data-key="duration"]')!, '150');
      },
      expect: [['interactions', 2, 'effects', 0, 'transitionProperties', 1, 'duration'], 150],
    },
    {
      name: 'preset parameter',
      tag: 'effect-editor',
      path: ['interactions', 6, 'effects', 1],
      edit: (root) => change(control(root, 'perspective'), '600'),
      expect: [['interactions', 6, 'effects', 1, 'namedEffect', 'perspective'], 600],
    },
    {
      name: 'scroll range offset',
      tag: 'effect-editor',
      path: ['interactions', 5, 'effects', 0],
      edit: (root) => change(control(root, 'rangeEnd.offset'), '30'),
      expect: [['interactions', 5, 'effects', 0, 'rangeEnd', 'offset'], { value: 30, unit: 'px' }],
    },
    {
      name: 'pointer smoothing',
      tag: 'effect-editor',
      path: ['interactions', 6, 'effects', 0],
      edit: (root) => change(control(root, 'transitionDuration'), '120'),
      expect: [['interactions', 6, 'effects', 0, 'transitionDuration'], 120],
    },
    {
      name: 'override on a shared effect usage',
      tag: 'effect-editor',
      path: ['interactions', 0, 'effects', 1],
      scope: 'local',
      edit: (root) => change(control(root, 'delay'), '100'),
      expect: [['interactions', 0, 'effects', 1, 'delay'], 100],
    },
    {
      name: 'shared effect definition',
      tag: 'effect-editor',
      path: ['interactions', 0, 'effects', 1],
      scope: 'shared',
      edit: (root) => change(control(root, 'easing'), 'linear'),
      expect: [['effects', 'fade', 'easing'], 'linear'],
    },
    {
      name: 'override on a shared sequence usage',
      tag: 'sequence-editor',
      path: ['interactions', 0, 'sequences', 0],
      scope: 'local',
      edit: (root) => change(control(root, 'offset'), '60'),
      expect: [['interactions', 0, 'sequences', 0, 'offset'], 60],
    },
    {
      name: 'inline sequence stagger',
      tag: 'sequence-editor',
      path: ['interactions', 3, 'sequences', 0],
      edit: (root) => change(control(root, 'offsetEasing'), 'linear'),
      expect: [['interactions', 3, 'sequences', 0, 'offsetEasing'], 'linear'],
    },
    {
      name: 'condition predicate',
      tag: 'condition-editor',
      path: ['conditions', 'open'],
      edit: (root) => change(control(root, 'predicate'), '[aria-expanded="true"]'),
      expect: [['conditions', 'open', 'predicate'], '[aria-expanded="true"]'],
    },
    {
      name: 'reduced-motion policy',
      tag: 'interaction-editor',
      path: ['interactions', 0],
      edit: (root) => change(control(root, 'reducedMotionPolicy'), 'cancel'),
      expect: [['interactions', 0, 'reducedMotionPolicy'], 'cancel'],
    },
  ];

  it.each(cases.map((c) => [c.name, c] as const))('%s', (_name, c) => {
    const el = open(c.tag, fixture(), c.path, undefined, c.scope);
    c.edit(el.shadowRoot!);
    const [path, value] = c.expect;
    expect(exported()).toEqual(setAt(structuredClone(everyField), path, value));
    store.dispatch({ type: 'UNDO' });
    expect(exported()).toEqual(everyField);
  });
});

describe('blank and imported configs', () => {
  const imported = {
    conditions: { desktop: { type: 'media', predicate: '(min-width: 768px)' } },
    effects: { shared: { duration: 400, namedEffect: { type: 'FadeIn' } } },
    interactions: [
      {
        key: 'grid',
        trigger: 'viewEnter',
        conditions: ['desktop'],
        $splitText: { container: 'h1', type: 'chars' },
        effects: [{ effectId: 'shared' }],
        sequences: [{ effects: [{ duration: 300, namedEffect: { type: 'FadeIn' } }] }],
      },
    ],
  };

  /** What the inspector offers for a node: its groups, fields and sub-editors. */
  function controls(tag: string, path: ConfigPath): string[] {
    store.dispatch(select({ path }));
    const el = mount(tag);
    const editors = ['pg-named-effect-picker', 'pg-plugin-editor', 'pg-trigger-editor'].filter(
      (sub) => deepAll(el.shadowRoot!, sub).length,
    );
    const result = [...groups(el), ...[...fieldKeys(el.shadowRoot!)].sort(), ...editors];
    el.remove();
    return result;
  }

  it('reach the same controls, so a blank start can build what an import holds', () => {
    store.dispatch(setConfig(imported as InteractConfig));
    const paths = {
      interaction: ['interactions', 0],
      shared: ['interactions', 0, 'effects', 0],
      sequence: ['interactions', 0, 'sequences', 0],
      nested: ['interactions', 0, 'sequences', 0, 'effects', 0],
    };
    const fromImport = {
      interaction: controls('interaction-editor', paths.interaction),
      shared: controls('effect-editor', paths.shared),
      sequence: controls('sequence-editor', paths.sequence),
      nested: controls('effect-editor', paths.nested),
    };

    // Build the same structure from blank with the buttons a person would use.
    store.dispatch(resetConfig());
    const list = mount('interaction-list');
    list.shadowRoot!.querySelector<HTMLButtonElement>('[data-act="add-interaction"]')!.click();
    const interaction = mount('interaction-editor').shadowRoot!;
    change(control(interaction, 'trigger'), 'viewEnter');
    interaction.querySelector<HTMLButtonElement>('[data-add-effect="time"]')!.click();
    store.dispatch(select({ path: paths.interaction }));
    interaction.querySelector<HTMLButtonElement>('[data-act="add-sequence"]')!.click();
    store.dispatch(select({ path: paths.interaction }));
    interaction.querySelector<HTMLButtonElement>('[data-act="new-condition"]')!.click();
    deepAll(interaction, '[data-act="add-split"]')[0].dispatchEvent(
      new MouseEvent('click', { bubbles: true, composed: true }),
    );
    store.dispatch(select({ path: paths.shared }));
    const effect = mount('effect-editor').shadowRoot!;
    effect.querySelector<HTMLButtonElement>('[data-act="share"]')!.click();
    unmountAll();

    const built = store.getState().config;
    expect(built.interactions[0]).toMatchObject({
      trigger: 'viewEnter',
      conditions: [expect.any(String)],
      $splitText: expect.objectContaining({ type: 'chars' }),
      effects: [{ effectId: expect.any(String) }],
      sequences: [{ effects: [expect.any(Object)] }],
    });
    expect({
      interaction: controls('interaction-editor', paths.interaction),
      shared: controls('effect-editor', paths.shared),
      sequence: controls('sequence-editor', paths.sequence),
      nested: controls('effect-editor', paths.nested),
    }).toEqual(fromImport);
  });
});
