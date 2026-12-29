import { test, expect } from '@playwright/test';
import { ScrollStatePage, type ScrollStateMode } from '../pages/scroll-state-page';

const MODES: [string, ScrollStateMode][] = [
  ['runtime', {}],
  ['runtime, custom elements', { web: true }],
  ['generated CSS', { css: true }],
  ['generated CSS, custom elements', { css: true, web: true }],
  ['reduced motion', { reduced: true }],
  ['generated CSS, reduced motion', { css: true, reduced: true }],
];

test.describe('scrollState trigger', () => {
  for (const [name, mode] of MODES) {
    test(`plays every case in both scroll directions (${name})`, async ({ page }) => {
      const scrollStatePage = new ScrollStatePage(page);
      await scrollStatePage.goto(mode);
      await scrollStatePage.addListItems();

      expect(await scrollStatePage.runAll()).toEqual([]);

      // #p2 only has cases the generated CSS plays
      if (!mode.css) {
        expect(await scrollStatePage.listenersOf('#p2')).not.toEqual([]);
      } else if (await scrollStatePage.supportsScrollStateCSS()) {
        expect(await scrollStatePage.runtimeOnCSSTargets()).toEqual([]);
        expect(await scrollStatePage.listenersOf('#p2')).toEqual([]);
      }
    });
  }

  for (const [name, mode] of MODES.filter(([, { reduced }]) => !reduced)) {
    test(`switches to the effects of a new breakpoint while past the offset (${name})`, async ({
      page,
    }) => {
      const scrollStatePage = new ScrollStatePage(page);
      await page.setViewportSize({ width: 1280, height: 720 });
      await scrollStatePage.goto(mode);
      await scrollStatePage.scrollRootBy(500);

      // r-gate: an override from 1000px wide, r-media: an interaction from 1300px wide, both past an offset of 300
      for (const width of [1280, 900, 1400, 1280]) {
        await page.setViewportSize({ width, height: 720 });
        await expect
          .poll(() => scrollStatePage.statuses(['r-gate', 'r-media']), { timeout: 5_000 })
          .toEqual({ 'r-gate': 'pass', 'r-media': 'pass' });
      }
    });
  }
});
