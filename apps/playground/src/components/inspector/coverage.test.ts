// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { store } from '../../store/PlaygroundStore';
import { select, selectComponent } from '../../store/actions';
import {
  change,
  deepAll,
  fieldKeys,
  groups,
  importInspector,
  mount,
  open,
  unmountAll,
} from '../../test/dom';
import type { PgInteractionEditor } from './pg-interaction-editor';

// jsdom doesn't implement constructable stylesheet replacement or scrolling.
vi.hoisted(() => {
  CSSStyleSheet.prototype.replaceSync ??= () => {};
  Element.prototype.scrollIntoView ??= () => {};
});

beforeAll(importInspector);
afterEach(unmountAll);

const conditions = { wide: { type: 'media' as const, predicate: '(min-width: 800px)' } };

const TARGET = ['key', 'selector', 'listContainer', 'listItemSelector'];
const PLAYBACK = ['easing', 'iterations', 'fill', 'alternate', 'reversed', 'composite'];

/**
 * Fields that `@wix/interact` accepts in JSON. Left out on purpose: `interactionId` (a runtime id
 * the playground strips on export) and `customEffect` (a function; kept, flagged, never run).
 */
describe('every serializable field has a control', () => {
  it('interactions: trigger, element, motion lists, conditions, policy and plugins', () => {
    const el = open(
      'interaction-editor',
      {
        conditions,
        interactions: [
          { key: 'card', trigger: 'viewEnter', effects: [], $splitText: { container: 'h1' } },
        ],
      },
      ['interactions', 0],
    );
    const root = el.shadowRoot!;
    expect(groups(el)).toEqual(['trigger', 'target', 'motion', 'conditions', 'accessibility']);
    const keys = fieldKeys(root);
    for (const key of ['trigger', ...TARGET, 'conditions', 'reducedMotionPolicy'])
      expect(keys, key).toContain(key);
    // `params` per trigger are checked in inspector.test.ts.
    expect(root.querySelector('pg-trigger-editor')).not.toBeNull();
    expect(root.querySelector('[data-add-effect]')).not.toBeNull();
    expect(root.querySelector('[data-act="add-sequence"]')).not.toBeNull();
    // `$<name>` fields: SplitText's form, plus raw JSON for any other plugin.
    expect(deepAll(root, '.split-form [data-key]').length).toBeGreaterThan(0);
    expect(deepAll(root, '[data-act="add-field"]')).toHaveLength(1);
  });

  it('time effects: target, playback, how the trigger plays them and both sources', () => {
    const config = {
      conditions,
      interactions: [
        {
          key: 'card',
          trigger: 'hover',
          effects: [
            { duration: 300, namedEffect: { type: 'FadeIn' } },
            { duration: 300, keyframeEffect: { name: 'k', keyframes: [{ opacity: 0 }] } },
          ],
        },
      ],
    };
    const el = open('effect-editor', config, ['interactions', 0, 'effects', 0]);
    expect(groups(el)).toEqual(['trigger', 'target', 'motion', 'conditions', 'accessibility']);
    const keys = fieldKeys(el.shadowRoot!);
    for (const key of [
      ...TARGET,
      'triggerType',
      'duration',
      'delay',
      ...PLAYBACK,
      'conditions',
      'reducedMotionPolicy',
    ])
      expect(keys, key).toContain(key);
    expect(el.shadowRoot!.querySelector('pg-named-effect-picker')).not.toBeNull();
    // `effectId`: an inline effect can become shared (and then renamed or detached).
    expect(el.shadowRoot!.querySelector('[data-act="share"]')).not.toBeNull();

    const keyframes = open('effect-editor', config, ['interactions', 0, 'effects', 1]);
    expect(keyframes.shadowRoot!.querySelector('pg-keyframe-editor')).not.toBeNull();
  });

  it('scrub effects: scroll ranges, pointer centering and smoothing', () => {
    const effect = { keyframeEffect: { name: 'k', keyframes: [{ opacity: 0 }] } };
    const scroll = open(
      'effect-editor',
      { interactions: [{ key: 'card', trigger: 'viewProgress', effects: [effect] }] },
      ['interactions', 0, 'effects', 0],
    );
    const scrollKeys = fieldKeys(scroll.shadowRoot!);
    for (const key of ['rangeStart', 'rangeEnd', ...PLAYBACK])
      expect(scrollKeys, key).toContain(key);

    const pointer = open(
      'effect-editor',
      { interactions: [{ key: 'card', trigger: 'pointerMove', effects: [effect] }] },
      ['interactions', 0, 'effects', 0],
    );
    const pointerKeys = fieldKeys(pointer.shadowRoot!);
    for (const key of ['centeredToTarget', 'transitionDuration', 'transitionEasing'])
      expect(pointerKeys, key).toContain(key);
  });

  it('state effects: action and both transition formats', () => {
    const el = open(
      'effect-editor',
      {
        interactions: [
          {
            key: 'card',
            trigger: 'click',
            effects: [
              {
                stateAction: 'toggle',
                transition: { duration: 200, styleProperties: [{ name: 'opacity', value: '0' }] },
              },
            ],
          },
        ],
      },
      ['interactions', 0, 'effects', 0],
    );
    const editor = el.shadowRoot!.querySelector('pg-transition-effect-editor')!;
    const keys = fieldKeys(editor.shadowRoot!);
    for (const key of ['stateAction', 'duration', 'delay', 'easing'])
      expect(keys, key).toContain(key);
    expect(editor.shadowRoot!.querySelector('[data-format="perProperty"]')).not.toBeNull();
    // State effects play while the state is on: no `triggerType`.
    expect(fieldKeys(el.shadowRoot!.querySelector('.plays')!)).not.toContain('triggerType');
  });

  it('sequences: stagger, playback, effects, conditions and policy; usages cannot set playback', () => {
    const sequence = { offset: 100, effects: [{ duration: 300, namedEffect: { type: 'FadeIn' } }] };
    const config = {
      conditions,
      sequences: { intro: sequence },
      interactions: [
        { key: 'card', trigger: 'viewEnter', sequences: [sequence, { sequenceId: 'intro' }] },
        { key: 'card', trigger: 'click', sequences: [{ sequenceId: 'intro' }] },
      ],
    };
    const inline = open('sequence-editor', config, ['interactions', 0, 'sequences', 0]);
    expect(groups(inline)).toEqual(['trigger', 'motion', 'conditions', 'accessibility']);
    const keys = fieldKeys(inline.shadowRoot!);
    for (const key of [
      'delay',
      'offset',
      'offsetEasing',
      'triggerType',
      'conditions',
      'reducedMotionPolicy',
    ])
      expect(keys, key).toContain(key);
    expect(inline.shadowRoot!.querySelector('[data-act="add-effect"]')).not.toBeNull();

    // Two usages default to overriding here, where `triggerType` isn't allowed.
    const usage = open('sequence-editor', config, ['interactions', 0, 'sequences', 1]);
    const usageKeys = fieldKeys(usage.shadowRoot!);
    for (const key of ['delay', 'offset', 'offsetEasing', 'conditions', 'reducedMotionPolicy'])
      expect(usageKeys, key).toContain(key);
    expect(usageKeys).not.toContain('triggerType');
  });

  it('SplitText: every serializable option', () => {
    const el = open(
      'interaction-editor',
      { interactions: [{ key: 'card', trigger: 'viewEnter', $splitText: { container: 'h1' } }] },
      ['interactions', 0],
    );
    const keys = fieldKeys(el.shadowRoot!, 'pg-plugin-editor');
    // Left out: `segmenter`, `bidiResolver`, `onSplit` and a function `ignore` are code.
    for (const key of [
      'container',
      'type',
      'nested',
      'hideUntilReady',
      'aria',
      'preserveText',
      'contentAttribute',
      'wordGlue',
      'partIndexing',
      'autoSplit',
      'ignore',
      'wrapperClass',
      'wrapperStyle',
      'wrapperAttrs',
    ])
      expect(keys, key).toContain(key);
  });
});

describe('inspector groups', () => {
  it('summarize collapsed groups in their headings', () => {
    const el = open(
      'effect-editor',
      {
        conditions,
        interactions: [
          {
            key: 'card',
            trigger: 'hover',
            effects: [{ duration: 1, namedEffect: { type: 'FadeIn' }, conditions: ['wide'] }],
          },
        ],
      },
      ['interactions', 0, 'effects', 0],
    );
    const meta = (group: string) =>
      el.shadowRoot!.querySelector(`[data-section="${group}"] .group-meta`)!.textContent;
    expect(meta('trigger')).toBe('Hover');
    expect(meta('motion')).toBe('FadeIn');
    expect(meta('conditions')).toBe('wide');
    expect(meta('accessibility')).toBe('Reduced motion: collapse');
  });

  it('creates a condition and applies it to the node in one undoable step', () => {
    const el = open(
      'effect-editor',
      {
        interactions: [
          {
            key: 'card',
            trigger: 'hover',
            effects: [{ duration: 1, namedEffect: { type: 'FadeIn' } }],
          },
        ],
      },
      ['interactions', 0, 'effects', 0],
    );
    el.shadowRoot!.querySelector<HTMLButtonElement>('[data-act="new-condition"]')!.click();
    const { config } = store.getState();
    expect(config.conditions).toEqual({
      desktop: { type: 'media', predicate: '(min-width: 768px)' },
    });
    expect(config.interactions[0].effects![0].conditions).toEqual(['desktop']);
    store.dispatch({ type: 'UNDO' });
    expect(store.getState().config.conditions).toBeUndefined();
  });

  it('notes how hover, click and pointer move reach keyboard users', () => {
    const note = (trigger: string) =>
      open('interaction-editor', { interactions: [{ key: 'card', trigger, effects: [] }] }, [
        'interactions',
        0,
      ])
        .shadowRoot!.querySelector('.access-note')!
        .textContent!.trim();
    expect(note('hover')).toMatch(/keyboard focus.*allowA11yTriggers/);
    expect(note('click')).toMatch(/Enter and Space.*allowA11yTriggers/);
    expect(note('pointerMove')).toMatch(/no keyboard/);
    expect(note('interest')).toBe('');
  });

  it('hero Customize: opens Target and focuses “Split into”', () => {
    store.dispatch(selectComponent('hero-section'));
    store.dispatch({ type: 'RESET_TO_STARTER' });
    store.dispatch(select({ path: ['interactions', 0] }));
    const el = mount('interaction-editor') as PgInteractionEditor;
    const target = el.shadowRoot!.querySelector<HTMLDetailsElement>('[data-section="target"]')!;
    target.open = false;
    expect(el.revealSplitText()).toBe(true);
    expect(target.open).toBe(true);
    const plugin = target.querySelector('pg-plugin-editor')!;
    const focused = plugin.shadowRoot!.activeElement as HTMLInputElement;
    expect(focused?.type).toBe('checkbox');
    expect(focused.value).toBe('chars');

    // Checking chars makes a multi-level split, which changes the form's help text and rebuilds
    // it: keyboard focus must stay on the box so Tab can go on to “words”.
    change(focused, true);
    expect(store.getState().config.interactions[0].$splitText).toMatchObject({
      type: ['chars', 'words'],
    });
    const after = plugin.shadowRoot!.activeElement as HTMLInputElement;
    expect([after?.value, after?.checked]).toEqual(['chars', true]);
    expect(after).not.toBe(focused);
    store.dispatch(selectComponent('card-grid'));
  });
});
