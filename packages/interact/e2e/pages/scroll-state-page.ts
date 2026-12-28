import type { Page } from '@playwright/test';

/** How the fixture runs Interact: by the runtime alone or beside `generate()` CSS, by elements or custom elements. */
export type ScrollStateMode = {
  css?: boolean;
  web?: boolean;
  reduced?: boolean;
};

type FixtureWindow = {
  __runAll(): Promise<string[]>;
};

export class ScrollStatePage {
  constructor(private readonly page: Page) {}

  async goto(mode: ScrollStateMode): Promise<void> {
    const params = new URLSearchParams();
    Object.entries(mode).forEach(([name, on]) => on && params.set(name, '1'));
    await this.page.goto(`/scroll-state.html?${params}`);
    await this.page.waitForFunction(
      () => typeof (window as unknown as FixtureWindow).__runAll === 'function',
    );
  }

  /**
   * Appends items to the lists whose effects must extend to new items. Clicks through the DOM, since a pointer click
   * would scroll the button into view and cross the offsets of the root scroller's cases before the run.
   */
  async addListItems(): Promise<void> {
    await this.page.evaluate(() => {
      ['#e9-add', '#e9-add', '#e10-add'].forEach((selector) =>
        document.querySelector<HTMLButtonElement>(selector)!.click(),
      );
    });
  }

  /**
   * Scrolls every scroller of the page down past each offset of its cases and back up, and returns a line for each
   * case whose target doesn't match the state the page computes from the scroll position and direction.
   */
  runAll(): Promise<string[]> {
    return this.page.evaluate(() => (window as unknown as FixtureWindow).__runAll());
  }
}
