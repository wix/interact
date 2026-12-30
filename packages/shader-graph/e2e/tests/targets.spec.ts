import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const open = async (page: Page) => {
  await page.goto('/');
  await page.waitForFunction(() => window.ready);
};

for (const target of ['webgl1', 'webgl2', 'webgpu'] as const) {
  test(`every op compiles and links on ${target}`, async ({ page }) => {
    test.setTimeout(240_000);
    await open(page);
    const { failures, skipped } = await page.evaluate((t) => window.harness.compileAll(t), target);
    test.skip(skipped[0] === 'all', `${target} is not available in this browser`);
    expect(failures).toEqual([]);
  });
}

type Outcome = {
  unsupported?: boolean;
  error?: string;
  max?: number;
  p99?: number;
  p98?: number;
  errors?: unknown[];
  coverage?: number;
  webgl1?: number | null;
  webgpu?: number | null;
};

type Case = {
  name: string;
  fixture: string;
  image?: boolean;
  values?: Record<string, number | number[]>;
  time?: number;
};

const PARITY: Case[] = [
  { name: 'lens over an image', fixture: 'lens', image: true, values: { pointer: [0.4, 0.6] } },
  { name: 'fbm displacement with rgb split', fixture: 'liquid', image: true, time: 1.25 },
  { name: 'lit graph color', fixture: 'lit' },
  { name: 'hash grid', fixture: 'hashGrid' },
  { name: 'math mix', fixture: 'mathMix' },
  { name: 'derivatives point right and down', fixture: 'derivatives' },
];

for (const target of ['webgl1', 'webgl2', 'webgpu'] as const) {
  for (const c of PARITY) {
    test(`${target} matches the JavaScript evaluator: ${c.name}`, async ({ page }) => {
      await open(page);
      const result: Outcome = await page.evaluate(
        async ({ t, c }) => {
          const graph = (window.fixtures as Record<string, any>)[c.fixture];
          const options = { width: 24, height: 16, image: c.image, values: c.values, time: c.time };
          const gpu =
            t === 'webgpu'
              ? await window.harness.webgpu(graph, options)
              : window.harness.webgl(t === 'webgl1' ? 1 : 2, graph, options);
          if (!gpu.pixels) {
            return gpu;
          }
          const cpu = window.harness.expected(graph, options);
          const diffs = gpu.pixels.map((v, i) => Math.abs(v - cpu[i]));
          const sorted = [...diffs].sort((a, b) => b - a);
          return { max: sorted[0], p99: sorted[Math.floor(sorted.length * 0.01)] };
        },
        { t: target, c },
      );
      test.skip(!!result.unsupported, `${target} is not available in this browser`);
      expect(result.error).toBeUndefined();
      expect(result.p99).toBeLessThanOrEqual(3);
    });
  }
}

for (const fixture of ['curl', 'wave3d'] as const) {
  test(`deformed ${fixture} mesh renders the same on every target`, async ({ page }) => {
    await open(page);
    const result: Outcome = await page.evaluate(async (name) => {
      const graph = (window.fixtures as Record<string, any>)[name];
      const options = { width: 48, height: 32, image: true, values: { progress: 0.5 }, time: 0.75 };
      const renders = {
        webgl1: window.harness.webgl(1, graph, options),
        webgl2: window.harness.webgl(2, graph, options),
        webgpu: await window.harness.webgpu(graph, options),
      };
      const base = renders.webgl2.pixels as number[];
      const coverage = base.filter((_, i) => i % 4 === 3 && base[i] > 0).length / (base.length / 4);
      const compare = (other?: number[]) => {
        if (!other) {
          return null;
        }
        const diffs = other.map((v, i) => Math.abs(v - base[i])).sort((a, b) => b - a);
        return diffs[Math.floor(diffs.length * 0.02)];
      };
      return {
        errors: Object.values(renders)
          .map((r) => r.error)
          .filter(Boolean),
        coverage,
        webgl1: compare(renders.webgl1.pixels),
        webgpu: compare(renders.webgpu.pixels),
      };
    }, fixture);
    expect(result.errors).toEqual([]);
    expect(result.coverage).toBeGreaterThan(0.2);
    expect(result.coverage).toBeLessThan(fixture === 'curl' ? 1 : 1.01);
    if (result.webgl1 !== null) {
      expect(result.webgl1).toBeLessThanOrEqual(4);
    }
    if (result.webgpu !== null) {
      expect(result.webgpu).toBeLessThanOrEqual(4);
    }
  });
}

const THREE_CASES: Case[] = [
  { name: 'lens over an image', fixture: 'lens', image: true, values: { pointer: [0.4, 0.6] } },
  { name: 'hash grid', fixture: 'hashGrid' },
  { name: 'math mix', fixture: 'mathMix' },
  { name: 'derivatives point right and down', fixture: 'derivatives' },
];

for (const backend of ['webgl', 'webgpu'] as const) {
  for (const c of THREE_CASES) {
    test(`three.js (${backend}) matches the JavaScript evaluator: ${c.name}`, async ({ page }) => {
      await open(page);
      const result: Outcome = await page.evaluate(
        async ({ backend, c }) => {
          const graph = (window.fixtures as Record<string, any>)[c.fixture];
          const options = { width: 24, height: 16, image: c.image, values: c.values, backend };
          const gpu = await window.harness.threejs(graph, options);
          if (!gpu.pixels) {
            return gpu;
          }
          const cpu = window.harness.expected(graph, options);
          const diffs = gpu.pixels.map((v, i) => Math.abs(v - cpu[i])).sort((a, b) => b - a);
          return { max: diffs[0], p99: diffs[Math.floor(diffs.length * 0.01)] };
        },
        { backend, c },
      );
      test.skip(!!result.unsupported, `three.js ${backend} is not available here`);
      expect(result.error).toBeUndefined();
      expect(result.p99).toBeLessThanOrEqual(3);
    });
  }
}

test('three.js deforms the curl mesh like the WebGL2 renderer', async ({ page }) => {
  await open(page);
  const result: Outcome = await page.evaluate(async () => {
    const graph = window.fixtures.curl;
    const options = { width: 48, height: 32, image: true, values: { progress: 0.5 } };
    const three = await window.harness.threejs(graph, { ...options, backend: 'webgl' });
    if (!three.pixels) {
      return three;
    }
    const base = window.harness.webgl(2, graph, options).pixels as number[];
    const diffs = three.pixels.map((v, i) => Math.abs(v - base[i])).sort((a, b) => b - a);
    return { p98: diffs[Math.floor(diffs.length * 0.02)] };
  });
  test.skip(!!result.unsupported, 'three.js is not available here');
  expect(result.error).toBeUndefined();
  expect(result.p98).toBeLessThanOrEqual(4);
});
