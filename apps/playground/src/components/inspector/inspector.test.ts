// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import * as presets from '@wix/motion-presets';
import { createBinding, type SubEditor } from './binding';
import { editContext } from '../../model/editing';
import { defaultEffect, TRIGGERS } from '../../model/entities';
import { store } from '../../store/PlaygroundStore';
import { selectPath, setConfig } from '../../store/actions';
import { targetSpecs } from './pg-effect-editor';
import { presetCatalog } from '../../interact/preset-registry';
import './pg-trigger-editor';
import './pg-scrub-effect-editor';
import './pg-transition-effect-editor';
import './pg-named-effect-picker';
import './pg-plugin-editor';
import './pg-keyframe-editor';
import './pg-policy-editor';
import './pg-condition-editor';
import './pg-sequence-editor';

// jsdom doesn't implement constructable stylesheet replacement.
vi.hoisted(() => {
  CSSStyleSheet.prototype.replaceSync ??= () => {};
});

const interaction = ['interactions', 0];
const usage = [...interaction, 'effects', 0];

function render(tag: string, trigger: string, effect = defaultEffect('time'), path = usage) {
  const node = { key: 'card', trigger, effects: [effect] };
  store.dispatch(setConfig({ interactions: [node] } as Parameters<typeof setConfig>[0]));
  const state = store.getState();
  const editor = document.createElement(`pg-${tag}`) as SubEditor;
  editor.binding = createBinding(state, editContext(state.config, { path })!);
  return editor.shadowRoot!;
}

function labels(root: ParentNode) {
  return Array.from(root.querySelectorAll('.field-label label'), (label) => label.textContent);
}

describe('inspector controls', () => {
  const params: Record<string, string[]> = {
    hover: [],
    click: [],
    interest: [],
    activate: [],
    viewProgress: [],
    viewEnter: ['Visible amount', 'Viewport inset', 'Safe for tall elements'],
    pointerMove: ['Tracks the pointer over', 'Axis'],
    animationEnd: ['After this shared effect ends'],
  };

  it('exposes exactly the supported triggers', () => {
    expect(TRIGGERS.map((t) => t.value).sort()).toEqual(Object.keys(params).sort());
  });

  it('offers free selectors and list addressing for sources and targets', () => {
    for (const source of [null, 'card']) {
      const fields = targetSpecs(store.getState(), source).map((spec) => spec.key);
      expect(fields).toEqual(
        expect.arrayContaining(['key', 'selector', 'listContainer', 'listItemSelector']),
      );
    }
  });

  it('renders stagger timing and the referenced condition editor', () => {
    store.dispatch(
      setConfig({
        interactions: [],
        sequences: { intro: { effects: [], conditions: ['wide'] } },
        conditions: { wide: { type: 'media', predicate: '(min-width: 800px)' } },
      }),
    );
    store.dispatch(selectPath(['sequences', 'intro']));
    const sequence = document.body.appendChild(document.createElement('pg-sequence-editor'));
    const timing = labels(sequence.shadowRoot!.querySelector('.timing')!);
    const plays = labels(sequence.shadowRoot!.querySelector('.plays')!);
    sequence.remove();
    expect(timing).toEqual(['Delay', 'Offset between effects', 'Offset easing']);
    expect(plays).toEqual(['Plays']);

    store.dispatch(selectPath(['conditions', 'wide']));
    const condition = document.body.appendChild(document.createElement('pg-condition-editor'));
    const fields = labels(condition.shadowRoot!);
    condition.remove();
    expect(fields).toEqual(['Id', 'Type', 'Predicate']);
  });

  it.each(Object.entries(params))('renders parameters for %s', (trigger, fields) => {
    const root = render('trigger-editor', trigger, undefined, interaction);
    expect(labels(root.querySelector('.params')!)).toEqual(fields);
    expect(root.querySelector<HTMLElement>('.scroll')!.hidden).toBe(!trigger.startsWith('view'));
  });

  it('writes numeric timing edits via the bound field', () => {
    const root = render('time-effect-editor', 'hover');
    expect(labels(root)).toEqual([
      'Duration',
      'Delay',
      'Easing',
      'Iterations',
      'Fill',
      'Alternate direction',
      'Reversed',
      'Composite',
    ]);
    const duration = root.querySelector<HTMLInputElement>('input[type=number]')!;
    duration.value = '750';
    duration.dispatchEvent(new Event('change', { bubbles: true }));
    expect(store.getState().previewConfig.interactions[0].effects?.[0]).toMatchObject({
      duration: 750,
    });
  });

  it('separates scroll ranges from pointer smoothing', () => {
    const scroll = labels(render('scrub-effect-editor', 'viewProgress', defaultEffect('scrub')));
    const pointer = labels(render('scrub-effect-editor', 'pointerMove', defaultEffect('scrub')));
    expect(scroll).toEqual(
      expect.arrayContaining(['Start range', 'Start offset', 'End range', 'End offset']),
    );
    expect(scroll).not.toContain('Smoothing');
    expect(pointer).toEqual(
      expect.arrayContaining(['Center on target', 'Smoothing', 'Smoothing easing']),
    );
    expect(pointer).not.toContain('Start range');
  });

  it('converts shared timing to per-property timing without losing styles', () => {
    const root = render('transition-effect-editor', 'click', defaultEffect('state'));
    root.querySelector<HTMLButtonElement>('[data-format="perProperty"]')!.click();
    expect(store.getState().config.interactions[0].effects?.[0]).toEqual({
      stateAction: 'toggle',
      transitionProperties: [
        { name: 'transform', value: 'scale(1.05)', duration: 300, easing: 'ease' },
      ],
    });
  });

  it('renders CSS properties and frame metadata', () => {
    const root = render('keyframe-editor', 'hover', {
      duration: 500,
      keyframeEffect: { name: 'fade', keyframes: [{ opacity: 0 }, { opacity: 1 }] },
    });
    expect(root.querySelectorAll('[data-prop="opacity"][data-field="value"]')).toHaveLength(2);
    for (const name of ['offset', 'easing', 'composite'])
      expect(root.querySelectorAll(`[data-meta="${name}"]`)).toHaveLength(2);
  });

  it('exposes SplitText options and matching part selectors', () => {
    const root = render('plugin-editor', 'hover', {
      ...defaultEffect('time'),
      $splitText: { container: '.title', type: 'words' },
    });
    expect(labels(root)).toEqual([
      'Text container',
      'Split into',
      'Nesting',
      'Hide until split',
      'Accessibility',
      'Keep hidden original text',
      'data-content attribute',
      'Punctuation',
      'Index CSS variables',
      'Re-split on resize',
      'Ignore selector',
      'Wrapper class',
      'Wrapper style',
      'Wrapper attributes',
    ]);
    expect(root.querySelector('[data-selector=".split-w"]')).not.toBeNull();
  });

  it('offers inherited and explicit motion policies', () => {
    const root = render('policy-editor', 'hover');
    expect(Array.from(root.querySelectorAll('option'), (o) => o.value)).toEqual(
      expect.arrayContaining(['', 'collapse', 'ignore', 'cancel']),
    );
  });
});

describe('preset picker', () => {
  it('covers every export and all five categories', () => {
    expect(presetCatalog.map((p) => p.name).sort()).toEqual(Object.keys(presets).sort());
    expect(new Set(presetCatalog.map((p) => p.category))).toEqual(
      new Set(['Entrance', 'Ongoing', 'Scroll', 'Background scroll', 'Mouse']),
    );
  });

  it.each(presetCatalog)('renders every $name schema parameter', ({ name, category }) => {
    const timed = category === 'Entrance' || category === 'Ongoing';
    const trigger = timed ? 'click' : category === 'Mouse' ? 'pointerMove' : 'viewProgress';
    const root = render('named-effect-picker', trigger, {
      ...defaultEffect(timed ? 'time' : 'scrub'),
      namedEffect: { type: name },
    });
    const preset = presets[name as keyof typeof presets];
    expect(labels(root)).toEqual(Object.keys('schema' in preset ? (preset.schema ?? {}) : {}));
    expect(root.querySelector<HTMLSelectElement>('.presets')!.value).toBe(name);
    expect(!!root.querySelector('.meta .error')).toBe(name === 'CustomMouse');
  });

  it('filters incompatible presets and explains disabled choices when showing all', () => {
    const root = render('named-effect-picker', 'hover');
    expect(root.querySelector('option[value="FadeScroll"]')).toBeNull();
    const showAll = root.querySelector<HTMLInputElement>('.show-all')!;
    showAll.checked = true;
    showAll.dispatchEvent(new Event('change'));
    const scroll = root.querySelector<HTMLOptionElement>('option[value="FadeScroll"]')!;
    expect(scroll.disabled).toBe(true);
    expect(scroll.textContent).toContain('viewProgress');
    const search = root.querySelector<HTMLInputElement>('input[type=search]')!;
    search.value = 'fadein';
    search.dispatchEvent(new Event('input'));
    expect(
      Array.from(root.querySelectorAll('.presets option'), (o) => o.getAttribute('value')),
    ).toEqual(['FadeIn']);
  });
});
