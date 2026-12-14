export type ContextType = '2d' | 'webgl' | 'webgl2';

type ContextByType = {
  '2d': CanvasRenderingContext2D;
  webgl: WebGLRenderingContext;
  webgl2: WebGL2RenderingContext;
};

export type ContextOf<T extends ContextType> = ContextByType[T];

export type ContextAttributesOf<T extends ContextType> = T extends '2d'
  ? CanvasRenderingContext2DSettings
  : WebGLContextAttributes;

export type ContextShouldState = 'ready' | 'running' | 'inactive';

export type ContextCurrentState = 'created' | 'ready' | 'running' | 'inactive' | 'lost';

export type SceneCleanup = () => void;

export type Scene<T extends ContextType = ContextType> = {
  type: T;
  attributes?: ContextAttributesOf<T>;
  mountCanvas(canvas: HTMLCanvasElement): void;
  setup(context: ContextOf<T>): void | SceneCleanup | Promise<void | SceneCleanup>;
};

export type ContextManagerOptions = {
  maxContexts?: number;
  maxFailures?: number;
};

export type SceneValues = Record<string, number>;

export type SceneEventDetail = {
  sceneId?: string;
  values: SceneValues;
};

export type CanvasEffectRenderer = {
  render(values: SceneValues): void;
  destroy?(): void;
};

export type CanvasEffectSetupOptions = {
  params: Record<string, unknown>;
  root: HTMLElement;
};

export type CanvasEffect<T extends ContextType = ContextType> = {
  type: T;
  attributes?: ContextAttributesOf<T>;
  setup(
    context: ContextOf<T>,
    options: CanvasEffectSetupOptions,
  ): CanvasEffectRenderer | Promise<CanvasEffectRenderer>;
};

export type CanvasSceneConfig = {
  sceneId: string;
  effect?: string;
  params?: Record<string, unknown>;
  container?: string;
  prepareMargin?: string;
};
