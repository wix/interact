/**
 * The plugin in installed Chrome (157 or newer). Only runs with INTERACT_BROWSER_TESTS=1:
 * `yarn test:e2e`. No DOM emulation has HTML-in-Canvas.
 */
import type { Page } from '@playwright/test';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type Harness, pageErrors, startHarness } from './harness';
import type { Modules } from './page';

declare const modules: Modules;

const enabled = process.env.INTERACT_BROWSER_TESTS === '1';

/** Makes the page believe the browser has no HTML-in-Canvas. */
const withoutApi = () => {
  Reflect.deleteProperty(HTMLCanvasElement.prototype, 'content');
};

const mounted = (page: Page, count = 1) =>
  page.waitForFunction(
    (n) => document.querySelectorAll('canvas[content=drawable] > [drawable]').length === n,
    count,
  );

const settle = (page: Page) =>
  page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );

/** The share of pixels that differ visibly between two screenshots. */
const difference = async (page: Page, first: Buffer, second: Buffer) =>
  page.evaluate(
    async (sources) => {
      const [a, b] = await Promise.all(
        sources.map(async (source) => {
          const image = new Image();
          image.src = `data:image/png;base64,${source}`;
          await image.decode();
          const canvas = new OffscreenCanvas(image.width, image.height);
          const context = canvas.getContext('2d');
          context?.drawImage(image, 0, 0);
          return context?.getImageData(0, 0, image.width, image.height).data as Uint8ClampedArray;
        }),
      );
      if (a.length !== b.length) return 1;
      let different = 0;
      for (let index = 0; index < a.length; index += 4) {
        const distance =
          Math.abs(a[index] - b[index]) +
          Math.abs(a[index + 1] - b[index + 1]) +
          Math.abs(a[index + 2] - b[index + 2]);
        if (distance > 60) different++;
      }
      return different / (a.length / 4);
    },
    [first.toString('base64'), second.toString('base64')],
  );

describe.skipIf(!enabled)('in Chrome', () => {
  let harness: Harness;
  beforeAll(async () => {
    harness = await startHarness();
  });
  afterAll(async () => {
    await harness?.close();
  });

  it.each([
    ['hello', 1],
    ['shader-card', 3],
    ['pointer-bulge', 1],
    ['compose', 1],
    ['kampos-hero', 1],
  ])('draws %s at rest as the page would', async (demo, scenes) => {
    const plain = await harness.open(`/examples/${demo}/`, { init: withoutApi });
    const drawn = await harness.open(`/examples/${demo}/`);
    await mounted(drawn, scenes);
    await plain.evaluate(() => document.querySelector('.unsupported')?.remove());
    await drawn.waitForTimeout(2500);
    expect(await plain.locator('canvas').count()).toBe(0);
    expect(
      await difference(drawn, await plain.screenshot(), await drawn.screenshot()),
    ).toBeLessThan(0.01);
    expect(pageErrors(plain)).toEqual([]);
    expect(pageErrors(drawn)).toEqual([]);
    await plain.close();
    await drawn.close();
  });

  it('keeps a form usable, and its focus as the scene comes and goes', async () => {
    const page = await harness.open('/examples/hello/');
    await page.addStyleTag({ content: 'body { padding-bottom: 6000px }' });
    await mounted(page);
    await settle(page);
    const box = await page.locator('#email').boundingBox();
    if (!box) throw new Error('no input');
    await page.mouse.click(box.x + 20, box.y + box.height / 2);
    await page.keyboard.type('ada');
    const state = () =>
      page.evaluate(() => ({
        focused: document.activeElement?.id,
        value: document.querySelector<HTMLInputElement>('#email')?.value,
        parent: document.querySelector('.card')?.parentElement?.dataset.interactKey,
      }));
    expect(await state()).toEqual({ focused: 'email', value: 'ada' });
    const height = await page.evaluate(() => document.documentElement.scrollHeight);

    await page.evaluate(() => scrollTo(0, 5000));
    await mounted(page, 0);
    await page.waitForTimeout(200);
    expect(await page.evaluate(() => scrollY)).toBe(5000);
    expect(await state()).toEqual({
      focused: 'email',
      value: 'ada',
      parent: 'card',
    });
    expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(height);

    await page.evaluate(() => scrollTo(0, 400));
    await mounted(page);
    await page.waitForTimeout(200);
    expect(await page.evaluate(() => scrollY)).toBe(400);
    await page.keyboard.type(' l');
    expect(await state()).toEqual({ focused: 'email', value: 'ada l' });
    expect(pageErrors(page)).toEqual([]);
    await page.close();
  });

  it('leaves the neighbours of its source clickable, under its margins', async () => {
    const page = await harness.open('/examples/hello/');
    await mounted(page);
    await page.waitForTimeout(1200);
    const sharp = await page.screenshot();
    await page.click('[data-interact-key=frost]');
    await page.waitForTimeout(700);
    expect(await difference(page, sharp, await page.screenshot())).toBeGreaterThan(0.05);
    await page.close();
  });

  it('follows the height of its content and redraws when it changes', async () => {
    const page = await harness.open('/examples/pointer-bulge/');
    await mounted(page);
    await settle(page);
    const heights = () =>
      page.evaluate(() => [
        document.querySelector('canvas')?.getBoundingClientRect().height,
        document.querySelector('.card')?.getBoundingClientRect().height,
      ]);
    const before = await heights();
    const shot = await page.screenshot();
    await page.evaluate(() => {
      const card = document.querySelector<HTMLElement>('.card');
      card?.append('One more line of text');
      card?.style.setProperty('background', 'rgb(0, 128, 0)');
    });
    await page.waitForTimeout(100);
    const after = await heights();
    expect(after[0]).toBeGreaterThan(before[0] as number);
    expect(after[0]).toBeCloseTo(after[1] as number, 0);
    expect(await difference(page, shot, await page.screenshot())).toBeGreaterThan(0.1);
    await page.close();
  });

  it('lands clicks on what the lens shows', async () => {
    const page = await harness.open('/examples/pointer-bulge/');
    await mounted(page);
    for (const name of ['aperture', 'exposure', 'caustics']) {
      const box = await page.locator(`a[href="#${name}"]`).boundingBox();
      if (!box) throw new Error(`no link ${name}`);
      const point = [box.x + box.width / 2, box.y + box.height / 2] as const;
      await page.mouse.move(...point, { steps: 4 });
      await page.waitForTimeout(400);
      await page.mouse.click(...point);
      await page.waitForURL(`**/#${name}`);
    }
    await page.close();
  });

  it('draws CSS effects on the source through the canvas', async () => {
    const page = await harness.open('/examples/hello/');
    await mounted(page);
    await page.waitForTimeout(1200);
    const before = await page.screenshot();
    await page.evaluate(() =>
      document.querySelector('.card')?.animate([{ opacity: 0 }, { opacity: 0 }], {
        duration: 1000,
        fill: 'both',
      }),
    );
    await page.waitForTimeout(100);
    expect(await difference(page, before, await page.screenshot())).toBeGreaterThan(0.1);
    await page.close();
  });

  it('turns a page with the scroll, without clicks while it turns', async () => {
    const page = await harness.open('/examples/scroll-curl/');
    await page.evaluate(() =>
      scrollTo(0, document.querySelector<HTMLElement>('.runway')?.offsetTop ?? 0),
    );
    await mounted(page);
    await page.waitForTimeout(300);
    const hovered = async () => {
      await page.mouse.move(490, 340);
      await page.mouse.move(500, 350);
      await page.waitForTimeout(100);
      return page.locator('.top .sheet:hover').count();
    };
    expect(await hovered()).toBe(1);
    const flat = await page.screenshot();
    await page.evaluate(() => scrollBy(0, 700));
    await page.waitForTimeout(300);
    expect(await hovered()).toBe(0);
    expect(await difference(page, flat, await page.screenshot())).toBeGreaterThan(0.1);
    expect(pageErrors(page)).toEqual([]);
    await page.close();
  });

  it('puts the page back as it was', async () => {
    const page = await harness.open('/examples/compose/');
    await mounted(page);
    await page.waitForTimeout(200);
    const { html, nodes } = await page.evaluate(() => {
      (window as unknown as { demo: { Interact: { destroy(): void } } }).demo.Interact.destroy();
      const root = document.querySelector('[data-interact-key=poem]');
      return {
        html: root?.innerHTML ?? '',
        nodes: root ? [...root.childNodes].map((node) => node.nodeName) : [],
      };
    });
    expect(nodes).toEqual(['#text', 'DIV', '#text']);
    expect(html).not.toContain('canvas');
    expect(html).not.toContain('drawable');
    expect(html).not.toContain('pointer-events');
    await page.close();
  });

  it('shares one context between unlike scenes, cleanly', async () => {
    const page = await harness.open('/e2e/page.html');
    const result = await page.evaluate(async () => {
      const { library, kampos, createHtmlKamposEffects, canvas } = modules;
      library.registerHtmlCanvasEffects({
        ...createHtmlKamposEffects(kampos, {
          kampos: { effects: [{ name: 'hueSaturation' }] },
        }),
        shader: {
          ...library.htmlShaderEffect({ fragment: 'color.rgb = color.bgr;' }),
          // kampos' attributes, so that the pool hands its canvas over.
          attributes: {
            preserveDrawingBuffer: false,
            antialias: false,
            depth: false,
            stencil: false,
          },
        },
      });
      const manager = new canvas.ContextManager({ maxContexts: 1 });
      const plugin = library.createHtmlInCanvasPlugin(canvas.createCanvasPlugin(manager));
      const roots = ['kampos', 'shader'].map((effect) => {
        const root = document.createElement('section');
        root.style.marginBottom = '4000px';
        root.innerHTML = `<div style="height:100px;background:linear-gradient(rgb(255,0,0) 50%,rgb(0,255,0) 50%)"></div>`;
        document.body.append(root);
        plugin({ sceneId: effect, effect }, { root });
        return root;
      });
      const canvases = new Set<HTMLCanvasElement>();
      const visit = async (root: HTMLElement) => {
        root.scrollIntoView();
        await new Promise((resolve) => setTimeout(resolve, 300));
        const canvas = root.querySelector('canvas');
        if (!canvas) return 'no canvas';
        canvases.add(canvas);
        const gl = canvas.getContext('webgl') as WebGLRenderingContext;
        return new Promise((resolve) => {
          canvas.addEventListener(
            'paint',
            () => {
              const read = (y: number) => {
                const pixel = new Uint8Array(4);
                gl.readPixels(9, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
                return [...pixel].join();
              };
              const bottom = read(10);
              const top = read(gl.drawingBufferHeight - 10);
              resolve({ top, bottom, error: gl.getError() });
            },
            { once: true },
          );
          canvas.requestPaint();
        });
      };
      const visits = [];
      for (const index of [0, 1, 0, 1]) visits.push(await visit(roots[index]));
      return { visits, canvases: canvases.size };
    });
    const kampos = { top: '255,0,0,255', bottom: '0,255,0,255', error: 0 };
    const shader = { top: '0,0,255,255', bottom: '0,255,0,255', error: 0 };
    expect(result).toEqual({
      visits: [kampos, shader, kampos, shader],
      canvases: 1,
    });
    expect(pageErrors(page)).toEqual([]);
    await page.close();
  });

  it('leaves the HTML in the page when the effect fails', async () => {
    const page = await harness.open('/e2e/page.html');
    const left = await page.evaluate(async () => {
      const { library } = modules;
      library.registerHtmlCanvasEffects({ shader: library.shader });
      const root = document.createElement('section');
      root.innerHTML = '<div>still here</div>';
      document.body.append(root);
      library.htmlInCanvasPlugin(
        { sceneId: 'x', effect: 'shader', params: { fragment: 'nonsense' } },
        { root },
      );
      await new Promise((resolve) => setTimeout(resolve, 500));
      return root.innerHTML;
    });
    expect(left).toBe('<div>still here</div>');
    expect(pageErrors(page).join()).toContain('Shader does not compile');
    await page.close();
  });

  it.each(['content', 'container'] as const)(
    "keeps the source's place when the canvas has its own container, fit %s",
    async (fit) => {
      const page = await harness.open('/e2e/page.html');
      const tops = await page.evaluate(async (fit) => {
        const { library } = modules;
        library.registerHtmlCanvasEffects({ filter: library.filter });
        const root = document.createElement('section');
        root.style.cssText = 'position: relative; width: 400px';
        root.innerHTML = `<p>before</p><div class="source" style="margin: 30px 0; height: 80px">text</div><p class="next">after</p><div class="media" style="position: absolute; inset: 0; pointer-events: none"></div>`;
        document.body.append(root);
        const top = () => root.querySelector('.next')?.getBoundingClientRect().top;
        const before = top();
        const stop = library.htmlInCanvasPlugin(
          {
            sceneId: 'x',
            effect: 'filter',
            source: '.source',
            container: '.media',
            fit,
          },
          { root },
        );
        await new Promise((resolve) => setTimeout(resolve, 300));
        const drawn = !!root.querySelector('.media > canvas .source');
        const during = top();
        (stop as () => void)();
        return { drawn, during: during === before, after: top() === before };
      }, fit);
      expect(tops).toEqual({ drawn: true, during: true, after: true });
      expect(pageErrors(page)).toEqual([]);
      await page.close();
    },
  );

  it('exposes the drawn HTML to assistive technology', async () => {
    const page = await harness.open('/examples/hello/');
    await mounted(page);
    await settle(page);
    const snapshot = await page.locator('[data-interact-key=card]').ariaSnapshot();
    expect(snapshot).toContain('textbox "Email"');
    expect(snapshot).toContain('button "Sign up"');
    await page.close();
  });

  it('takes the pointer away over important rules, and gives them back', async () => {
    const page = await harness.open('/e2e/page.html');
    const result = await page.evaluate(async () => {
      const { library } = modules;
      const frames = () => new Promise((resolve) => setTimeout(resolve, 300));
      library.registerHtmlCanvasEffects({
        nowhere: {
          type: '2d',
          setup: (_context, html) => ({
            render: () => html.draw(),
            geometry: () => null,
          }),
        },
      });
      const style = document.createElement('style');
      style.textContent = '.source { pointer-events: all !important }';
      const root = document.createElement('section');
      root.innerHTML = `<div class="source" style="pointer-events: auto !important">text</div>`;
      document.body.append(style, root);
      const source = root.querySelector('.source') as HTMLElement;
      const stop = library.htmlInCanvasPlugin({ sceneId: 'x', effect: 'nowhere' }, { root });
      await frames();
      const drawn = getComputedStyle(source).pointerEvents;
      (stop as () => void)();
      return {
        drawn,
        restored: source.style.getPropertyPriority('pointer-events'),
        value: source.style.pointerEvents,
      };
    });
    expect(result).toEqual({
      drawn: 'none',
      restored: 'important',
      value: 'auto',
    });
    await page.close();
  });

  it('gives the HTML back when a scene leaves before its effect has loaded', async () => {
    const page = await harness.open('/e2e/page.html');
    const states = await page.evaluate(async () => {
      const { library } = modules;
      const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
      let destroyed = 0;
      library.registerHtmlCanvasEffects({
        slow: {
          type: '2d',
          setup: async (_context, html) => {
            await wait(600);
            return { render: () => html.draw(), destroy: () => destroyed++ };
          },
        },
      });
      const root = document.createElement('section');
      root.innerHTML = '<div>text</div>';
      document.body.append(root);
      document.body.style.paddingBottom = '6000px';
      library.htmlInCanvasPlugin({ sceneId: 'slow', effect: 'slow' }, { root });
      await wait(150);
      const loading = !!root.querySelector('canvas');
      scrollTo(0, 5000);
      await wait(150);
      const left = root.innerHTML;
      await wait(600);
      const later = root.innerHTML;
      scrollTo(0, 0);
      await wait(900);
      return {
        loading,
        left,
        later,
        destroyed,
        back: !!root.querySelector('canvas div div'),
      };
    });
    expect(states).toEqual({
      loading: true,
      left: '<div>text</div>',
      later: '<div>text</div>',
      destroyed: 1,
      back: true,
    });
    await page.close();
  });

  it('makes the source inert, and places it in perspective', async () => {
    const page = await harness.open('/e2e/page.html');
    const result = await page.evaluate(async () => {
      const { library } = modules;
      const corners = [
        { x: 0, y: 0 },
        { x: 200, y: 20 },
        { x: 200, y: 80 },
        { x: 0, y: 100 },
      ] as Parameters<typeof library.quadMatrix>[1];
      library.registerHtmlCanvasEffects({
        tilt: {
          type: 'webgl',
          setup: () => ({
            render() {},
            geometry: () => library.quadMatrix({ width: 400, height: 100 }, corners),
          }),
        },
      });
      const probe = async (interactive: boolean) => {
        const root = document.createElement('section');
        root.style.width = '400px';
        root.innerHTML = `<button style="display:block;width:400px;height:100px">x</button>`;
        document.body.prepend(root);
        const stop = library.htmlInCanvasPlugin(
          { sceneId: `x${interactive}`, effect: 'tilt', interactive },
          { root },
        );
        await new Promise((resolve) => setTimeout(resolve, 300));
        const { left, top } = root.getBoundingClientRect();
        const at = (x: number, y: number) =>
          document.elementFromPoint(left + x, top + y)?.tagName === 'BUTTON';
        const hits = [at(100, 50), at(190, 10), at(300, 50)];
        root.querySelector('button')?.focus();
        hits.push(document.activeElement?.tagName === 'BUTTON');
        (stop as () => void)();
        root.remove();
        return hits;
      };
      return { on: await probe(true), off: await probe(false) };
    });
    expect(result).toEqual({
      on: [true, false, false, true],
      off: [false, false, false, false],
    });
    await page.close();
  });
});
