import { Interact } from '@wix/interact/web';
import { generate } from '@wix/interact';
import type { InteractConfig, InteractPlugin, InteractPluginStyleGenerator } from '@wix/interact';
import { splitTextPlugin, splitTextStyle } from '@wix/splittext/plugin';
import { plainConfig } from '../model/draft';
import { ensurePresetsRegistered } from '../model/validate';

/** The stage a preview runs on. The scene lives in its shadow root, with the generated CSS. */
export interface PreviewHost {
  readonly root: ShadowRoot;
  /** The element that scrolls the scene, for scroll triggers without ViewTimeline. */
  readonly viewport: Element | null;
  /** Renders the scene again from its template, dropping whatever a preview left on it. */
  remount(): void;
  /** Puts the CSS `generate()` wrote for the config on the stage, or removes it with ''. */
  setGeneratedCss(css: string): void;
}

export interface PreviewOptions {
  forceReducedMotion: boolean;
  /** `Interact.allowA11yTriggers`, a page-wide setting the config cannot carry. Default true. */
  allowA11yTriggers?: boolean;
}

/**
 * Plugins the preview runs, registered with `Interact.use()` and passed to `generate()` from one
 * table so the runtime and the generated CSS agree.
 */
const PLUGINS: Record<string, { runtime: InteractPlugin; style: InteractPluginStyleGenerator }> = {
  splitText: {
    runtime: splitTextPlugin as InteractPlugin,
    style: splitTextStyle as InteractPluginStyleGenerator,
  },
};

const pluginStyles = Object.fromEntries(
  Object.entries(PLUGINS).map(([name, { style }]) => [name, style]),
);

let activeHost: PreviewHost | null = null;
let setupDone = false;

function ensureSetup(): void {
  if (setupDone) return;
  // The same registration the validator checks `namedEffect` parameters against.
  ensurePresetsRegistered();
  for (const [name, { runtime }] of Object.entries(PLUGINS)) Interact.use(name, runtime);
  Interact.setup({
    scrollOptionsGetter: () => {
      const root = activeHost?.viewport;
      return root ? { root } : {};
    },
  });
  setupDone = true;
}

interface InteractElement extends HTMLElement {
  connect(): void;
}

/**
 * Runs one config on one stage: generated CSS first, then an Interact instance. Rebuilding with an
 * unchanged config and options does nothing, so moving between lesson steps never restarts what
 * is playing.
 */
export class Preview {
  private instance: Interact | null = null;
  private hasCss = false;
  private signature: string | null = null;

  constructor(private host: PreviewHost) {}

  /** Whether the last `run()` started an instance. */
  get running(): boolean {
    return !!this.instance;
  }

  run(config: InteractConfig, options: PreviewOptions, force = false): void {
    const plain = plainConfig(config);
    const runOptions = { forceReducedMotion: options.forceReducedMotion };
    const allowA11yTriggers = options.allowA11yTriggers ?? true;
    const signature = JSON.stringify([runOptions, allowA11yTriggers, plain]);
    if (!force && signature === this.signature) return;
    this.stop();
    this.signature = signature;
    if (!plain.interactions.length) return;

    activeHost = this.host;
    ensureSetup();
    // Read as handlers are added, so it is set before the instance binds anything.
    Interact.allowA11yTriggers = allowA11yTriggers;
    // Both calls write into the config they get (ids, resolved sequences): give each a copy.
    const css = generate(structuredClone(plain), {
      useFirstChild: true,
      plugins: pluginStyles,
      ...runOptions,
    });
    this.host.setGeneratedCss(css);
    this.hasCss = !!css;
    this.instance = Interact.create(structuredClone(plain), runOptions);
    this.host.root
      .querySelectorAll<InteractElement>('interact-element')
      .forEach((el) => el.connect());
  }

  /**
   * Removes everything the preview put on the stage. Destroying the instance reverts plugins,
   * but states and inline styles stay on the elements, so the scene is rendered again.
   */
  stop(): void {
    const applied = !!this.instance || this.hasCss;
    this.instance?.destroy();
    this.instance = null;
    this.host.root
      .querySelectorAll('interact-element')
      .forEach((el) => el.getAnimations?.({ subtree: true }).forEach((a) => a.cancel()));
    if (this.hasCss) this.host.setGeneratedCss('');
    this.hasCss = false;
    if (applied) this.host.remount();
    this.signature = null;
    if (activeHost === this.host) activeHost = null;
  }
}
