import type { Page } from '@playwright/test';

/** How the fixture runs Interact: by the runtime alone or beside `generate()` CSS, by elements or custom elements. */
export type ScrollStateMode = {
  css?: boolean;
  web?: boolean;
  reduced?: boolean;
};

type FixtureWindow = {
  __runAll(): Promise<string[]>;
  __evaluateAll(): { id: string; status: string; detail: string }[];
  __runtimeOnCSS(): string[];
  __listenersOf(selector: string): string[];
  __interact: { features: Record<string, boolean> };
};

export class ScrollStatePage {
  constructor(private readonly page: Page) {}

  async goto(mode: ScrollStateMode): Promise<void> {
    // records the listeners the runtime's scroll-state watchers attach, before the fixture runs
    await this.page.addInitScript(() => {
      const types = /^(scroll|animationstart|animationend|animationcancel)$/;
      const listeners = new WeakMap<EventTarget, Set<string>>();
      const addEventListener = EventTarget.prototype.addEventListener;
      EventTarget.prototype.addEventListener = function (
        this: EventTarget,
        type: string,
        ...rest: [EventListenerOrEventListenerObject | null, (boolean | AddEventListenerOptions)?]
      ) {
        if (types.test(type)) {
          const seen = listeners.get(this) || new Set();
          seen.add(type);
          listeners.set(this, seen);
        }
        return addEventListener.call(this, type, ...rest);
      };
      (window as unknown as FixtureWindow).__listenersOf = (selector) => [
        ...(listeners.get(document.querySelector(selector)!) || []),
      ];
    });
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

  /** Whether the browser supports every CSS feature the generated scroll-state CSS uses. */
  supportsScrollStateCSS(): Promise<boolean> {
    return this.page.evaluate(() =>
      Object.values((window as unknown as FixtureWindow).__interact.features).every(Boolean),
    );
  }

  /** What the runtime applied to the targets of the cases the generated CSS plays, since the page loaded. */
  runtimeOnCSSTargets(): Promise<string[]> {
    return this.page.evaluate(() => (window as unknown as FixtureWindow).__runtimeOnCSS());
  }

  /** The scroll and animation event types listened to on the element matching `selector`. */
  listenersOf(selector: string): Promise<string[]> {
    return this.page.evaluate(
      (sel) => (window as unknown as FixtureWindow).__listenersOf(sel),
      selector,
    );
  }

  /** The status of each case in `ids`, as the page checks it now. */
  async statuses(ids: string[]): Promise<Record<string, string>> {
    const results = await this.page.evaluate(() =>
      (window as unknown as FixtureWindow).__evaluateAll(),
    );
    return Object.fromEntries(
      results.filter(({ id }) => ids.includes(id)).map(({ id, status }) => [id, status]),
    );
  }

  /** Scrolls the page by `top`, relatively, like a wheel. */
  async scrollRootBy(top: number): Promise<void> {
    await this.page.evaluate((y) => window.scrollBy({ top: y, behavior: 'instant' }), top);
  }
}
