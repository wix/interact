import { test, expect, type Page } from '@playwright/test';

type SceneLog = { setups: number; renders: Record<string, number>[]; setupAt: number[] };

type CanvasTest = {
  logs: Record<string, SceneLog | undefined>;
  state: (key: string) => { should?: string; current?: string };
  canvasCount: (key: string) => number;
  liveWebGLCount: () => number;
  contextLimit: () => number;
  setups: () => number;
  pixel: (key: string) => number[] | null;
};

declare global {
  interface Window {
    canvasTest: CanvasTest;
  }
}

const open = async (page: Page, example: string, query = '') => {
  await page.goto(`/?example=${example}${query}`);
  await page.waitForFunction(() => !!window.canvasTest);
};

const scrollTo = async (page: Page, y: number) => {
  await page.evaluate((top) => window.scrollTo(0, top), y);
  await page.waitForTimeout(250);
};

const scrollToKey = (page: Page, key: string, offset = 0) =>
  page.evaluate(
    ([key, offset]) => {
      const element = document.querySelector(`[data-key="${key}"]`)!;
      window.scrollTo(0, element.getBoundingClientRect().top + window.scrollY - offset);
    },
    [key, offset] as const,
  );

const log = (page: Page, key: string) =>
  page.evaluate((key) => window.canvasTest.logs[key] ?? null, key);

const state = (page: Page, key: string) =>
  page.evaluate((key) => window.canvasTest.state(key), key);

const firstValue = async (page: Page, key: string, name: string) => {
  const entry = await log(page, key);
  return entry?.renders.find((values) => name in values)?.[name];
};

const lastValue = async (page: Page, key: string, name: string) => {
  const entry = await log(page, key);
  return entry?.renders.at(-1)?.[name];
};

test.describe('scene setup and context lifecycle', () => {
  test('sets a scene up only once its container nears the viewport', async ({ page }) => {
    await open(page, 'swirl');
    await page.waitForTimeout(300);

    expect(await page.evaluate(() => window.canvasTest.canvasCount('swirl-media'))).toBe(0);
    expect(await log(page, 'swirl-media')).toBeNull();

    await scrollToKey(page, 'swirl-media', 600 + 250);
    await expect
      .poll(() => state(page, 'swirl'))
      .toEqual({
        should: 'ready',
        current: 'ready',
      });

    expect(await page.evaluate(() => window.canvasTest.canvasCount('swirl-media'))).toBe(1);
    expect((await log(page, 'swirl-media'))!.setups).toBe(1);
  });

  test('drops the context far from the viewport and sets the scene up on a new canvas on return', async ({
    page,
  }) => {
    await open(page, 'swirl');
    await scrollToKey(page, 'swirl-media', 100);
    await expect.poll(() => state(page, 'swirl')).toMatchObject({ current: 'ready' });

    await scrollTo(page, 0);
    await expect
      .poll(() => state(page, 'swirl'))
      .toEqual({
        should: 'inactive',
        current: 'inactive',
      });
    expect(await page.evaluate(() => window.canvasTest.liveWebGLCount())).toBe(0);

    await scrollToKey(page, 'swirl-media', 100);
    await expect.poll(async () => (await log(page, 'swirl-media'))?.setups).toBe(2);
    expect(await page.evaluate(() => window.canvasTest.canvasCount('swirl-media'))).toBe(1);
    expect(await page.evaluate(() => window.canvasTest.liveWebGLCount())).toBe(1);
  });
});

test.describe('triggering', () => {
  test('plays the scene clock while in view and pauses it out of view', async ({ page }) => {
    await open(page, 'swirl');
    await scrollToKey(page, 'swirl-media', 100);
    await expect.poll(() => lastValue(page, 'swirl-media', 'time')).toBeGreaterThan(0);

    const playing = (await lastValue(page, 'swirl-media', 'time'))!;
    await page.waitForTimeout(400);
    expect(await lastValue(page, 'swirl-media', 'time')).toBeGreaterThan(playing + 0.2);

    await page.evaluate(() => {
      const runway = document.querySelector<HTMLElement>('[data-key="swirl-runway"]')!;
      const top = runway.getBoundingClientRect().top + window.scrollY;
      window.scrollTo(0, top + (runway.offsetHeight - window.innerHeight) / 2);
    });
    await page.waitForTimeout(300);
    const before = await page.evaluate(() => window.canvasTest.pixel('swirl-media'));
    await page.waitForTimeout(200);
    expect(await page.evaluate(() => window.canvasTest.pixel('swirl-media'))).not.toEqual(before);

    await scrollTo(page, (await page.evaluate(() => document.body.scrollHeight)) - 900);
    await page.waitForTimeout(300);
    const paused = await lastValue(page, 'swirl-media', 'time');
    await page.waitForTimeout(400);
    expect(await lastValue(page, 'swirl-media', 'time')).toBe(paused);
  });

  test('plays on click and pauses on the next click', async ({ page }) => {
    await open(page, 'click');
    await expect.poll(() => state(page, 'orb')).toMatchObject({ current: 'ready' });
    await page.waitForTimeout(300);
    expect(await lastValue(page, 'orb', 'time')).toBeUndefined();

    await page.click('[data-key="orb"]');
    await expect.poll(() => lastValue(page, 'orb', 'time')).toBeGreaterThan(0.1);

    await page.click('[data-key="orb"]');
    await page.waitForTimeout(200);
    const paused = await lastValue(page, 'orb', 'time');
    await page.waitForTimeout(400);
    expect(await lastValue(page, 'orb', 'time')).toBe(paused);
  });

  test('starts a one-time effect only once its scene is set up', async ({ page }) => {
    await open(page, 'intro', '&setupDelay=800');
    await scrollToKey(page, 'intro', 100);

    await expect.poll(() => firstValue(page, 'intro', 'reveal')).toBeDefined();
    expect(await firstValue(page, 'intro', 'reveal')).toBeLessThan(0.2);

    await expect.poll(() => lastValue(page, 'intro', 'reveal'), { timeout: 5000 }).toBe(1);
    expect(await page.evaluate(() => window.canvasTest.pixel('intro'))).toEqual([
      255, 255, 255, 255,
    ]);
  });

  test('without a scene reference the one-time effect runs ahead of the setup', async ({
    page,
  }) => {
    await open(page, 'intro-unheld', '&setupDelay=800');
    await scrollToKey(page, 'intro', 100);

    await expect.poll(() => firstValue(page, 'intro', 'reveal')).toBeDefined();
    expect(await firstValue(page, 'intro', 'reveal')).toBeGreaterThan(0.4);
  });
});

test.describe('scrubbing', () => {
  test('drives scene values with scroll progress', async ({ page }) => {
    await open(page, 'swirl');
    const runway = await page.evaluate(() => {
      const element = document.querySelector('[data-key="swirl-runway"]')!;
      const top = element.getBoundingClientRect().top + window.scrollY;
      return { top, height: element.clientHeight, viewport: window.innerHeight };
    });
    const at = async (progress: number) => {
      await scrollTo(page, runway.top + (runway.height - runway.viewport) * progress);
      await page.waitForTimeout(200);
      return lastValue(page, 'swirl-media', 'strength');
    };

    expect(await at(0.1)).toBeCloseTo(0.2, 1);
    expect(await at(0.25)).toBeCloseTo(0.5, 1);
    expect(await at(0.5)).toBeCloseTo(1, 1);
    expect(await at(0.75)).toBeCloseTo(0.5, 1);
  });
});

test.describe('pointer', () => {
  const hover = async (page: Page, key: string, x: number, y: number) => {
    const box = (await page.locator(`[data-key="${key}"]`).boundingBox())!;
    await page.mouse.move(box.x + box.width * x, box.y + box.height * y, { steps: 4 });
    await page.waitForTimeout(250);
  };

  test('drives values grouped by axis from both pointer axes', async ({ page }) => {
    await open(page, 'pointer');
    await expect.poll(() => state(page, 'pad')).toMatchObject({ current: 'ready' });

    await hover(page, 'pad', 0.25, 0.75);
    expect(await lastValue(page, 'pad', 'spotX')).toBeCloseTo(0.25, 1);
    expect(await lastValue(page, 'pad', 'spotY')).toBeCloseTo(0.75, 1);

    await hover(page, 'pad', 0.8, 0.2);
    expect(await lastValue(page, 'pad', 'spotX')).toBeCloseTo(0.8, 1);
    expect(await lastValue(page, 'pad', 'spotY')).toBeCloseTo(0.2, 1);
  });

  test('drives flat values from the configured pointer axis', async ({ page }) => {
    await open(page, 'pointer');
    await expect.poll(() => state(page, 'slider')).toMatchObject({ current: 'ready' });

    await hover(page, 'slider', 0.3, 0.9);
    expect(await lastValue(page, 'slider', 'reveal')).toBeCloseTo(0.3, 1);

    await hover(page, 'slider', 0.3, 0.1);
    expect(await lastValue(page, 'slider', 'reveal')).toBeCloseTo(0.3, 1);

    await hover(page, 'slider', 0.7, 0.1);
    expect(await lastValue(page, 'slider', 'reveal')).toBeCloseTo(0.7, 1);
  });
});

test.describe('context limit', () => {
  test('never keeps more contexts than the limit and serves visible scenes', async ({ page }) => {
    await open(page, 'gallery');
    const height = await page.evaluate(() => document.body.scrollHeight);
    let maxLive = 0;

    for (let y = 0; y < height; y += 300) {
      await scrollTo(page, y);
      await page.waitForTimeout(150);
      maxLive = Math.max(maxLive, await page.evaluate(() => window.canvasTest.liveWebGLCount()));

      const visible = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>('.gallery .scene')]
          .filter((tile) => {
            const { top, bottom } = tile.getBoundingClientRect();
            return bottom > 0 && top < window.innerHeight;
          })
          .map((tile) => tile.dataset.key!),
      );
      for (const key of visible) {
        await expect.poll(() => state(page, key)).toEqual({ should: 'running', current: 'ready' });
      }
    }

    expect(maxLive).toBeLessThanOrEqual(8);
    const lost = await page.evaluate(() =>
      Array.from({ length: 20 }, (_, i) => window.canvasTest.state(`tile-${i}`).current).filter(
        (current) => current === 'lost',
      ),
    );
    expect(lost).toEqual([]);
  });

  test('settles with visible scenes served when other contexts crowd the page', async ({
    page,
  }) => {
    await open(page, 'gallery');
    await scrollTo(page, 0);
    await expect.poll(() => state(page, 'tile-0')).toMatchObject({ current: 'ready' });

    await page.evaluate(() => {
      const foreign = Array.from({ length: 10 }, () =>
        document.createElement('canvas').getContext('webgl'),
      );
      Object.assign(window, { foreign });
    });
    await page.waitForTimeout(1500);

    const visible = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('.gallery .scene')]
        .filter((tile) => tile.getBoundingClientRect().top < window.innerHeight)
        .map((tile) => tile.dataset.key!),
    );
    for (const key of visible) {
      await expect.poll(() => state(page, key)).toMatchObject({ current: 'ready' });
    }

    const setups = await page.evaluate(() => window.canvasTest.setups());
    await page.waitForTimeout(1500);
    expect(await page.evaluate(() => window.canvasTest.setups())).toBe(setups);
    expect(await page.evaluate(() => window.canvasTest.contextLimit())).toBeGreaterThanOrEqual(
      visible.length,
    );
  });
});
