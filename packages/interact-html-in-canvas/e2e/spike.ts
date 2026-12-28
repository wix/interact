/** Runs examples/spike in installed Chrome and prints what each probe found: `yarn spike`. */
import { startHarness } from './harness.ts';

const harness = await startHarness();
try {
  const results: Record<string, unknown> = {
    browser: harness.browser.version(),
  };
  const names = await (async () => {
    const page = await harness.open('/examples/spike/');
    await page.waitForFunction(() => 'spike' in window);
    return page.evaluate(() => Object.keys((window as unknown as { spike: object }).spike));
  })();
  for (const name of names) {
    // A fresh page each, so probes cannot affect each other.
    const page = await harness.open('/examples/spike/');
    await page.waitForFunction(() => 'spike' in window);
    results[name] = await page
      .evaluate(
        (n) =>
          (
            window as unknown as {
              spike: Record<string, () => Promise<unknown>>;
            }
          ).spike[n](),
        name,
      )
      .catch((error: Error) => `threw: ${error.message}`);
    await page.close();
  }
  process.stdout.write(`${JSON.stringify(results, null, 2)}\n`);
} finally {
  await harness.close();
}
