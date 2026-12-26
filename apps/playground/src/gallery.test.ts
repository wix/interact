// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { splitTextPlugin } from '@wix/splittext/plugin';
import type { InteractConfig } from '@wix/interact';
import {
  components,
  getComponent,
  isMultiple,
  keyElement,
  resolveElements,
  type ElementAddress,
} from '@wix/interact-scenes';
import { createComponentDraft, hasStarter } from './store/reducer';
import { validateConfig, hasErrors } from './model/validation';
import { retargetSplitParts } from './model/splitText';
import { toPlainConfig } from './model/operations';
import { decodeConfigPayload, parseRoute, routeHash } from './router';
import { PlaygroundStore } from './store/PlaygroundStore';
import { loadConfigText } from './utils/files';
import { ensurePresetsRegistered } from './interact/preset-registry';

afterEach(() => {
  document.body.innerHTML = '';
});

type Address = ElementAddress & { listItemSelector?: string };

/** Every interaction source with each effect target it drives, through sequences too. */
function starterAddresses(config: InteractConfig) {
  const pick = ({ key, listContainer, listItemSelector, selector }: Address): Address => ({
    key,
    listContainer,
    listItemSelector,
    selector,
  });
  return config.interactions.flatMap((interaction, i) => {
    const source = pick(interaction);
    const sequences = (interaction.sequences ?? []).flatMap((s) =>
      'effects' in s ? s.effects : (config.sequences?.[s.sequenceId]?.effects ?? []),
    );
    const effects = [...(interaction.effects ?? []), ...sequences];
    return effects.map((effect, j) => {
      const target = effect.key ? pick(effect) : { ...pick(effect), key: interaction.key };
      return { source, target, where: `interaction ${i} effect ${j}` };
    });
  });
}

describe('example starters', () => {
  ensurePresetsRegistered();

  it.each(components.filter((c) => c.starter).map((c) => [c.id, c] as const))(
    '%s starter validates without errors',
    (_id, component) => {
      const issues = validateConfig(createComponentDraft(component.id).config);
      expect(hasErrors(issues), JSON.stringify(issues)).toBe(false);
    },
  );

  it('copies the starter into a draft, so editing never changes it', () => {
    const hero = getComponent('hero-section')!;
    const draft = createComponentDraft('hero-section');
    expect(draft.config.interactions).toEqual(hero.starter!.interactions);
    expect(draft.config.interactions[0]).not.toBe(hero.starter!.interactions[0]);
    expect(draft.selection).toEqual({ path: ['interactions', 0] });
  });

  it('gives every example a working config, a gesture hint and a Try label', () => {
    for (const component of components) {
      expect(hasStarter(component.id), component.id).toBe(true);
      expect(component.gesture, component.id).toBeTruthy();
      expect(component.tryLabel, component.id).toBeTruthy();
    }
  });

  it('keeps starters plain JSON, so Copy JSON exports exactly what runs', () => {
    for (const component of components) {
      const starter = component.starter!;
      expect(JSON.parse(JSON.stringify(starter)), component.id).toEqual(starter);
      const exported = toPlainConfig(createComponentDraft(component.id).config);
      expect(exported, component.id).toEqual(starter);
    }
  });

  it.each(components.map((c) => [c.id, c] as const))(
    '%s starter resolves every source and target on its scene',
    (_id, component) => {
      const scope = document.createElement('div');
      scope.innerHTML = component.html;
      document.body.append(scope);
      for (const { source, target, where } of starterAddresses(component.starter!)) {
        const sources = resolveElements(scope, source);
        expect(sources.length, `${where} source`).toBeGreaterThan(0);
        // SplitText creates its part spans when the preview runs.
        if (target.selector?.includes('.split-')) continue;
        const targets = resolveElements(scope, target);
        expect(targets.length, `${where} target`).toBeGreaterThan(0);
        if (isMultiple(source) && target.listContainer && source.listContainer)
          expect(targets.length, `${where} pairs items`).toBe(sources.length);
      }
    },
  );

  it('header still opens the menu over setup, so paused Timeline and Pick reach its links', () => {
    const header = getComponent('header')!;
    const root = document.body.appendChild(document.createElement('div'));
    root.innerHTML = header.html;
    const cleanup = header.setup!(root);
    const button = root.querySelector('.header-menu')!;
    const panel = root.querySelector<HTMLElement>('.header-panel')!;
    expect([button.getAttribute('aria-expanded'), panel.inert]).toEqual(['false', true]);
    header.still!(root);
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(panel.hasAttribute('data-open')).toBe(true);
    expect(panel.inert).toBe(false);
    // The disclosure reads its state from aria-expanded, so Escape closes the opened still.
    root.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect([button.getAttribute('aria-expanded'), panel.inert]).toEqual(['false', true]);
    cleanup();
  });

  it('hero word reveal splits the headline and targets one span per word', () => {
    const hero = getComponent('hero-section')!;
    const scope = document.createElement('div');
    scope.innerHTML = hero.html;
    document.body.append(scope);
    const interaction = hero.starter!.interactions[0];
    const root = keyElement(scope, interaction.key!) as HTMLElement;
    const undo = splitTextPlugin(interaction.$splitText, { root });
    const selector = interaction.sequences![0] as { effects: { selector: string }[] };
    const words = resolveElements(scope, {
      key: interaction.key,
      selector: selector.effects[0].selector,
    });
    expect(words.map((w) => w.textContent!.trim())).toEqual(['Objects', 'shaped', 'by', 'water']);
    (undo as () => void)();
    expect(scope.querySelector('.hero-title')!.textContent).toBe('Objects shaped by water');
  });
});

describe('retargetSplitParts', () => {
  const interaction = {
    key: 'hero',
    effects: [{ selector: '.split-w', effectId: 'a' }, { key: 'other' }],
    sequences: [
      { offset: 90, effects: [{ effectId: 'rise', selector: '.hero-title .split-w' }] },
      { sequenceId: 'shared' },
    ],
  };

  it('moves word targets to characters in effects and inline sequences', () => {
    const patch = retargetSplitParts(interaction, 'words', 'chars');
    expect(patch.effects).toEqual([{ selector: '.split-c', effectId: 'a' }, { key: 'other' }]);
    expect(patch.sequences).toEqual([
      { offset: 90, effects: [{ effectId: 'rise', selector: '.hero-title .split-c' }] },
      { sequenceId: 'shared' },
    ]);
  });

  it('keeps targets whose parts are still produced', () => {
    expect(retargetSplitParts(interaction, 'words', ['words', 'chars'])).toEqual({});
  });

  it('moves a removed part to the one that remains', () => {
    const patch = retargetSplitParts(interaction, ['words', 'chars'], ['chars']);
    expect((patch.effects as { selector?: string }[])[0].selector).toBe('.split-c');
  });

  it('leaves targets when the new part is ambiguous or the split is cleared', () => {
    expect(retargetSplitParts(interaction, 'words', ['chars', 'lines'])).toEqual({});
    expect(retargetSplitParts(interaction, 'words', [])).toEqual({});
  });

  it('does not touch similar class names', () => {
    const patch = retargetSplitParts({ effects: [{ selector: '.split-wide' }] }, 'words', 'chars');
    expect(patch).toEqual({});
  });
});

describe('routes', () => {
  it('opens known examples in try or edit mode and falls back to the gallery', () => {
    expect(parseRoute('#/try/hero-section')).toEqual({
      view: 'editor',
      id: 'hero-section',
      mode: 'try',
    });
    expect(parseRoute('#/edit/card')).toEqual({ view: 'editor', id: 'card', mode: 'edit' });
    expect(parseRoute('#/edit/missing')).toEqual({ view: 'gallery' });
    expect(parseRoute('')).toEqual({ view: 'gallery' });
  });

  it('round-trips', () => {
    for (const hash of ['#/', '#/try/hero-section', '#/edit/carousel'])
      expect(routeHash(parseRoute(hash))).toBe(hash);
  });
});

/** What the learn app writes: UTF-8, then base64url. */
function payload(text: string): string {
  const binary = String.fromCharCode(...new TextEncoder().encode(text));
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

describe('handed-over configs', () => {
  const config = {
    interactions: [
      { key: 'card', trigger: 'hover', effects: [{ key: 'card-title', effectId: 'é→✓' }] },
    ],
  };
  const json = JSON.stringify(config);

  it('reads a config from an edit route, any character included', () => {
    expect(parseRoute(`#/edit/card?config=${payload(json)}`)).toEqual({
      view: 'editor',
      id: 'card',
      mode: 'edit',
      config: json,
    });
    expect(decodeConfigPayload(payload('✓'))).toBe('✓');
  });

  it('opens the example alone when the payload does not decode', () => {
    expect(parseRoute('#/edit/card?config=@@')).toEqual({ view: 'gallery' });
    expect(parseRoute('#/edit/card?config=_w')).toEqual({
      view: 'editor',
      id: 'card',
      mode: 'edit',
    });
  });

  it('takes a config only on edit routes of known examples', () => {
    expect(parseRoute(`#/try/card?config=${payload(json)}`)).toEqual({ view: 'gallery' });
    expect(parseRoute(`#/edit/missing?config=${payload(json)}`)).toEqual({ view: 'gallery' });
  });

  it('never writes the config back into the address', () => {
    expect(routeHash(parseRoute(`#/edit/card?config=${payload(json)}`))).toBe('#/edit/card');
  });

  it('loads a valid config undoably and opens invalid text in the JSON panel', () => {
    const store = new PlaygroundStore();
    const valid = JSON.stringify({
      interactions: [
        {
          key: 'card-grid',
          trigger: 'click',
          effects: [{ duration: 300, keyframeEffect: { name: 'x', keyframes: [{ opacity: 0 }] } }],
        },
      ],
    });
    expect(loadConfigText(store, valid)).toBe(true);
    expect(store.getState().config.interactions[0].trigger).toBe('click');
    expect(store.canUndo).toBe(true);
    expect(loadConfigText(store, '{"interactions": 3}')).toBe(false);
    expect(store.getState().jsonDraft?.text).toBe('{"interactions": 3}');
    expect(store.getState().bottomPanel).toBe('json');
    expect(store.getState().config.interactions[0].trigger).toBe('click');
  });
});
