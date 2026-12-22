import type { KamposModule } from '@wix/interact-canvas/kampos';
import { describe, expect, it } from 'vitest';
import { createHtmlKamposEffects } from '../src/kampos';
import type { HtmlScene } from '../src/types';

describe('kampos bindings', () => {
  it('keep the components of a property that other values set', () => {
    // Like kampos' channelSplit: setting `red` keeps the component it isn't given.
    const offset = { x: 0, y: 0 };
    const split = {
      get red() {
        return { ...offset };
      },
      set red(value: { x?: number; y?: number }) {
        Object.assign(offset, value);
      },
    };
    class Kampos {
      data = { source: { texture: {} } };
      setSource() {}
      draw() {}
      destroy() {}
    }
    const { scene } = createHtmlKamposEffects(
      {
        Kampos,
        noise: {},
        effects: { channelSplit: () => split },
      } as unknown as KamposModule,
      {
        scene: {
          effects: [{ name: 'channelSplit' }],
          bindings: { redX: 'channelSplit.red.x', redY: 'channelSplit.red.y' },
        },
      },
    );
    const renderer = scene.setup(
      {} as WebGLRenderingContext,
      { canvas: {}, texture: () => ({}) } as unknown as HtmlScene,
      { params: {}, root: {} as HTMLElement },
    );
    if (renderer instanceof Promise) throw new Error('unexpected promise');

    renderer.render({ redX: 0.25, redY: 0.5 }, { changed: false });
    expect(split.red).toEqual({ x: 0.25, y: 0.5 });
    renderer.render({ redX: 0.75 }, { changed: false });
    expect(split.red).toEqual({ x: 0.75, y: 0.5 });
  });
});
