import { test, expect } from '@playwright/test';
import { ViewSourcePage } from '../pages/view-source-page';
import { VIEW_SOURCE_IDS } from '../constants/view-source';

test.describe('View Source of a Container', () => {
  let viewSourcePage: ViewSourcePage;

  // Both panels are at the same place of the sticky stage, so only their steps tell them apart
  const expectPanelsToFollowTheirSteps = async (firstPanelId: string, secondPanelId: string) => {
    await viewSourcePage.scrollToPartOfStep(VIEW_SOURCE_IDS.firstStep, 0.5);
    await expect(async () => {
      expect(await viewSourcePage.getOpacity(firstPanelId)).toBeCloseTo(0.5, 1);
      expect(await viewSourcePage.getOpacity(secondPanelId)).toBe(0);
    }).toPass();

    await viewSourcePage.scrollToPartOfStep(VIEW_SOURCE_IDS.secondStep, 0.5);
    await expect(async () => {
      expect(await viewSourcePage.getOpacity(firstPanelId)).toBe(1);
      expect(await viewSourcePage.getOpacity(secondPanelId)).toBeCloseTo(0.5, 1);
    }).toPass();
  };

  test.describe('Default Runtime', () => {
    test.beforeEach(async ({ page }) => {
      viewSourcePage = new ViewSourcePage(page);
      await viewSourcePage.goto();

      const supportsNative = await viewSourcePage.supportsNativeViewTimeline();
      test.skip(!supportsNative, 'Native ViewTimeline is required for view-progress ranges.');
    });

    test('should drive each WAAPI animation by the step of its panel', async () => {
      await expectPanelsToFollowTheirSteps(
        VIEW_SOURCE_IDS.firstPanelWaapi,
        VIEW_SOURCE_IDS.secondPanelWaapi,
      );
    });

    test('should drive each CSS animation by the step of its panel', async () => {
      await expectPanelsToFollowTheirSteps(
        VIEW_SOURCE_IDS.firstPanelCss,
        VIEW_SOURCE_IDS.secondPanelCss,
      );
    });
  });

  test.describe('Forced Non-Native Runtime', () => {
    test.beforeEach(async ({ page }) => {
      await page.addInitScript(() => {
        Object.defineProperty(window, 'ViewTimeline', {
          value: undefined,
          writable: true,
          configurable: true,
        });
      });
      viewSourcePage = new ViewSourcePage(page);
      await viewSourcePage.goto();
    });

    test('should create scroll scenes on the step of each panel', async () => {
      await expectPanelsToFollowTheirSteps(
        VIEW_SOURCE_IDS.firstPanelWaapi,
        VIEW_SOURCE_IDS.secondPanelWaapi,
      );
    });
  });
});
