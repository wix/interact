import type {
  CanvasEffectSetupOptions,
  ContextAttributesOf,
  ContextOf,
  ContextType,
  SceneValues,
} from '@wix/interact-canvas';

/** The `$htmlInCanvas` value. */
export type HtmlInCanvasConfig = {
  /** Unique per page, in the same namespace as `$canvas` scenes. */
  sceneId: string;
  /** A name given to `registerHtmlCanvasEffects()`. Absent: wait for the scene. */
  effect?: string;
  /** Selector, inside the keyed element, of the HTML to draw. Default: its first element child. */
  source?: string;
  /** Selector, inside the keyed element, of the canvas' parent. Default: the source's parent. */
  container?: string;
  params?: Record<string, unknown>;
  prepareMargin?: string;
  /** `false`: the drawn HTML is inert. Default `true`. */
  interactive?: boolean;
  /** Whether the canvas takes its height from the HTML or from its container. Default `content`. */
  fit?: 'content' | 'container';
  /** Without the API: leave the HTML as it is, or hide it. Default `html`. */
  fallback?: 'html' | 'hide';
};

/** The params the adapter itself reads; everything else is the effect's. */
export type HtmlSceneParams = Pick<HtmlInCanvasConfig, 'source' | 'interactive' | 'fit'>;

/** `dx, dy`, or `dx, dy, dw, dh`, or a source rectangle (CSS px) and then a destination one. */
export type DrawArguments =
  | []
  | [dx: number, dy: number]
  | [dx: number, dy: number, dw: number, dh: number]
  | [
      sx: number,
      sy: number,
      sw: number,
      sh: number,
      dx: number,
      dy: number,
      dw: number,
      dh: number,
    ];

export type TextureOptions = {
  /** Keep this texture up to date instead of a new one. Its owner deletes it. */
  target?: WebGLTexture;
  /** Default `true`, which is what a canvas with the default attributes expects. */
  premultiply?: boolean;
  /** Default `false`: the first row of the texture is the top of the HTML. */
  flipY?: boolean;
};

export type HtmlScene = {
  canvas: HTMLCanvasElement;
  /** What is drawn: a wrapper the adapter puts around the source. */
  element: HTMLElement;
  source: HTMLElement;
  /** Canvas grid px, and the number of grid px in a CSS px. */
  size(): { width: number; height: number; scale: number };
  /** 2D only. Draws the HTML; destinations are in grid px. */
  draw(...rect: DrawArguments): void;
  /** WebGL only. A texture of the HTML, uploaded again whenever the HTML changes. */
  texture(options?: TextureOptions): WebGLTexture;
  /** Tells the browser where the HTML appears, in CSS px of the canvas; `null`: nowhere. */
  place(transform: DOMMatrixInit | null): void;
  requestPaint(): void;
};

export type HtmlCanvasRenderer = {
  /** Runs when a value arrives or the HTML changes (`changed`), on a cleared canvas. */
  render(values: SceneValues, frame: { changed: boolean }): void;
  /**
   * Where the HTML is after `render`. Default: where `draw()` put it, or filling the canvas. With
   * `null` it can't be clicked, but is still read by assistive technology.
   */
  geometry?(values: SceneValues): DOMMatrixInit | null;
  destroy?(): void;
};

export type HtmlCanvasEffect<T extends ContextType = ContextType> = {
  type: T;
  attributes?: ContextAttributesOf<T>;
  setup(
    context: ContextOf<T>,
    html: HtmlScene,
    options: CanvasEffectSetupOptions,
  ): HtmlCanvasRenderer | Promise<HtmlCanvasRenderer>;
};
