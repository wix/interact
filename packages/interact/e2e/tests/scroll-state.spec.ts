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
    });
  }
});
