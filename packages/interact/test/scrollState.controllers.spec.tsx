import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { getSequence } from '@wix/motion';
import { Interact, add, remove } from '../src/web';
import { Interaction } from '../src/react';
import scrollStateHandler from '../src/handlers/scrollState';
import type { Effect, InteractConfig } from '../src/types';

const { scrolls, sequences } = vi.hoisted(() => ({
  scrolls: [] as any[],
  sequences: [] as any[],
}));

vi.mock('@wix/motion', async () => {
  const actual = await vi.importActual<typeof import('@wix/motion')>('@wix/motion');
  return {
    ...actual,
    getSequence: vi.fn(() => {
      const sequence = {
        play: vi.fn(),
        reverse: vi.fn(),
        pause: vi.fn(),
        cancel: vi.fn(),
        progress: vi.fn(),
        onFinish: vi.fn(),
        onAbort: vi.fn(),
        playState: 'idle',
        animationGroups: [],
        addGroups: vi.fn(),
        removeGroups: vi.fn(() => []),
      };
      sequences.push(sequence);
      return sequence;
    }),
    createAnimationGroups: vi.fn(() => []),
  };
});

vi.mock('fizban', async (importOriginal) => ({
  ...(await importOriginal<typeof import('fizban')>()),
  Scroll: vi.fn(function (this: any, config: any) {
    this.config = config;
    this.progress = { p: 0, prevP: 0, vp: 0 };
    this.setupEffect = vi.fn();
    this.resetProgress = vi.fn();
    this.tick = vi.fn();
    this.destroy = vi.fn();
    scrolls.push(this);
  }),
  resolveScrollSource: vi.fn(() => window),
}));

const flush = () => new Promise<void>((resolve) => queueMicrotask(resolve));

function lastScroll() {
  return scrolls[scrolls.length - 1];
}

function tick(scroll: any, progress: number, velocity: number) {
  const [scene] = scroll.config.scenes;
  scene.effect(scene, progress, velocity);
}

const config: InteractConfig = {
  interactions: [
    {
      trigger: 'scrollState',
      key: 'box',
      params: { offset: 100 },
      sequences: [
        {
          offset: 50,
          effects: [
            {
              key: 'box',
              listContainer: '.dots',
              keyframeEffect: { name: 'pop', keyframes: [{ opacity: 0 }, { opacity: 1 }] },
              duration: 300,
            } as Effect,
          ],
        },
      ],
    },
  ],
};

type Mounted = { dots: () => HTMLElement[]; unmount(): void; remount(): void };

const DOTS = '<div class="dots"><i></i><i></i><i></i></div>';

const controllers: [string, boolean, () => Mounted][] = [
  [
    'vanilla',
    false,
    () => {
      const root = document.createElement('div');
      root.innerHTML = DOTS;
      document.body.append(root);
      add(root, 'box');
      return {
        dots: () => [...root.querySelectorAll<HTMLElement>('i')],
        unmount: () => remove('box'),
        remount: () => add(root, 'box'),
      };
    },
  ],
  [
    'custom element',
    true,
    () => {
      const root = document.createElement('interact-element');
      root.dataset.interactKey = 'box';
      root.innerHTML = `<div>${DOTS}</div>`;
      document.body.append(root);
      return {
        dots: () => [...root.querySelectorAll<HTMLElement>('i')],
        unmount: () => root.remove(),
        remount: () => document.body.append(root),
      };
    },
  ],
  [
    'react',
    false,
    () => {
      const tree = () => (
        <Interaction tagName="div" interactKey="box">
          <div className="dots">
            <i />
            <i />
            <i />
          </div>
        </Interaction>
      );
      let mounted = render(tree());
      return {
        dots: () => [...mounted.container.querySelectorAll<HTMLElement>('i')],
        unmount: () => mounted.unmount(),
        remount: () => {
          mounted = render(tree());
        },
      };
    },
  ],
];

beforeEach(() => {
  scrolls.length = 0;
  sequences.length = 0;
  vi.mocked(getSequence).mockClear();
  scrollStateHandler.reset();
});

afterEach(() => {
  cleanup();
  Interact.destroy();
  document.body.innerHTML = '';
});

describe.each(controllers)('scrollState sequences (%s)', (_, useCustomElement, mount) => {
  it('plays the sequence of the list on enter and reverses it on leave', async () => {
    Interact.create(config, { useCustomElement });
    const { dots } = mount();
    await flush();

    expect(getSequence).toHaveBeenCalledOnce();
    const [options, groups] = vi.mocked(getSequence).mock.calls[0];
    expect(options).toMatchObject({ offset: 50 });
    expect(groups.map(({ target }) => target)).toEqual([dots()]);
    expect(scrolls).toHaveLength(1);
    const [sequence] = sequences;

    tick(lastScroll(), 1, 1);
    expect(sequence.play).toHaveBeenCalledOnce();
    tick(lastScroll(), 0, -1);
    expect(sequence.reverse).toHaveBeenCalledOnce();
    tick(lastScroll(), 1, 1);
    expect(sequence.reverse).toHaveBeenCalledTimes(2);
  });

  it('cancels the sequence and stops watching once unmounted', async () => {
    Interact.create(config, { useCustomElement });
    const { unmount } = mount();
    await flush();
    const scroll = lastScroll();
    const [sequence] = sequences;

    unmount();
    await vi.waitFor(() => expect(scroll.destroy).toHaveBeenCalledOnce());

    expect(sequence.cancel).toHaveBeenCalled();
    expect([...Interact.sequenceCache.keys()].some((key) => key.startsWith('box::'))).toBe(false);
    tick(scroll, 1, 1);
    expect(sequence.play).not.toHaveBeenCalled();
  });

  it('attaches a new sequence when mounted again', async () => {
    Interact.create(config, { useCustomElement });
    const { unmount, remount } = mount();
    await flush();
    unmount();
    remount();
    await flush();

    expect(getSequence).toHaveBeenCalledTimes(2);
    const [first, second] = sequences;
    expect(scrolls.filter(({ destroy }) => !destroy.mock.calls.length)).toHaveLength(1);

    tick(lastScroll(), 1, 1);
    expect(second.play).toHaveBeenCalledOnce();
    expect(first.play).not.toHaveBeenCalled();
  });
});
