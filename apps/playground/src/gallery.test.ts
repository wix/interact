// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { splitTextPlugin } from '@wix/splittext/plugin';
import { components, getComponent, keyElement, resolveElements } from './library';
import { createComponentDraft, hasStarter } from './store/reducer';
import { validateConfig, hasErrors } from './model/validation';
import { retargetSplitParts } from './model/splitText';
import { parseRoute, routeHash } from './router';
import { ensurePresetsRegistered } from './interact/preset-registry';

afterEach(() => {
  document.body.innerHTML = '';
});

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

  it('offers Try only where a working config exists', () => {
    expect(hasStarter('hero-section')).toBe(true);
    expect(hasStarter('card-grid')).toBe(true);
    expect(hasStarter('figure')).toBe(false);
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
