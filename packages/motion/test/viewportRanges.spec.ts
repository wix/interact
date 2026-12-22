import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { setViewProgressRanges } from '../src/api/viewportRanges';

const VIEWPORTS: Record<string, { width: number; height: number }> = {
  '': { width: 390, height: 700 },
  s: { width: 390, height: 650 },
  l: { width: 390, height: 844 },
  d: { width: 390, height: 750 },
};

let observers: MockResizeObserver[] = [];

class MockResizeObserver {
  callback: ResizeObserverCallback;
  boxes: HTMLElement[] = [];

  constructor(callback: ResizeObserverCallback) {
    this.callback = callback;
    observers.push(this);
  }

  observe(box: HTMLElement) {
    this.boxes.push(box);
  }

  disconnect() {
    this.boxes = [];
  }

  notify(viewports = VIEWPORTS) {
    const entries = this.boxes.map((box) => {
      const kind = box.style.width.replace(/^100|vw$/g, '');
      return { target: box, contentRect: viewports[kind] } as unknown as ResizeObserverEntry;
    });
    this.callback(entries, this as unknown as ResizeObserver);
  }
}

const rejectViewportUnits = (value: string) => {
  if (/\d(s|l|d)?v(w|h|i|b|min|max)/.test(value)) {
    throw new TypeError('Type error');
  }
};

let created: Animation[] = [];

function createAnimation(reject: (value: string) => void = rejectViewportUnits) {
  const target = document.createElement('div');
  document.body.appendChild(target);
  const animation = new EventTarget() as Animation & { rangeStart: string; rangeEnd: string };
  const ranges: Record<string, string> = {};

  for (const name of ['rangeStart', 'rangeEnd']) {
    Object.defineProperty(animation, name, {
      get: () => ranges[name],
      set: (value: string) => {
        reject(value);
        ranges[name] = value;
      },
    });
  }
  Object.defineProperty(animation, 'effect', { value: { target } });
  created.push(animation);

  return { animation, target };
}

const probes = () => document.querySelectorAll('body > div[aria-hidden="true"]');

describe('setViewProgressRanges', () => {
  beforeEach(() => {
    observers = [];
    vi.stubGlobal('ResizeObserver', MockResizeObserver);
  });

  afterEach(() => {
    created.forEach((animation) => animation.dispatchEvent(new Event('cancel')));
    created = [];
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
  });

  test('keeps viewport units when the browser accepts them', () => {
    const { animation } = createAnimation(() => {});

    setViewProgressRanges(animation, 'cover 0%', 'cover calc(0% + calc(100svh + 57px))');

    expect(animation.rangeEnd).toBe('cover calc(0% + calc(100svh + 57px))');
    expect(observers).toHaveLength(0);
    expect(probes()).toHaveLength(0);
  });

  test('writes each viewport unit in px from its own viewport size when the browser rejects them', () => {
    const { animation } = createAnimation();

    setViewProgressRanges(
      animation,
      'cover -10vh',
      'cover calc(0% + 100svh + 50lvh + 10dvh + 10vw)',
    );
    observers[0].notify();

    expect(animation.rangeStart).toBe('cover -70px');
    expect(animation.rangeEnd).toBe('cover calc(0% + 650px + 422px + 75px + 39px)');
  });

  test('resolves vmin, vmax, vi and vb', () => {
    const { animation } = createAnimation();

    setViewProgressRanges(animation, 'cover calc(10vmin + 10svmax)', 'cover calc(10vi + 10lvb)');
    observers[0].notify();

    expect(animation.rangeStart).toBe('cover calc(39px + 65px)');
    expect(animation.rangeEnd).toBe('cover calc(39px + 84.4px)');
  });

  test('writes the ranges again when a viewport size changes', () => {
    const { animation } = createAnimation();

    setViewProgressRanges(animation, 'cover 0%', 'cover calc(0% + 100svh)');
    observers[0].notify();
    observers[0].notify({ ...VIEWPORTS, s: { width: 844, height: 390 } });

    expect(animation.rangeEnd).toBe('cover calc(0% + 390px)');
  });

  test('shares one probe per document, and writes a later animation from the known sizes', () => {
    const first = createAnimation();
    const second = createAnimation();

    setViewProgressRanges(first.animation, 'cover 0%', 'cover calc(0% + 100vh)');
    observers[0].notify();
    setViewProgressRanges(second.animation, 'cover 0%', 'cover calc(0% + 100dvh)');

    expect(observers).toHaveLength(1);
    expect(probes()).toHaveLength(1);
    expect(second.animation.rangeEnd).toBe('cover calc(0% + 750px)');
  });

  test('removes the probe once its last animation is cancelled', () => {
    const first = createAnimation();
    const second = createAnimation();

    setViewProgressRanges(first.animation, 'cover 0%', 'cover calc(0% + 100vh)');
    setViewProgressRanges(second.animation, 'cover 0%', 'cover calc(0% + 100vh)');
    observers[0].notify();

    first.animation.dispatchEvent(new Event('cancel'));
    expect(probes()).toHaveLength(1);

    second.animation.dispatchEvent(new Event('cancel'));
    expect(probes()).toHaveLength(0);
    expect(observers[0].boxes).toHaveLength(0);
  });

  test('stops writing an animation whose target left the document', () => {
    const { animation, target } = createAnimation();

    setViewProgressRanges(animation, 'cover 0%', 'cover calc(0% + 100vh)');
    observers[0].notify();
    target.remove();
    observers[0].notify({ ...VIEWPORTS, '': { width: 390, height: 500 } });

    expect(animation.rangeEnd).toBe('cover calc(0% + 700px)');
    expect(probes()).toHaveLength(0);
  });

  test('rethrows a TypeError for a range without viewport units', () => {
    const { animation } = createAnimation(() => {
      throw new TypeError('Type error');
    });

    expect(() => setViewProgressRanges(animation, 'cover 1em', 'cover 100%')).toThrow(TypeError);
    expect(probes()).toHaveLength(0);
  });

  test('rethrows an error that is not a TypeError', () => {
    const error = new DOMException('No target', 'InvalidStateError');
    const { animation } = createAnimation(() => {
      throw error;
    });

    expect(() => setViewProgressRanges(animation, 'cover 10vh', 'cover 100%')).toThrow(
      expect.objectContaining({ name: 'InvalidStateError' }),
    );
    expect(probes()).toHaveLength(0);
  });
});
