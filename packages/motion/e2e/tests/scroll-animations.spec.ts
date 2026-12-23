import { test, expect } from '@playwright/test';
import { ScrollPage } from '../pages/scroll-page';
import { waitForWindowPlayState } from '../utils/animation-helpers';
import { SCROLL_IDS, SCROLL_SELECTORS } from '../constants/scroll';

test.describe('Scroll-Driven Animations', () => {
  test.describe('Default Runtime', () => {
    let scrollPage: ScrollPage;

    test.beforeEach(async ({ page }) => {
      scrollPage = new ScrollPage(page);
      await scrollPage.goto();
    });

    test('should animate based on scroll progress', async () => {
      const initialState = await scrollPage.getElementVisualState(
        SCROLL_SELECTORS.viewProgressTarget,
      );

      await scrollPage.scrollElementIntoView(SCROLL_SELECTORS.viewProgressTarget);
      await expect(async () => {
        const scrolledState = await scrollPage.getElementVisualState(
          SCROLL_SELECTORS.viewProgressTarget,
        );
        expect(scrolledState).not.toBeNull();
        expect(scrolledState?.opacity).not.toBe(initialState?.opacity);
        expect(scrolledState?.transform).not.toBe(initialState?.transform);
      }).toPass();
    });

    test('should run native customEffect for scroll-driven animation', async () => {
      const supportsNative = await scrollPage.supportsNativeViewTimeline();
      test.skip(!supportsNative, 'Native ViewTimeline is required for this customEffect flow.');

      await scrollPage.scrollTo(0);
      const before = await scrollPage.getNativeCustomValues();

      await scrollPage.scrollElementIntoView(SCROLL_SELECTORS.nativeCustomTarget);

      await expect(async () => {
        const after = await scrollPage.getNativeCustomValues();
        expect(after.progress).toBeGreaterThan(before.progress);
        expect(after.shift).toBeGreaterThan(before.shift);
      }).toPass();
    });

    test('should follow a view-progress range with a viewport unit', async () => {
      const supportsNative = await scrollPage.supportsNativeViewTimeline();
      test.skip(!supportsNative, 'Native ViewTimeline is required for view-progress ranges.');

      await scrollPage.scrollToHalfOfViewportRange();

      await expect(async () => {
        const viewportRange = await scrollPage.getRangeTargetState(SCROLL_IDS.viewportRangeTarget);
        expect(viewportRange.opacity).toBeCloseTo(0.5, 1);
      }).toPass();
    });

    test('should handle destroy cleanup properly', async ({ page }) => {
      await scrollPage.destroyScrubScene();
      await waitForWindowPlayState(page, 'scrubScene', ['idle'], 5000);

      const playState = await scrollPage.getScrubScenePlayState();
      expect(playState).toBe('idle');
    });
  });

  test.describe('Forced Non-Native Runtime', () => {
    let scrollPage: ScrollPage;

    test.beforeEach(async ({ page }) => {
      await page.addInitScript(() => {
        Object.defineProperty(window, 'ViewTimeline', {
          value: undefined,
          writable: true,
          configurable: true,
        });
      });
      scrollPage = new ScrollPage(page);
      await scrollPage.goto();
    });

    test('should run getScrubScene polyfill flow for keyframe effects', async () => {
      const sceneMode = await scrollPage.getScrubSceneMode();
      expect(sceneMode).toBe('polyfill');

      const initialState = await scrollPage.getElementVisualState(
        SCROLL_SELECTORS.scrubSceneTarget,
      );

      await scrollPage.scrollElementIntoView(SCROLL_SELECTORS.scrubSceneTarget);

      await expect(async () => {
        const scrolledState = await scrollPage.getElementVisualState(
          SCROLL_SELECTORS.scrubSceneTarget,
        );
        expect(scrolledState).not.toBeNull();
        expect(scrolledState?.opacity).not.toBe(initialState?.opacity);
        expect(scrolledState?.transform).not.toBe(initialState?.transform);
      }).toPass();
    });
  });

  test.describe('Viewport Units Rejected in WAAPI Ranges', () => {
    let scrollPage: ScrollPage;

    test.beforeEach(async ({ page }) => {
      await page.addInitScript(() => {
        for (const range of ['rangeStart', 'rangeEnd']) {
          const descriptor = Object.getOwnPropertyDescriptor(Animation.prototype, range);
          if (!descriptor?.set) {
            continue;
          }

          Object.defineProperty(Animation.prototype, range, {
            ...descriptor,
            set(value: unknown) {
              if (typeof value === 'string' && /\d[sld]?v(h|w|i|b|min|max)\b/.test(value)) {
                throw new TypeError('Type error');
              }
              descriptor.set!.call(this, value);
            },
          });
        }
      });
      scrollPage = new ScrollPage(page);
      await scrollPage.goto();
    });

    test('should follow a view-progress range with a viewport unit from CSS', async () => {
      const supportsNative = await scrollPage.supportsNativeViewTimeline();
      test.skip(!supportsNative, 'Native ViewTimeline is required for view-progress ranges.');

      await scrollPage.scrollToHalfOfViewportRange();

      await expect(async () => {
        const viewportRange = await scrollPage.getRangeTargetState(SCROLL_IDS.viewportRangeTarget);
        expect(viewportRange.animation).toBe('css');
        expect(viewportRange.opacity).toBeCloseTo(0.5, 1);
      }).toPass();
    });

    test('should keep a view-progress range with percentages only native', async () => {
      const supportsNative = await scrollPage.supportsNativeViewTimeline();
      test.skip(!supportsNative, 'Native ViewTimeline is required for view-progress ranges.');

      const { top } = await scrollPage.getRangeTargetState(SCROLL_IDS.percentageRangeTarget);
      await scrollPage.scrollTo(top);

      await expect(async () => {
        const percentageRange = await scrollPage.getRangeTargetState(
          SCROLL_IDS.percentageRangeTarget,
        );
        expect(percentageRange.animation).toBe('native');
        expect(percentageRange.opacity).toBeGreaterThan(0);
        expect(percentageRange.opacity).toBeLessThan(1);
      }).toPass();
    });
  });
});
