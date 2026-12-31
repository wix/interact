import type { Page } from '@playwright/test';
import { BaseFixturePage } from './base-fixture-page';
import { scrollTo } from '../utils/scroll-helpers';

type FixtureWindow = {
  supportsViewTimeline: boolean;
};

export class ViewSourcePage extends BaseFixturePage {
  constructor(page: Page) {
    super(page);
  }

  async goto(): Promise<void> {
    await this.navigate('view-source');
  }

  supportsNativeViewTimeline() {
    return this.page.evaluate(() => (window as unknown as FixtureWindow).supportsViewTimeline);
  }

  /** Scroll to a part (0 to 1) of the scroll that the step covers the viewport for. */
  async scrollToPartOfStep(id: string, part: number): Promise<void> {
    const y = await this.page.evaluate(
      ({ id_, part_ }) => {
        const { top, height } = document.getElementById(id_)!.getBoundingClientRect();
        return window.scrollY + top + (height - window.innerHeight) * part_;
      },
      { id_: id, part_: part },
    );
    await scrollTo(this.page, y);
  }

  getOpacity(id: string): Promise<number> {
    return this.page.evaluate(
      (id_) => Number(getComputedStyle(document.getElementById(id_)!).opacity),
      id,
    );
  }
}
