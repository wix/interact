/**
 * A Vite dev server for the examples plus installed Chrome, for the browser tests and the spike.
 * Chrome is required: these checks exercise view transitions, which no DOM emulation has.
 */
import { fileURLToPath } from 'node:url';
import { type Browser, chromium, type Page } from '@playwright/test';
import { createServer, type ViteDevServer } from 'vite';

const PACKAGE = fileURLToPath(new URL('..', import.meta.url));

export type Harness = {
  origin: string;
  browser: Browser;
  /** `init` runs in the page before any of its scripts. */
  open(path: string, options?: { reducedMotion?: boolean; init?: () => void }): Promise<Page>;
  close(): Promise<void>;
};

export async function startHarness(): Promise<Harness> {
  const server: ViteDevServer = await createServer({
    root: PACKAGE,
    configFile: `${PACKAGE}examples/vite.config.ts`,
    logLevel: 'error',
    server: { port: 0, host: 'localhost' },
  });
  await server.listen();
  const origin = (server.resolvedUrls?.local[0] ?? '').replace(/\/$/, '');
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  return {
    origin,
    browser,
    async open(path, { reducedMotion = false, init } = {}) {
      const context = await browser.newContext({
        viewport: { width: 1000, height: 700 },
        reducedMotion: reducedMotion ? 'reduce' : 'no-preference',
      });
      const page = await context.newPage();
      if (init) await page.addInitScript(init);
      page.setDefaultTimeout(5000);
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('console', (message) => {
        if (message.type() === 'error') errors.push(message.text());
      });
      page.on('response', (response) => {
        if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
      });
      Object.assign(page, { errors });
      await page.goto(`${origin}${path}`);
      return page;
    },
    async close() {
      await browser.close();
      await server.close();
    },
  };
}

export function pageErrors(page: Page): string[] {
  return (page as Page & { errors: string[] }).errors;
}
