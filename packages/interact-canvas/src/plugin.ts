import { contextManager, type ContextManager } from './ContextManager';
import type {
  CanvasEffect,
  CanvasEffectRenderer,
  CanvasSceneConfig,
  SceneEventDetail,
  SceneValues,
} from './types';

export const SCENE_EVENT = 'interact:scene';

const DEFAULT_PREPARE_MARGIN = '50%';

const effects = new Map<string, CanvasEffect>();

export const registerCanvasEffects = (definitions: Record<string, CanvasEffect>): void => {
  Object.entries(definitions).forEach(([name, effect]) => effects.set(name, effect));
};

type PluginContext = { root: HTMLElement };

type Readiness = { promise: Promise<void>; resolve: () => void };

const createReadiness = (): Readiness => {
  let resolve!: () => void;
  const promise = new Promise<void>((settle) => (resolve = settle));
  return { promise, resolve };
};

export const createCanvasPlugin = (manager: ContextManager = contextManager) => {
  const readinesses = new Map<string, Readiness>();

  const readinessOf = (sceneId: string) => {
    let readiness = readinesses.get(sceneId);
    if (!readiness) {
      readiness = createReadiness();
      readinesses.set(sceneId, readiness);
    }
    return readiness;
  };

  const declare = (
    {
      sceneId,
      effect: name,
      params = {},
      container,
      prepareMargin = DEFAULT_PREPARE_MARGIN,
    }: CanvasSceneConfig,
    root: HTMLElement,
  ) => {
    const effect = effects.get(name!);
    const parent = container ? root.querySelector<HTMLElement>(container) : root;
    if (!effect || !parent) {
      console.error(`Canvas scene "${sceneId}" has no registered effect "${name}" or container`);
      return;
    }

    const readiness = readinessOf(sceneId);
    const values: SceneValues = {};
    let canvas: HTMLCanvasElement | null = null;
    let renderer: CanvasEffectRenderer | null = null;
    let frame = 0;
    let near = false;
    let visible = false;

    const render = () => {
      frame = 0;
      renderer?.render(values);
    };

    const scheduleRender = () => {
      if (renderer && !frame) {
        frame = requestAnimationFrame(render);
      }
    };

    const onValues = (event: Event) => {
      const detail = (event as CustomEvent<SceneEventDetail>).detail;
      if (detail.sceneId === sceneId) {
        Object.assign(values, detail.values);
        scheduleRender();
      }
    };

    const observe = (
      update: (isIntersecting: boolean) => void,
      options?: IntersectionObserverInit,
    ) => {
      const observer = new IntersectionObserver((entries) => {
        update(entries[entries.length - 1].isIntersecting);
        manager.setShouldState(sceneId, visible ? 'running' : near ? 'ready' : 'inactive');
      }, options);
      observer.observe(parent);
      return observer;
    };

    manager.register(sceneId, {
      type: effect.type,
      attributes: effect.attributes,
      createCanvas() {
        const next = document.createElement('canvas');
        next.width = Math.max(1, Math.round(parent.clientWidth * devicePixelRatio));
        next.height = Math.max(1, Math.round(parent.clientHeight * devicePixelRatio));
        next.style.width = '100%';
        next.style.height = '100%';
        if (canvas) {
          canvas.replaceWith(next);
        } else {
          parent.appendChild(next);
        }
        canvas = next;
        return next;
      },
      async setup(context) {
        renderer = await effect.setup(context as never, { params, root });
        readiness.resolve();
        scheduleRender();
        return () => {
          cancelAnimationFrame(frame);
          frame = 0;
          renderer?.destroy?.();
          renderer = null;
        };
      },
    });

    document.addEventListener(SCENE_EVENT, onValues);
    const observers = [
      observe((isIntersecting) => (near = isIntersecting), { rootMargin: prepareMargin }),
      observe((isIntersecting) => (visible = isIntersecting)),
    ];

    return () => {
      observers.forEach((observer) => observer.disconnect());
      document.removeEventListener(SCENE_EVENT, onValues);
      manager.unregister(sceneId);
      canvas?.remove();
      if (readinesses.get(sceneId) === readiness) {
        readinesses.delete(sceneId);
      }
    };
  };

  return (value: unknown, { root }: PluginContext): void | (() => void) | Promise<void> => {
    const config = value as CanvasSceneConfig;
    return config.effect ? declare(config, root) : readinessOf(config.sceneId).promise;
  };
};

export const canvasPlugin = createCanvasPlugin();
