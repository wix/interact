import { afterEach, describe, expect, it, vi } from 'vitest';
import { createHtmlInCanvasPlugin } from '../src/plugin';

/** Just enough of an element for the plugin: it finds things, marks them and hides them. */
const fakeElement = () => {
  const attributes = new Set<string>();
  const styles = new Map<string, string>();
  return {
    attributes,
    styles,
    parentElement: null as unknown,
    firstElementChild: null as unknown,
    querySelector: (_selector: string): unknown => null,
    setAttribute: (name: string) => attributes.add(name),
    removeAttribute: (name: string) => attributes.delete(name),
    style: {
      getPropertyValue: (name: string) => styles.get(name) ?? '',
      getPropertyPriority: () => '',
      setProperty: (name: string, value: string) => styles.set(name, value),
    },
  };
};

const build = ({ supported = true, nested = false } = {}) => {
  const root = fakeElement();
  const source = fakeElement();
  const parent = nested ? fakeElement() : root;
  source.parentElement = parent;
  root.firstElementChild = source;
  root.querySelector = (selector) => (selector === '.card' ? source : null);
  const cleanup = vi.fn();
  const marks: boolean[] = [];
  const canvas = Object.assign(
    vi.fn((_value: unknown, _context: { root: HTMLElement }) => {
      marks.push(parent.attributes.size > 0);
      return cleanup;
    }),
    { schema: {} },
  );
  const plugin = createHtmlInCanvasPlugin(canvas, {
    supported: () => supported,
  });
  return {
    run: (value: object) => plugin(value, { root: root as unknown as HTMLElement }),
    canvas,
    cleanup,
    source,
    parent,
    marks,
  };
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('$htmlInCanvas with the API', () => {
  it('declares a canvas scene and returns its cleanup', () => {
    const { run, canvas, cleanup } = build();
    const result = run({
      sceneId: 'card',
      effect: 'frost',
      source: '.card',
      params: { amount: 2 },
      prepareMargin: '10%',
      interactive: false,
    });
    expect(result).toBe(cleanup);
    expect(canvas.mock.calls[0][0]).toEqual({
      sceneId: 'card',
      effect: 'frost',
      prepareMargin: '10%',
      container: undefined,
      params: {
        amount: 2,
        source: '.card',
        interactive: false,
        fit: undefined,
      },
    });
  });

  it("puts the canvas in the source's parent", () => {
    const { run, canvas, parent, marks } = build({ nested: true });
    run({ sceneId: 'card', effect: 'frost', source: '.card' });
    expect(canvas.mock.calls[0][0]).toMatchObject({
      container: '[data-html-in-canvas-container]',
    });
    expect(marks).toEqual([true]);
    expect(parent.attributes.size).toBe(0);
  });

  it('puts the canvas in the container it is given', () => {
    const { run, canvas, marks } = build({ nested: true });
    run({ sceneId: 'card', effect: 'frost', container: '.media' });
    expect(canvas.mock.calls[0][0]).toMatchObject({ container: '.media' });
    expect(marks).toEqual([false]);
  });

  it('waits through the canvas plugin', () => {
    const { run, canvas } = build();
    run({ sceneId: 'card' });
    expect(canvas.mock.calls[0][0]).toEqual({ sceneId: 'card' });
  });

  it('reports a source that matches nothing', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { run, canvas } = build();
    expect(run({ sceneId: 'card', effect: 'frost', source: '.typo' })).toBeUndefined();
    expect(canvas).not.toHaveBeenCalled();
    expect(error.mock.calls[0][0]).toContain('.typo');
  });
});

describe('$htmlInCanvas without the API', () => {
  it('leaves the HTML alone and creates no scene', () => {
    const { run, canvas, source } = build({ supported: false });
    expect(run({ sceneId: 'card', effect: 'frost' })).toBeUndefined();
    expect(canvas).not.toHaveBeenCalled();
    expect(source.styles.size).toBe(0);
  });

  it('does not hold back what waits for the scene', () => {
    const { run, canvas } = build({ supported: false });
    expect(run({ sceneId: 'card' })).toBeUndefined();
    expect(canvas).not.toHaveBeenCalled();
  });

  it('hides the HTML when asked to, until cleanup', () => {
    const { run, source } = build({ supported: false });
    const show = run({ sceneId: 'card', effect: 'frost', fallback: 'hide' });
    expect(source.styles.get('display')).toBe('none');
    (show as () => void)();
    expect(source.styles.get('display')).toBe('');
  });
});
