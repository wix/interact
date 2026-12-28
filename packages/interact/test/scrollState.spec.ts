import type { MockInstance } from 'vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Interact, add } from '../src/index';
import { InteractionController } from '../src/core/InteractionController';
import { createMediaQueryList, withNoReducedMotionPreference } from './matchMedia';
import type { InteractConfig, ScrollStateParams, Effect } from '../src/types';
import scrollStateHandler, { canUseNativeScrollStateCSS } from '../src/handlers/scrollState';
import { generate } from '../src/core/css';
import { getScrollStateWiring } from '../src/core/resolvers';
import { SCROLL_TIMELINE_SUPPORTS, SCROLL_TRIGGER_SUPPORTS } from '../src/core/cssUtils';

const { scrolls, animations } = vi.hoisted(() => ({
  scrolls: [] as any[],
  animations: [] as any[],
}));

vi.mock('@wix/motion', async () => {
  const actual = await vi.importActual<typeof import('@wix/motion')>('@wix/motion');
  return {
    ...actual,
    getAnimation: vi.fn(() => {
      const animation = {
        play: vi.fn(),
        reverse: vi.fn(),
        pause: vi.fn(),
        cancel: vi.fn(),
        progress: vi.fn(),
        onFinish: vi.fn(),
        onAbort: vi.fn(),
        isCSS: false,
        playState: 'idle',
      };
      animations.push(animation);
      return animation;
    }),
  };
});

vi.mock('fizban', () => ({
  Scroll: vi.fn(function (this: any, config: any) {
    this.config = config;
    this.progress = { p: 0, prevP: 0, vp: 0 };
    this.start = vi.fn(() => this.resetProgress?.());
    this.destroy = vi.fn();
    scrolls.push(this);
  }),
  resolveScrollSource: vi.fn((scroller: string, source: HTMLElement) =>
    scroller === 'self' ? source : scroller === 'nearest' ? source.parentElement : window,
  ),
}));

class FakeStyleSheet {
  text = '';
  replaceSync(text: string) {
    this.text = text;
  }
}

const timeEffect = {
  effectId: 'fade',
  keyframeEffect: { name: 'fade', keyframes: [{ opacity: 0 }, { opacity: 1 }] },
  duration: 300,
};

const stateEffect = {
  effectId: 'highlight',
  transition: { duration: 200, styleProperties: [{ name: 'opacity', value: '1' }] },
};

const flush = () => new Promise<void>((resolve) => queueMicrotask(resolve));

function lastScroll() {
  return scrolls[scrolls.length - 1];
}

function tick(scroll: any, sceneIndex: number, progress: number, velocity = 0) {
  const scene = scroll.config.scenes[sceneIndex];
  scene.effect(scene, progress, velocity);
}

function createElement(parent: HTMLElement = document.body): HTMLElement {
  const element = document.createElement('div');
  parent.appendChild(element);
  return element;
}

function stubSupports(conditions: string[]) {
  vi.stubGlobal('CSS', { supports: vi.fn((condition: string) => conditions.includes(condition)) });
}

let computedStyleSpy: MockInstance | undefined;

function stubComputedStyle(values: (element: Element, property: string) => string | undefined) {
  const original = window.getComputedStyle.bind(window);
  computedStyleSpy = vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => {
    const style = original(element, pseudo);
    return new Proxy(style, {
      get(target, property) {
        if (property === 'getPropertyValue') {
          return (name: string) => values(element, name) ?? target.getPropertyValue(name);
        }
        const value = Reflect.get(target, property);
        return typeof value === 'function' ? value.bind(target) : value;
      },
    });
  });
}

function addHandler(
  source: HTMLElement,
  effect: object,
  params: ScrollStateParams = {},
  target: HTMLElement = source,
  selectorCondition?: string,
) {
  const targetController = { toggleEffect: vi.fn() } as any;
  scrollStateHandler.add(source, target, effect as Effect, params, {
    targetController,
    selectorCondition,
  });
  return targetController;
}

beforeEach(() => {
  scrolls.length = 0;
  animations.length = 0;
  scrollStateHandler.reset();
  stubSupports([]);
});

afterEach(() => {
  computedStyleSpy?.mockRestore();
  computedStyleSpy = undefined;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  Interact.destroy();
  document.body.innerHTML = '';
});

describe('scrollState runtime - fizban fallback', () => {
  it('watches the root with a 0.01px scene at the offset, forcing the options the trigger needs', async () => {
    scrollStateHandler.registerOptionsGetter(() => ({
      observeViewportResize: false,
      velocityActive: false,
      transitionActive: true,
    }));
    const source = createElement();

    addHandler(source, timeEffect, { offset: { value: 20, unit: 'percentage' } });
    await flush();

    expect(scrolls).toHaveLength(1);
    const { config, start } = lastScroll();
    expect(start).toHaveBeenCalled();
    expect(config).toMatchObject({
      root: document.documentElement,
      horizontal: false,
      observeViewportResize: false,
      observeContentResize: true,
      velocityActive: true,
      observeViewportEntry: false,
    });
    // fizban's defaults, not the shared ones
    expect(config).not.toHaveProperty('transitionActive');
    expect(config).not.toHaveProperty('clampToScrollRange');
    expect(config.scenes).toHaveLength(1);
    expect(config.scenes[0]).toMatchObject({
      start: { value: 20, unit: 'percentage' },
      duration: 0.01,
    });

    scrollStateHandler.registerOptionsGetter(() => ({}));
    scrollStateHandler.remove(source);
  });

  it('takes only the position options from the shared scroll defaults', async () => {
    const contentRoot = createElement();
    const measure = vi.fn();
    scrollStateHandler.registerOptionsGetter(
      () => ({ contentRoot, measure, velocityMax: 100 }) as any,
    );
    const source = createElement();

    addHandler(source, timeEffect, { scroller: 'self' });
    await flush();

    const { config } = lastScroll();
    expect(config.contentRoot).toBeUndefined();
    expect(config.measure).not.toBe(measure);
    expect(config).not.toHaveProperty('velocityMax');
    scrollStateHandler.registerOptionsGetter(() => ({}));
    scrollStateHandler.remove(source);
  });

  function stubScrollMetrics(element: HTMLElement, metrics: Record<string, number>) {
    Object.entries(metrics).forEach(([name, value]) => {
      Object.defineProperty(element, name, { value, configurable: true, writable: true });
    });
  }

  it("reads an RTL scroller's inline position from its start, clamped to its range", async () => {
    const source = createElement();
    stubComputedStyle((element, property) =>
      element === source && property === 'direction' ? 'rtl' : undefined,
    );
    stubScrollMetrics(source, { scrollLeft: -200, scrollWidth: 1100, clientWidth: 100 });

    const controller = addHandler(source, stateEffect, { scroller: 'self', axis: 'x', offset: 50 });
    const scroll = lastScroll();

    // seeded from the logical position on start, with no velocity
    expect(scroll.progress).toEqual({ p: 200, prevP: 200, vp: 0 });

    source.scrollLeft = -1200;
    scroll.config.measure();
    expect(scroll.progress.p).toBe(1000);
    tick(scroll, 0, 1, 1);
    expect(controller.toggleEffect).toHaveBeenCalledWith('highlight', 'add', undefined);

    // an LTR scroller's elastic overscroll before its start stays at its start
    source.scrollLeft = 5;
    scroll.config.measure();
    expect(scroll.progress.p).toBe(0);
    scrollStateHandler.remove(source);
  });

  it('clamps to the live range of an element scroller whose content grew', async () => {
    const source = createElement();
    stubScrollMetrics(source, { scrollTop: 0, scrollHeight: 100, clientHeight: 100 });

    addHandler(source, timeEffect, { scroller: 'self', offset: 200 });
    const scroll = lastScroll();
    expect(scroll.config.clampToScrollRange).toBeFalsy();

    stubScrollMetrics(source, { scrollTop: 300, scrollHeight: 1000 });
    scroll.config.measure();
    expect(scroll.progress.p).toBe(300);

    // a pixel offset doesn't depend on the range, so the controller is kept
    await flush();
    expect(scrolls).toHaveLength(1);
    scrollStateHandler.remove(source);
  });

  it('recreates the controller for a percentage offset once the scroll range changed', async () => {
    const source = createElement();
    stubScrollMetrics(source, { scrollTop: 0, scrollHeight: 100, clientHeight: 100 });

    addHandler(source, timeEffect, {
      scroller: 'self',
      offset: { value: 50, unit: 'percentage' },
    });
    const first = lastScroll();

    first.config.measure();
    await flush();
    expect(scrolls).toHaveLength(1);

    stubScrollMetrics(source, { scrollHeight: 1000 });
    first.config.measure();
    await flush();
    expect(first.destroy).toHaveBeenCalledOnce();
    expect(scrolls).toHaveLength(2);
    expect(lastScroll().config.scenes[0].start).toEqual({ value: 50, unit: 'percentage' });
    scrollStateHandler.remove(source);
  });

  it('plays on enter and reverses on leave (Form 1), active on load past the offset', async () => {
    const source = createElement();

    addHandler(source, timeEffect, { offset: 100 });
    await flush();
    const [animation] = animations;

    tick(lastScroll(), 0, 1, 0);
    expect(animation.play).toHaveBeenCalledTimes(1);

    tick(lastScroll(), 0, 1, 0.5);
    expect(animation.play).toHaveBeenCalledTimes(1);

    tick(lastScroll(), 0, 0, -0.5);
    expect(animation.reverse).toHaveBeenCalledTimes(1);

    scrollStateHandler.remove(source);
  });

  it('latches the scroll direction for Form 2 and stays inactive on load', async () => {
    const source = createElement();

    addHandler(source, timeEffect, { offset: 50, direction: 'end' });
    await flush();
    const [animation] = animations;
    const scroll = lastScroll();

    tick(scroll, 0, 1, 0);
    expect(animation.play).not.toHaveBeenCalled();

    tick(scroll, 0, 1, 0.3);
    expect(animation.play).toHaveBeenCalledTimes(1);

    // a resize re-applies the position with velocity 0
    tick(scroll, 0, 1, 0);
    expect(animation.reverse).not.toHaveBeenCalled();

    tick(scroll, 0, 1, -0.2);
    expect(animation.reverse).toHaveBeenCalledTimes(1);

    tick(scroll, 0, 1, 0.2);
    expect(animation.reverse).toHaveBeenCalledTimes(2);

    tick(scroll, 0, 0, 0.2);
    expect(animation.reverse).toHaveBeenCalledTimes(3);

    scrollStateHandler.remove(source);
  });

  it('shares one controller per scroller and axis, recreated when its watchers change', async () => {
    const first = createElement();
    const second = createElement();
    const horizontal = createElement();

    // the first watcher of a scroller and axis starts its controller right away
    addHandler(first, timeEffect, { offset: 100 });
    expect(scrolls).toHaveLength(1);
    expect(scrolls[0].start).toHaveBeenCalled();

    addHandler(second, timeEffect, { offset: 200 });
    addHandler(horizontal, timeEffect, { offset: 100, axis: 'x' });
    expect(scrolls).toHaveLength(2);
    const [initial, inline] = scrolls;
    expect(inline.config).toMatchObject({ horizontal: true });

    // later watchers recreate it once per batch
    await flush();
    expect(initial.destroy).toHaveBeenCalled();
    expect(scrolls).toHaveLength(3);
    const vertical = lastScroll();
    expect(vertical.config.scenes.map(({ start }: any) => start)).toEqual([100, 200]);

    scrollStateHandler.remove(first);
    await flush();

    expect(vertical.destroy).toHaveBeenCalled();
    expect(scrolls).toHaveLength(4);
    expect(lastScroll().config.scenes.map(({ start }: any) => start)).toEqual([200]);

    scrollStateHandler.remove(second);
    scrollStateHandler.remove(horizontal);
    await flush();

    expect(scrolls).toHaveLength(4);
    expect(lastScroll().destroy).toHaveBeenCalled();
    expect(inline.destroy).toHaveBeenCalled();
  });

  it('shares a watcher between effects of the same scroll-state, entering a late one right away', async () => {
    const first = createElement();
    const second = createElement();

    const firstController = addHandler(first, stateEffect, { offset: 10 });
    await flush();
    tick(lastScroll(), 0, 1);

    expect(firstController.toggleEffect).toHaveBeenCalledWith('highlight', 'add', undefined);

    const secondController = addHandler(second, stateEffect, { offset: 10 });
    expect(secondController.toggleEffect).toHaveBeenCalledWith('highlight', 'add', undefined);
    expect(lastScroll().config.scenes).toHaveLength(1);

    tick(lastScroll(), 0, 0);
    expect(firstController.toggleEffect).toHaveBeenLastCalledWith('highlight', 'remove', undefined);
    expect(secondController.toggleEffect).toHaveBeenLastCalledWith(
      'highlight',
      'remove',
      undefined,
    );

    scrollStateHandler.remove(first);
    scrollStateHandler.remove(second);
  });

  it('applies stateAction add on enter only', async () => {
    const source = createElement();

    const controller = addHandler(source, { ...stateEffect, stateAction: 'add' }, { offset: 10 });
    await flush();
    tick(lastScroll(), 0, 1);
    tick(lastScroll(), 0, 0, -1);

    expect(controller.toggleEffect).toHaveBeenCalledTimes(1);
    expect(controller.toggleEffect).toHaveBeenCalledWith('highlight', 'add', undefined);

    scrollStateHandler.remove(source);
  });

  it('plays a once effect on its first enter only, and stops watching', async () => {
    const source = createElement();

    addHandler(source, { ...timeEffect, triggerType: 'once' }, { offset: 10 });
    await flush();
    const scroll = lastScroll();
    const [animation] = animations;

    tick(scroll, 0, 1);
    expect(animation.play).toHaveBeenCalledTimes(1);

    await flush();
    expect(scroll.destroy).toHaveBeenCalled();

    tick(scroll, 0, 0, -1);
    tick(scroll, 0, 1, 1);
    expect(animation.play).toHaveBeenCalledTimes(1);

    scrollStateHandler.remove(source);
  });

  it('consumes once only on an enter that matches the target selector', async () => {
    const source = createElement();
    const target = createElement();
    addHandler(
      source,
      { ...timeEffect, triggerType: 'once' },
      { scroller: 'self' },
      target,
      '.enabled',
    );
    const scroll = lastScroll();
    const [animation] = animations;

    tick(scroll, 0, 1);
    await flush();
    expect(animation.play).not.toHaveBeenCalled();
    expect(scroll.destroy).not.toHaveBeenCalled();

    target.className = 'enabled';
    tick(scroll, 0, 0);
    tick(scroll, 0, 1);
    await flush();
    expect(animation.play).toHaveBeenCalledOnce();
    expect(scroll.destroy).toHaveBeenCalledOnce();
    scrollStateHandler.remove(source);
  });

  it.each(['leave', 'cleanup'])(
    'clears an accepted toggle on %s after a selector change',
    (end) => {
      const source = createElement();
      const target = createElement();
      const controller = addHandler(source, stateEffect, { scroller: 'self' }, target, '.enabled');
      const scroll = lastScroll();

      tick(scroll, 0, 1);
      target.className = 'enabled';
      tick(scroll, 0, 0);
      expect(controller.toggleEffect).not.toHaveBeenCalled();

      tick(scroll, 0, 1);
      target.className = '';
      if (end === 'leave') tick(scroll, 0, 0);
      else scrollStateHandler.remove(target);

      expect(controller.toggleEffect.mock.calls).toEqual([
        ['highlight', 'add', undefined],
        ['highlight', 'remove', undefined],
      ]);
      scrollStateHandler.remove(source);
    },
  );

  it('resolves self, nearest, selector and container name scrollers', async () => {
    const scroller = createElement();
    scroller.className = 'scroller';
    const source = createElement(createElement(scroller));
    stubComputedStyle((element, property) =>
      element === scroller && property === 'container-name' ? 'sidebar other' : undefined,
    );

    addHandler(source, timeEffect, { scroller: 'self' });
    addHandler(source, timeEffect, { scroller: 'nearest' });
    addHandler(source, timeEffect, { scroller: { scrollerSelector: '.scroller' } });
    addHandler(source, timeEffect, { scroller: { containerName: 'sidebar' } });
    await flush();

    // the selector and the container name resolve to the same scroller, so they share its watcher
    expect(scrolls.map(({ config }) => config.root)).toEqual([
      source,
      source.parentElement,
      scroller,
    ]);
    expect(scrolls[2].config.scenes).toHaveLength(1);

    scrollStateHandler.remove(source);
  });

  it.each([{ containerName: 'missing' }, { scrollerSelector: '.missing' }])(
    'attaches nothing when the scroller %o is not on the page',
    async (scroller) => {
      const source = createElement();
      const controller = addHandler(source, stateEffect, { scroller });
      addHandler(source, timeEffect, { scroller });
      await flush();

      expect(scrolls).toHaveLength(0);
      expect(animations).toHaveLength(0);
      expect(controller.toggleEffect).not.toHaveBeenCalled();
      scrollStateHandler.remove(source);
    },
  );

  it('stops watching once its elements are removed', async () => {
    const source = createElement();
    addHandler(source, timeEffect, { offset: 10 });
    await flush();
    const [animation] = animations;

    scrollStateHandler.remove(source);
    await flush();

    expect(lastScroll().destroy).toHaveBeenCalled();
    expect(animation.cancel).toHaveBeenCalled();
  });
});

describe('scrollState runtime - sentinel', () => {
  beforeEach(() => {
    stubSupports([SCROLL_TIMELINE_SUPPORTS]);
    vi.stubGlobal('CSSStyleSheet', FakeStyleSheet);
    Object.defineProperty(document, 'adoptedStyleSheets', {
      value: [],
      writable: true,
      configurable: true,
    });
  });

  afterEach(() => {
    delete (document as any).adoptedStyleSheets;
  });

  function sheetText(): string {
    return (document.adoptedStyleSheets as unknown as FakeStyleSheet[])
      .map(({ text }) => text)
      .join('\n');
  }

  function dispatchPhase(host: HTMLElement, type: string, animationName: string) {
    const event = new Event(type);
    Object.defineProperty(event, 'animationName', { value: animationName });
    host.dispatchEvent(event);
  }

  it('runs a sentinel on the scroller and maps its phase events to enter and leave', async () => {
    const scroller = createElement();
    scroller.className = 'scroller';
    const source = createElement(scroller);

    const controller = addHandler(source, stateEffect, {
      offset: 80,
      scroller: { scrollerSelector: '.scroller' },
    });
    await flush();

    expect(scrolls).toHaveLength(0);
    const id = scroller.getAttribute('data-interact-scroll-state');
    expect(id).toBeTruthy();

    const text = sheetText();
    const name = text.match(/@keyframes (intrct-scrl-s\d+)/)![1];
    expect(text).toContain(`[data-interact-scroll-state="${id}"] {`);
    expect(text).toContain(`animation-name: ${name} !important;`);
    expect(text).toContain('animation-timeline: scroll(self block) !important;');
    expect(text).toContain(
      'animation-range: calc(80px + 0.1px) max(calc(80px + 1px), calc(100% + 1px)) !important;',
    );

    dispatchPhase(scroller, 'animationstart', 'other');
    dispatchPhase(source, 'animationstart', name);
    expect(controller.toggleEffect).not.toHaveBeenCalled();

    dispatchPhase(scroller, 'animationstart', name);
    expect(controller.toggleEffect).toHaveBeenLastCalledWith('highlight', 'add', undefined);

    dispatchPhase(scroller, 'animationend', name);
    expect(controller.toggleEffect).toHaveBeenLastCalledWith('highlight', 'remove', undefined);

    dispatchPhase(scroller, 'animationstart', name);
    dispatchPhase(scroller, 'animationcancel', name);
    expect(controller.toggleEffect).toHaveBeenCalledTimes(4);
    expect(controller.toggleEffect).toHaveBeenLastCalledWith('highlight', 'remove', undefined);

    scrollStateHandler.remove(source);
    // released once no effect re-subscribed in the same task
    expect(scroller.hasAttribute('data-interact-scroll-state')).toBe(true);
    await flush();
    // the sheet is rendered a microtask after the release
    await flush();

    expect(scroller.hasAttribute('data-interact-scroll-state')).toBe(false);
    expect(sheetText()).not.toContain(name);
  });

  it('keeps a watcher re-subscribed in the same task, entering it right away', async () => {
    const source = createElement();
    const params = { offset: 80 };

    const first = addHandler(source, stateEffect, params);
    await flush();
    const name = sheetText().match(/@keyframes (intrct-scrl-s\d+)/)![1];
    dispatchPhase(document.documentElement, 'animationstart', name);
    expect(first.toggleEffect).toHaveBeenLastCalledWith('highlight', 'add', undefined);

    // e.g. a controller update on a media change: the effect is removed and attached again
    scrollStateHandler.remove(source);
    const second = addHandler(source, stateEffect, params);
    expect(second.toggleEffect).toHaveBeenLastCalledWith('highlight', 'add', undefined);
    await flush();

    expect(sheetText()).toContain(`@keyframes ${name} `);
    expect(sheetText().match(/@keyframes/g)).toHaveLength(1);
    dispatchPhase(document.documentElement, 'animationend', name);
    expect(second.toggleEffect).toHaveBeenLastCalledWith('highlight', 'remove', undefined);

    scrollStateHandler.remove(source);
  });

  it('runs the root sentinels on :root with the root scroll timeline', async () => {
    const first = createElement();
    const second = createElement();

    addHandler(first, timeEffect, { offset: 10 });
    addHandler(second, timeEffect, { offset: 20, axis: 'x' });
    await flush();

    const text = sheetText();
    expect(text).toContain(':root {');
    expect(text).toContain(
      'animation-timeline: scroll(root block), scroll(root inline) !important;',
    );

    scrollStateHandler.remove(first);
    scrollStateHandler.remove(second);
  });

  it.each(['self', 'nearest'] as const)(
    'uses fizban for a %s scroller inside a shadow root',
    async (scroller) => {
      const shadow = createElement().attachShadow({ mode: 'open' });
      const host = shadow.appendChild(document.createElement('div'));
      const source = scroller === 'self' ? host : createElement(host);

      const controller = addHandler(source, stateEffect, { scroller });

      expect(lastScroll().config.root).toBe(host);
      expect(host.hasAttribute('data-interact-scroll-state')).toBe(false);
      await flush();
      expect(sheetText()).toBe('');
      tick(lastScroll(), 0, 1);
      expect(controller.toggleEffect).toHaveBeenCalledWith('highlight', 'add', undefined);
      scrollStateHandler.remove(source);
    },
  );

  it('falls back to fizban when the scroller already runs animations', async () => {
    const source = createElement();
    stubComputedStyle((element, property) =>
      element === document.documentElement && property === 'animation-name'
        ? 'intrct-scrll-0, intrct-scrl-s99'
        : undefined,
    );

    addHandler(source, timeEffect, { offset: 10 });
    await flush();

    expect(scrolls).toHaveLength(1);
    expect(sheetText()).not.toMatch(/@keyframes/);

    scrollStateHandler.remove(source);
  });

  it('uses fizban for Form 2', async () => {
    const source = createElement();

    addHandler(source, timeEffect, { offset: 10, direction: 'start' });
    await flush();

    expect(scrolls).toHaveLength(1);

    scrollStateHandler.remove(source);
  });
});

describe('scrollState runtime - native CSS skip guard', () => {
  // jsdom evaluates no container queries: report the style and scroll-state query probes as matched
  function stubContainerQueries(
    values?: (element: Element, property: string) => string | undefined,
  ) {
    stubComputedStyle((element, property) => {
      if (element.parentElement?.hasAttribute('data-interact-probe')) {
        return property.startsWith('--intrct-probe-') ? '1' : undefined;
      }
      return values?.(element, property);
    });
  }

  function createConfig(params: ScrollStateParams, effects: object[]): InteractConfig {
    return {
      interactions: [{ trigger: 'scrollState', key: 'box', params, effects: effects as Effect[] }],
    };
  }

  function addElement(key: string, parent: HTMLElement = document.body) {
    const element = createElement(parent);
    add(element, key);
    return element;
  }

  it.each([timeEffect, stateEffect])(
    'attaches templated $effectId targets omitted by generate()',
    (effect) => {
      stubSupports([SCROLL_TRIGGER_SUPPORTS, SCROLL_TIMELINE_SUPPORTS]);
      stubContainerQueries();
      const config = createConfig({}, [{ ...effect, key: 'card[]' }]);
      expect(generate(config)).toBe('');
      const render = vi
        .spyOn(InteractionController.prototype, 'renderStyle')
        .mockImplementation(() => {});
      Interact.create(config, { hasGeneratedCSS: true });
      addElement('box');
      const card = addElement('card[0]');

      expect(scrolls).toHaveLength(1);
      tick(lastScroll(), 0, 1);
      if ('transition' in effect) {
        expect(render).toHaveBeenCalledOnce();
        expect(card.dataset.interactEffect).toBe(effect.effectId);
      } else {
        expect(animations[0].play).toHaveBeenCalledOnce();
      }
    },
  );

  it.each([timeEffect, stateEffect])(
    'attaches $effectId on a templated interaction key omitted by generate()',
    (effect) => {
      stubSupports([SCROLL_TRIGGER_SUPPORTS, SCROLL_TIMELINE_SUPPORTS]);
      stubContainerQueries();
      const config: InteractConfig = {
        interactions: [
          { trigger: 'scrollState', key: 'card[]', effects: [{ ...effect } as Effect] },
        ],
      };
      expect(generate(config)).toBe('');
      const render = vi
        .spyOn(InteractionController.prototype, 'renderStyle')
        .mockImplementation(() => {});
      Interact.create(config, { hasGeneratedCSS: true });
      const card = addElement('card[0]');

      expect(scrolls).toHaveLength(1);
      tick(lastScroll(), 0, 1);
      if ('transition' in effect) {
        expect(render).toHaveBeenCalledOnce();
        expect(card.dataset.interactEffect).toBe(effect.effectId);
      } else {
        expect(animations[0].play).toHaveBeenCalledOnce();
      }
    },
  );

  describe('time effects', () => {
    it('skips a time effect whose trigger generate() wrote, given the CSS and trigger support', () => {
      stubSupports([SCROLL_TRIGGER_SUPPORTS]);
      Interact.create(createConfig({ offset: 100 }, [timeEffect]), { hasGeneratedCSS: true });

      addElement('box');

      expect(animations).toHaveLength(0);
      expect(scrolls).toHaveLength(0);
    });

    it.each([
      ['without the generated CSS', [SCROLL_TRIGGER_SUPPORTS], false],
      ['without trigger support', [], true],
    ])('attaches a time effect %s', (_, supported, hasGeneratedCSS) => {
      stubSupports(supported);
      Interact.create(createConfig({ offset: 100 }, [timeEffect]), { hasGeneratedCSS });

      addElement('box');

      expect(animations).toHaveLength(1);
      expect(scrolls).toHaveLength(1);
    });

    it("detects the generated CSS by its config's style element", () => {
      stubSupports([SCROLL_TRIGGER_SUPPORTS]);
      document.head.innerHTML = '<style data-interact-style="2"></style>';
      Interact.create(createConfig({ offset: 100 }, [timeEffect]), { configIndex: 2 });

      addElement('box');

      expect(animations).toHaveLength(0);
      document.head.innerHTML = '';
    });

    it('always attaches a time effect with a direction or a custom effect', async () => {
      stubSupports([SCROLL_TRIGGER_SUPPORTS]);
      const customEffect = { effectId: 'custom', customEffect: () => {}, duration: 300 };
      Interact.create(
        {
          interactions: [
            {
              trigger: 'scrollState',
              key: 'box',
              params: { offset: 100, direction: 'end' },
              effects: [timeEffect as Effect],
            },
            {
              trigger: 'scrollState',
              key: 'custom',
              params: {},
              effects: [customEffect as Effect],
            },
          ],
        },
        { hasGeneratedCSS: true },
      );

      addElement('box');
      addElement('custom');

      expect(animations).toHaveLength(2);
      await flush();
      expect(lastScroll().config.scenes).toHaveLength(2);
    });

    it('attaches a sequence with the generated CSS, which only holds its animations paused', () => {
      stubSupports([SCROLL_TRIGGER_SUPPORTS]);
      const sequence = {
        play: vi.fn(),
        reverse: vi.fn(),
        pause: vi.fn(),
        cancel: vi.fn(),
        progress: vi.fn(),
        onFinish: vi.fn(),
        onAbort: vi.fn(),
        playState: 'idle',
      };
      const getSequence = vi.spyOn(Interact, 'getSequence').mockReturnValue(sequence as any);
      Interact.create(
        {
          interactions: [
            {
              trigger: 'scrollState',
              key: 'box',
              params: { offset: 100 },
              sequences: [{ offset: 100, effects: [{ key: 'box', ...timeEffect } as Effect] }],
            },
          ],
        },
        { hasGeneratedCSS: true },
      );

      addElement('box');

      expect(getSequence).toHaveBeenCalled();
      expect(scrolls).toHaveLength(1);
      tick(lastScroll(), 0, 1, 1);
      expect(sequence.play).toHaveBeenCalledTimes(1);
      tick(lastScroll(), 0, 0, -1);
      expect(sequence.reverse).toHaveBeenCalledTimes(1);
    });

    it('decides by the time rules for a time effect beside gated states', () => {
      stubSupports([SCROLL_TRIGGER_SUPPORTS]);
      // the probe reads 0, which only gates the states
      expect(canUseNativeScrollStateCSS(createElement(), {}, false, '--intrct-stt-0')).toBe(true);
    });
  });

  describe('state effects', () => {
    it('needs the generated query to reach the target from a container strictly around it', () => {
      stubSupports([SCROLL_TIMELINE_SUPPORTS]);
      stubContainerQueries((element, property) =>
        element.id === 'named' && property === 'container-name' ? 'sidebar' : undefined,
      );
      const scroller = createElement();
      scroller.className = 'scroller';
      const inside = createElement(scroller);
      const outside = createElement();
      const named = createElement();
      named.id = 'named';
      const insideNamed = createElement(named);
      const bySelector = { offset: 40, scroller: { scrollerSelector: '.scroller' } };
      const byName = {
        offset: 40,
        scroller: { scrollerSelector: '.scroller', containerName: 'sidebar' },
      };

      expect(canUseNativeScrollStateCSS(inside, bySelector, true)).toBe(true);
      expect(canUseNativeScrollStateCSS(outside, bySelector, true)).toBe(false);
      // a container query doesn't reach the container itself
      expect(canUseNativeScrollStateCSS(scroller, bySelector, true)).toBe(false);
      expect(
        canUseNativeScrollStateCSS(
          inside,
          { offset: 40, scroller: { scrollerSelector: '.missing' } },
          true,
        ),
      ).toBe(false);
      // a container the page names is found by its name
      expect(canUseNativeScrollStateCSS(insideNamed, byName, true)).toBe(true);
      expect(canUseNativeScrollStateCSS(inside, byName, true)).toBe(false);
      expect(canUseNativeScrollStateCSS(outside, { offset: 40 }, true)).toBe(true);
      expect(canUseNativeScrollStateCSS(document.documentElement, { offset: 40 }, true)).toBe(
        false,
      );
    });

    it('needs scroll timelines and style queries for a threshold', () => {
      const target = createElement();

      stubContainerQueries();
      expect(canUseNativeScrollStateCSS(target, { offset: 40 }, true)).toBe(false);

      computedStyleSpy?.mockRestore();
      scrollStateHandler.reset();
      stubSupports([SCROLL_TIMELINE_SUPPORTS]);
      expect(canUseNativeScrollStateCSS(target, { offset: 40 }, true)).toBe(false);
    });

    it('needs scroll-state queries without a threshold, and the scrolled query for a direction', () => {
      const target = createElement();
      const params: ScrollStateParams = { direction: 'end' };

      stubContainerQueries();
      stubSupports([SCROLL_TIMELINE_SUPPORTS]);
      expect(canUseNativeScrollStateCSS(target, params, true)).toBe(false);

      scrollStateHandler.reset();
      stubSupports(['(container-type: scroll-state)']);
      expect(canUseNativeScrollStateCSS(target, params, true)).toBe(true);

      computedStyleSpy?.mockRestore();
      scrollStateHandler.reset();
      expect(canUseNativeScrollStateCSS(target, params, true)).toBe(false);
    });

    it("drives a gated state natively only where the target's probe is set", () => {
      const scroller = createElement();
      scroller.className = 'scroller';
      const target = createElement(scroller);
      const params = { offset: 40, scroller: { scrollerSelector: '.scroller' } };
      const gate = '--intrct-stt-0';

      // the probe is set only where scroll timelines and style queries are supported
      expect(canUseNativeScrollStateCSS(target, params, true, gate)).toBe(false);
      target.style.setProperty(`${gate}-css`, '1');
      expect(canUseNativeScrollStateCSS(target, params, true, gate)).toBe(true);
      expect(canUseNativeScrollStateCSS(target, { ...params, direction: 'end' }, true, gate)).toBe(
        false,
      );
    });

    it('skips effects that cover each other by the ordinary checks, without a gate', () => {
      stubSupports([SCROLL_TIMELINE_SUPPORTS]);
      stubContainerQueries();
      const config = createConfig({ offset: 40, scroller: { scrollerSelector: '.scroller' } }, [
        stateEffect,
        {
          ...stateEffect,
          effectId: 'dim',
          conditions: ['desktop'],
          transition: { duration: 200, styleProperties: [{ name: 'opacity', value: '0.5' }] },
        },
      ]);
      config.conditions = { desktop: { type: 'media', predicate: 'min-width: 900px' } };
      expect(generate(config)).not.toContain('--intrct-stt');

      vi.spyOn(window, 'matchMedia').mockImplementation((query) =>
        createMediaQueryList(
          query,
          withNoReducedMotionPreference((q) => q.includes('900px'))(query),
        ),
      );
      Interact.create(config, { hasGeneratedCSS: true });
      const render = vi
        .spyOn(InteractionController.prototype, 'renderStyle')
        .mockImplementation(() => {});
      const scroller = createElement();
      scroller.className = 'scroller';
      const box = addElement('box', scroller);

      expect(render).not.toHaveBeenCalled();
      expect(scrolls).toHaveLength(0);
      expect(box.dataset.interactEffect).toBeUndefined();
    });

    it('skips a target CSS drives beside one it reaches outside its scroller', () => {
      stubSupports([SCROLL_TIMELINE_SUPPORTS]);
      stubContainerQueries();
      const params = { offset: 40, scroller: { scrollerSelector: '.scroller' } };
      Interact.create(
        createConfig(params, [
          { ...stateEffect, key: 'inside' },
          { ...stateEffect, effectId: 'outline', key: 'outside' },
        ]),
        { hasGeneratedCSS: true },
      );
      const render = vi
        .spyOn(InteractionController.prototype, 'renderStyle')
        .mockImplementation(() => {});
      const scroller = createElement();
      scroller.className = 'scroller';
      const inside = addElement('inside', scroller);
      addElement('outside');
      const box = addElement('box', scroller);

      expect(render).toHaveBeenCalledTimes(1);
      expect(render.mock.contexts[0]).toBe(Interact.getController('outside'));
      expect(scrolls).toHaveLength(1);
      expect(scrolls[0].config.root).toBe(scroller);
      expect(inside.dataset.interactEffect).toBeUndefined();
      expect(box.dataset.interactEffect).toBeUndefined();
    });
  });

  it('removes a toggled state it applied once it stops watching', async () => {
    const source = createElement();
    const controller = addHandler(source, stateEffect, { offset: 10 });
    tick(lastScroll(), 0, 1);
    expect(controller.toggleEffect).toHaveBeenLastCalledWith('highlight', 'add', undefined);

    scrollStateHandler.remove(source);
    expect(controller.toggleEffect).toHaveBeenLastCalledWith('highlight', 'remove', undefined);

    const added = createElement();
    const addController = addHandler(added, { ...stateEffect, stateAction: 'add' }, { offset: 10 });
    await flush();
    tick(lastScroll(), 0, 1);
    scrollStateHandler.remove(added);
    expect(addController.toggleEffect).toHaveBeenCalledTimes(1);
  });
});

describe('scrollState runtime - agreement with generate()', () => {
  const scrollers: ScrollStateParams['scroller'][] = [
    'root',
    'self',
    'nearest',
    { scrollerSelector: '.scroller' },
    { containerName: 'sidebar' },
  ];
  const cases = scrollers.flatMap((scroller) =>
    [0, 100].flatMap((offset) =>
      [undefined, 'end' as const].map((direction) => ({ scroller, offset, direction })),
    ),
  );

  function generateFor(params: ScrollStateParams, effect: object): string {
    return generate({
      interactions: [
        {
          trigger: 'scrollState',
          key: 'box',
          params,
          effects: [{ key: 'box', ...effect } as Effect],
        },
      ],
    });
  }

  it.each(cases)('agrees on time effects for %o', (params) => {
    const css = generateFor(params, timeEffect);

    expect(getScrollStateWiring(timeEffect as Effect, params) === 'trigger').toBe(
      /--anm-trggr-0: --intrct-trggr/.test(css),
    );
  });

  it.each(cases)('agrees on state effects for %o', (params) => {
    const isQueried = (css: string) =>
      /@container [^{]*(style\(--intrct-scrl|scroll-state\()/.test(css);

    expect(getScrollStateWiring(stateEffect as Effect, params) === 'container').toBe(
      isQueried(generateFor(params, stateEffect)),
    );

    const added = { ...stateEffect, stateAction: 'add' };
    expect(getScrollStateWiring(added as Effect, params)).toBeUndefined();
    expect(isQueried(generateFor(params, added))).toBe(false);
  });

  it('covers effects in and out of CSS', () => {
    expect(getScrollStateWiring(timeEffect as Effect, {})).toBe('trigger');
    expect(getScrollStateWiring(timeEffect as Effect, { direction: 'end' })).toBeUndefined();
    expect(getScrollStateWiring(stateEffect as Effect, { direction: 'end' })).toBe('container');
    expect(
      getScrollStateWiring(stateEffect as Effect, {
        offset: 100,
        scroller: { containerName: 'sidebar' },
      }),
    ).toBeUndefined();
    expect(getScrollStateWiring(stateEffect as Effect, { scroller: 'nearest' })).toBeUndefined();
  });

  it('leaves a customEffect to the runtime', () => {
    const customEffect = { effectId: 'custom', customEffect: () => {}, duration: 300 };

    expect(getScrollStateWiring(customEffect as Effect, {})).toBeUndefined();
  });
});
