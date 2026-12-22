import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { InteractConfig, TimeEffect } from '../src/types';

type FakeAnimation = {
  calls: string[];
  forward: boolean;
  playState: string;
};

const animations = new Map<HTMLElement, FakeAnimation>();

vi.mock('@wix/motion', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@wix/motion')>()),
  getAnimation: vi.fn((target: HTMLElement) => {
    const fake = {
      calls: [] as string[],
      forward: false,
      playState: 'idle',
      isCSS: false,
      play() {
        fake.calls.push('play');
        fake.forward = true;
        fake.playState = 'running';
      },
      reverse() {
        fake.calls.push('reverse');
        fake.forward = !fake.forward;
        fake.playState = 'running';
      },
      pause() {
        fake.calls.push('pause');
        fake.playState = 'paused';
      },
      cancel() {
        fake.calls.push('cancel');
        fake.forward = false;
        fake.playState = 'idle';
      },
      progress: vi.fn(),
      onFinish: vi.fn(),
      onAbort: vi.fn(),
    };
    animations.set(target, fake);
    return fake;
  }),
}));

import { Interact, add, remove } from '../src/index';

const KEY = 'interest-source';

type TriggerType = NonNullable<TimeEffect['triggerType']>;
type Trigger = 'hover' | 'interest';

const enter = (el: Element) => el.dispatchEvent(new MouseEvent('mouseenter'));
const leave = (el: Element) => el.dispatchEvent(new MouseEvent('mouseleave'));
const focusIn = (el: Element, relatedTarget: Element | null = null) =>
  el.dispatchEvent(new FocusEvent('focusin', { bubbles: true, relatedTarget }));
const focusOut = (el: Element, relatedTarget: Element | null = null) =>
  el.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget }));
// A click on a focusable element moves focus to it first, which is the second enter.
const click = (el: Element) => {
  focusIn(el);
  el.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
};

describe('interest trigger with overlapping pointer and focus', () => {
  let root: HTMLElement;

  beforeEach(() => {
    animations.clear();
    root = document.createElement('div');
    document.body.append(root);
  });

  afterEach(() => {
    remove(KEY);
    Interact.destroy();
    Interact.setup({ allowA11yTriggers: true });
    root.remove();
  });

  function setup(
    triggerType: TriggerType | undefined,
    { trigger = 'interest', condition }: { trigger?: Trigger; condition?: string } = {},
  ) {
    const config: InteractConfig = {
      conditions: condition ? { enabled: { type: 'selector', predicate: condition } } : {},
      interactions: [
        {
          key: KEY,
          trigger,
          effects: [
            {
              duration: 100,
              fill: 'both',
              triggerType,
              keyframeEffect: { name: 'fade', keyframes: [{ opacity: 0 }, { opacity: 1 }] },
              ...(condition ? { conditions: ['enabled'] } : {}),
            },
          ],
        },
      ],
      effects: {},
    };
    Interact.create(config);
    add(root, KEY);
    return animations.get(root)!;
  }

  describe.each<[string, Trigger]>([
    ['interest', 'interest'],
    ['hover upgraded by allowA11yTriggers', 'hover'],
  ])('alternate, %s', (_name, trigger) => {
    it('stays active when the hovered element is clicked, and rests after the pointer leaves', () => {
      const animation = setup('alternate', { trigger });

      enter(root);
      click(root);
      expect(animation.calls).toEqual(['play']);
      expect(animation.forward).toBe(true);

      leave(root);
      expect(animation.calls).toEqual(['play', 'reverse']);
      expect(animation.forward).toBe(false);

      focusOut(root);
      expect(animation.calls).toEqual(['play', 'reverse']);
      expect(animation.forward).toBe(false);
    });

    it('rests after focus, hover, leave, and stays at rest on blur', () => {
      const animation = setup('alternate', { trigger });

      focusIn(root);
      enter(root);
      expect(animation.forward).toBe(true);

      leave(root);
      expect(animation.forward).toBe(false);

      focusOut(root);
      expect(animation.calls).toEqual(['play', 'reverse']);
    });

    it('rests after focus, hover, blur, and stays at rest when the pointer leaves', () => {
      const animation = setup('alternate', { trigger });

      focusIn(root);
      enter(root);
      focusOut(root);
      expect(animation.forward).toBe(false);

      leave(root);
      expect(animation.calls).toEqual(['play', 'reverse']);
    });

    it('activates again on a hover that follows a leave with focus still inside', () => {
      const animation = setup('alternate', { trigger });

      enter(root);
      click(root);
      leave(root);
      enter(root);
      expect(animation.forward).toBe(true);

      leave(root);
      expect(animation.forward).toBe(false);
      expect(animation.calls).toEqual(['play', 'reverse', 'reverse', 'reverse']);
    });
  });

  it('uses the same rule for the default triggerType', () => {
    const animation = setup(undefined);

    enter(root);
    click(root);
    leave(root);

    expect(animation.calls).toEqual(['play', 'reverse']);
  });

  it.each<[string, (el: Element) => void, (el: Element) => void]>([
    ['pointer', enter, leave],
    ['keyboard', focusIn, focusOut],
  ])('alternates on every %s-only enter and leave', (_name, on, off) => {
    const animation = setup('alternate');

    on(root);
    off(root);
    on(root);
    off(root);

    expect(animation.calls).toEqual(['play', 'reverse', 'reverse', 'reverse']);
    expect(animation.forward).toBe(false);
  });

  it('repeat does not restart on the click, and replays on the next hover', () => {
    const animation = setup('repeat');

    enter(root);
    click(root);
    expect(animation.calls).toEqual(['play']);

    leave(root);
    focusOut(root);
    enter(root);
    expect(animation.calls).toEqual(['play', 'cancel', 'play']);
  });

  it('state keeps playing on the click, pauses on leave, and resumes on the next hover', () => {
    const animation = setup('state');

    enter(root);
    click(root);
    expect(animation.calls).toEqual(['play']);

    leave(root);
    focusOut(root);
    enter(root);
    expect(animation.calls).toEqual(['play', 'pause', 'play']);
  });

  it('once still plays once per input method', () => {
    const animation = setup('once');

    enter(root);
    leave(root);
    focusIn(root);
    focusOut(root);
    enter(root);
    focusIn(root);

    expect(animation.calls).toEqual(['play', 'play']);
  });

  it('hover without the a11y upgrade ignores the focus a click causes', () => {
    Interact.setup({ allowA11yTriggers: false });
    const animation = setup('alternate', { trigger: 'hover' });

    enter(root);
    click(root);
    expect(animation.calls).toEqual(['play']);

    leave(root);
    focusOut(root);
    expect(animation.calls).toEqual(['play', 'reverse']);
  });

  it('does not count an enter that a selector condition rejected', () => {
    const animation = setup('alternate', { condition: '.enabled' });

    enter(root);
    expect(animation.calls).toEqual([]);

    root.classList.add('enabled');
    click(root);
    expect(animation.calls).toEqual(['play']);

    leave(root);
    expect(animation.calls).toEqual(['play', 'reverse']);
  });

  describe('inside a listContainer', () => {
    function setupList() {
      root.innerHTML =
        '<ul class="list"><li><a href="#"></a><button></button></li><li><a href="#"></a></li></ul>';
      const config: InteractConfig = {
        interactions: [
          {
            key: KEY,
            trigger: 'interest',
            listContainer: '.list',
            effects: [
              {
                listContainer: '.list',
                duration: 100,
                fill: 'both',
                triggerType: 'alternate',
                keyframeEffect: { name: 'fade', keyframes: [{ opacity: 0 }, { opacity: 1 }] },
              },
            ],
          },
        ],
        effects: {},
      };
      Interact.create(config);
      add(root, KEY);
      const items = Array.from(root.querySelectorAll('li'));
      return { items, fakes: items.map((item) => animations.get(item)!) };
    }

    it('keeps items independent when the pointer moves on from a clicked item', () => {
      const {
        items: [a, b],
        fakes: [animA, animB],
      } = setupList();

      enter(a);
      click(a);
      leave(a);
      enter(b);
      expect([animA.forward, animB.forward]).toEqual([false, true]);

      // clicking B moves focus from A to B
      focusOut(a, b);
      focusIn(b, a);
      expect([animA.forward, animB.forward]).toEqual([false, true]);

      leave(b);
      expect([animA.calls, animB.calls]).toEqual([
        ['play', 'reverse'],
        ['play', 'reverse'],
      ]);
    });

    it('moves the effect with keyboard focus, and holds it while focus stays in one item', () => {
      const {
        items: [a, b],
        fakes: [animA, animB],
      } = setupList();
      const [link, button] = Array.from(a.children);

      focusIn(link);
      focusOut(link, button);
      focusIn(button, link);
      expect(animA.calls).toEqual(['play']);

      focusOut(button, b.firstElementChild);
      focusIn(b.firstElementChild!, button);
      expect(animA.calls).toEqual(['play', 'reverse']);
      expect(animB.calls).toEqual(['play']);
    });
  });
});
