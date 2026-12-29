import { afterEach, describe, expect, it, vi } from 'vitest';
import { Interact, add, generate, remove } from '../src';
import { InteractionController } from '../src/core/InteractionController';
import { createMediaQueryList, withNoReducedMotionPreference } from './matchMedia';
import type { InteractConfig } from '../src/types';

// the fizban controllers start a microtask after they're attached
const flush = () => new Promise<void>((resolve) => queueMicrotask(resolve));

describe('scrollState generated CSS detection', () => {
  afterEach(() => {
    Interact.destroy();
    document.head.replaceChildren();
    document.body.replaceChildren();
    vi.restoreAllMocks();
  });

  function setup(options: { configIndex?: number; hasGeneratedCSS?: boolean } = {}) {
    const config: InteractConfig = {
      interactions: [
        {
          key: 'header',
          trigger: 'scrollState',
          params: { offset: 80, scroller: { scrollerSelector: '#main' } },
          effects: [
            { effectId: 'fade', transitionProperties: [{ name: 'opacity', value: '0' }] },
            { effectId: 'red', transitionProperties: [{ name: 'color', value: 'red' }] },
          ],
        },
      ],
    };
    const main = document.createElement('main');
    main.id = 'main';
    const header = document.createElement('header');
    main.append(header);
    document.body.append(main);
    const render = vi
      .spyOn(InteractionController.prototype, 'renderStyle')
      .mockImplementation(() => {});
    Interact.create(config, { reducedMotionPolicy: 'ignore', ...options });
    add(header, 'header');
    return render;
  }

  it('renders the gated states without generated CSS', () => {
    expect(setup()).toHaveBeenCalled();
  });

  it('leaves the gated states to the generated CSS given hasGeneratedCSS', () => {
    expect(setup({ hasGeneratedCSS: true })).not.toHaveBeenCalled();
  });

  it("detects the generated CSS by its config's style element", () => {
    document.head.innerHTML = '<style data-interact-style="1"></style>';
    expect(setup({ configIndex: 1 })).not.toHaveBeenCalled();
  });

  it("ignores another config's style element", () => {
    document.head.innerHTML = '<style data-interact-style="1"></style>';
    expect(setup()).toHaveBeenCalled();
  });

  it('prefers hasGeneratedCSS over the style element', () => {
    document.head.innerHTML = '<style data-interact-style="0"></style>';
    expect(setup({ hasGeneratedCSS: false })).toHaveBeenCalled();
  });
});

describe('scrollState cascade fallback', () => {
  afterEach(() => {
    Interact.destroy();
    document.body.replaceChildren();
    vi.restoreAllMocks();
  });

  function setup(desktop: boolean, marker?: string, forceReducedMotion = false, mockMedia = true) {
    const config: InteractConfig = {
      effects: { subtle: { transitionProperties: [{ name: 'opacity', value: '0.5' }] } },
      conditions: { desktop: { type: 'media', predicate: 'min-width: 900px' } },
      interactions: [
        {
          key: 'header',
          trigger: 'scrollState',
          params: { offset: 80, scroller: { scrollerSelector: '#main' } },
          effects: [
            {
              effectId: 'fade',
              reducedMotionPolicy: forceReducedMotion ? 'subtle' : 'ignore',
              transitionProperties: [{ name: 'opacity', value: '0' }],
            },
            {
              effectId: 'red',
              conditions: ['desktop'],
              transitionProperties: [{ name: 'color', value: 'red' }],
            },
          ],
        },
      ],
    };
    const options = { reducedMotionPolicy: 'ignore' as const, configIndex: 2, forceReducedMotion };
    const css = generate(config, { ...options, useFirstChild: marker !== '0' });
    if (marker === '0') expect(css).not.toContain('--intrct-stt-c2-0-css: 1');
    else expect(css).toContain('@container style(--intrct-stt-c2-0) {');
    const main = document.createElement('main');
    main.id = 'main';
    Object.defineProperty(main, 'scrollHeight', { value: 500 });
    main.scrollTop = 100;
    const header = document.createElement('header');
    main.append(header);
    document.body.append(main);
    // jsdom doesn't evaluate container queries. Simulate the computed probe on the target.
    if (marker === '1') header.style.setProperty('--intrct-stt-c2-0-css', marker);
    if (mockMedia) {
      vi.spyOn(window, 'matchMedia').mockImplementation((query) =>
        createMediaQueryList(query, desktop),
      );
    }
    const render = vi
      .spyOn(InteractionController.prototype, 'renderStyle')
      .mockImplementation(() => {});
    const listen = vi.spyOn(main, 'addEventListener');
    Interact.create(config, { ...options, hasGeneratedCSS: marker !== undefined });
    add(header, 'header');
    return { main, header, listen, render };
  }

  it.each([
    [true, 'red'],
    [false, 'fade'],
  ] as const)('activates only the winning state (desktop: %s)', async (desktop, winner) => {
    const { main, header, render } = setup(desktop, '0');
    await flush();
    expect(render).not.toHaveBeenCalled();
    expect(header.dataset.interactEffect).toBe(winner);
    main.scrollTop = 80;
    main.dispatchEvent(new Event('scroll'));
    await vi.waitFor(() => expect(header.dataset.interactEffect).toBe(''));
    main.scrollTop = 81;
    main.dispatchEvent(new Event('scroll'));
    await vi.waitFor(() =>
      expect(Interact.getController('header')?.getActiveEffects()).toEqual([winner]),
    );
    remove('header');
    expect(header.dataset.interactEffect).toBe('');
  });

  it('safely drains a scroll frame queued before the last watcher is removed', async () => {
    const { main, header } = setup(false, '0');
    await flush();
    const frame = vi.spyOn(window, 'requestAnimationFrame').mockReturnValue(1);
    main.dispatchEvent(new Event('scroll'));
    expect(frame).toHaveBeenCalledOnce();

    remove('header');
    // The last unsubscribe releases its watcher, then the group rebuild tears down fizban.
    await Promise.resolve();
    await Promise.resolve();
    expect(() => frame.mock.calls[0][0](0)).not.toThrow();
    expect(header.dataset.interactEffect).toBe('');
  });

  it('switches the active state to the new winner while past the offset', async () => {
    let desktop = false;
    const listeners = new Set<() => void>();
    vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({
      ...createMediaQueryList(
        query,
        withNoReducedMotionPreference((q) => desktop && q.includes('900px'))(query),
      ),
      addEventListener: (_: string, listener: () => void) => {
        if (query.includes('900px')) listeners.add(listener);
      },
      removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
    }));
    const { header, render } = setup(false, '0', false, false);
    await flush();
    expect(header.dataset.interactEffect).toBe('fade');

    const change = (matches: boolean) => {
      desktop = matches;
      [...listeners].forEach((listener) => listener());
    };

    // the old winner's state is removed before the new one's is applied, in the same task
    change(true);
    expect(header.dataset.interactEffect).toBe('red');
    change(false);
    expect(header.dataset.interactEffect).toBe('fade');
    expect(render).not.toHaveBeenCalled();
  });

  it('does not attach a listener or inject styles when the style query works', async () => {
    const { header, listen, render } = setup(true, '1');
    await flush();
    expect(header.dataset.interactEffect).toBeUndefined();
    expect(listen).not.toHaveBeenCalled();
    expect(render).not.toHaveBeenCalled();
  });

  it('renders the selected state when there is no generated stylesheet', async () => {
    const { header, render } = setup(false);
    await flush();
    expect(render).toHaveBeenCalledOnce();
    expect(header.dataset.interactEffect).toBe('fade');
  });

  it('retains the gate when a reduced-motion replacement changes the state body', async () => {
    const { header } = setup(false, '0', true);
    await flush();
    expect(header.dataset.interactEffect).toBe('fade');
  });

  it('applies only the winner again when its element reconnects past the offset', async () => {
    const { header, render } = setup(true, '0');
    await flush();
    expect(header.dataset.interactEffect).toBe('red');

    remove('header');
    expect(header.dataset.interactEffect).toBe('');
    add(header, 'header');
    await flush();

    expect(Interact.getController('header')?.getActiveEffects()).toEqual(['red']);
    expect(render).not.toHaveBeenCalled();
  });
});

describe('scrollState cascade fallback at other use sites', () => {
  afterEach(() => {
    Interact.destroy();
    document.body.replaceChildren();
    vi.restoreAllMocks();
  });

  const conditions: InteractConfig['conditions'] = {
    desktop: { type: 'media', predicate: 'min-width: 900px' },
  };
  const params = { offset: 80, scroller: { scrollerSelector: '#main' } };
  const options = { reducedMotionPolicy: 'ignore' as const };
  const fade = { transitionProperties: [{ name: 'opacity', value: '0' }] };
  const red = { transitionProperties: [{ name: 'color', value: 'red' }] };

  // the scroller is past the offset on load
  function mount(config: InteractConfig, desktop: boolean, keys: string[]) {
    document.body.innerHTML =
      '<main id="main"><header><h1 class="title"></h1><ul class="items"><li></li><li></li></ul></header><footer></footer></main>';
    const main = document.querySelector('main')!;
    Object.defineProperty(main, 'scrollHeight', { value: 500 });
    main.scrollTop = 100;
    vi.spyOn(window, 'matchMedia').mockImplementation((query) =>
      createMediaQueryList(query, desktop),
    );
    const render = vi
      .spyOn(InteractionController.prototype, 'renderStyle')
      .mockImplementation(() => {});
    const listen = vi.spyOn(main, 'addEventListener');
    Interact.create(config, { ...options, hasGeneratedCSS: true });
    keys.forEach((key) => add(document.querySelector<HTMLElement>(key)!, key));
    return { header: document.querySelector('header')!, render, listen };
  }

  function sharedConfig(): InteractConfig {
    return {
      conditions,
      effects: { fade, red },
      interactions: [
        {
          key: 'header',
          trigger: 'scrollState',
          params,
          effects: [{ effectId: 'fade' }, { effectId: 'red', conditions: ['desktop'] }],
        },
        { key: 'footer', trigger: 'scrollState', params, effects: [{ effectId: 'fade' }] },
      ],
    };
  }

  it('keeps the gate on the use site of a shared effect, not on its definition', async () => {
    const config = sharedConfig();
    expect(generate(config, options)).toContain('@container style(--intrct-stt-0) {');
    const { header, render } = mount(config, false, ['header', 'footer']);
    await flush();

    expect(header.dataset.interactEffect).toBe('fade');
    expect(document.querySelector('footer')!.dataset.interactEffect).toBe('fade');
    // only the footer's ungated use renders its own state CSS
    expect(render.mock.contexts).toEqual([Interact.getController('footer')]);
  });

  it("leaves a referenced gated state to the CSS where its target's probe is set", async () => {
    const config = sharedConfig();
    config.interactions.pop();
    const { header, render, listen } = mount(config, true, []);
    header.style.setProperty('--intrct-stt-0-css', '1');
    add(header, 'header');
    await flush();

    expect(header.dataset.interactEffect).toBeUndefined();
    expect(listen).not.toHaveBeenCalled();
    expect(render).not.toHaveBeenCalled();
  });

  it.each([
    ['a nested selector', { selector: '.title' }, (header: HTMLElement) => [header]],
    [
      'a list',
      { listContainer: '.items' },
      (header: HTMLElement) => [...header.querySelectorAll<HTMLElement>('li')],
    ],
  ])(
    'selects the winner at runtime for %s, beside the generated CSS',
    async (_, target, marked) => {
      const config: InteractConfig = {
        conditions,
        interactions: [
          {
            key: 'header',
            trigger: 'scrollState',
            params,
            effects: [
              { effectId: 'fade', ...target, ...fade },
              { effectId: 'red', ...target, ...red, conditions: ['desktop'] },
            ],
          },
        ],
      };
      // no wrapper the target can query, so no probe
      expect(generate(config, options)).not.toContain('--intrct-stt-0-css');
      const { header, render, listen } = mount(config, true, ['header']);
      await flush();

      expect(listen).toHaveBeenCalledWith('scroll', expect.any(Function), { passive: true });
      expect(render).not.toHaveBeenCalled();
      marked(header).forEach((element) => expect(element.dataset.interactEffect).toBe('red'));
    },
  );
});
