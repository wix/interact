import type {
  ContextCurrentState,
  ContextManagerOptions,
  ContextShouldState,
  ContextType,
  Scene,
  SceneCleanup,
} from './types';

type HeldCanvas = {
  canvas: HTMLCanvasElement;
  context: RenderingContext;
  key: string;
};

type SceneRecord = {
  scene: Scene;
  order: number;
  should: ContextShouldState;
  current?: ContextCurrentState;
  held?: HeldCanvas;
  cleanup?: SceneCleanup;
  failures: number;
  generation: number;
};

const LOST_EVENT: Record<ContextType, string> = {
  '2d': 'contextlost',
  webgl: 'webglcontextlost',
  webgl2: 'webglcontextlost',
};

const SHOULD_RANK: Record<ContextShouldState, number> = { inactive: 0, ready: 1, running: 2 };

const CURRENT_RANK: Partial<Record<ContextCurrentState, number>> = {
  created: 1,
  ready: 2,
  running: 3,
};

const isLive = ({ current }: SceneRecord) =>
  current === 'created' || current === 'ready' || current === 'running';

const comparePriority = (a: SceneRecord, b: SceneRecord) =>
  SHOULD_RANK[b.should] - SHOULD_RANK[a.should] ||
  (CURRENT_RANK[b.current!] ?? 0) - (CURRENT_RANK[a.current!] ?? 0) ||
  a.order - b.order;

const contextKey = ({ type, attributes }: Scene) => `${type}:${JSON.stringify(attributes ?? {})}`;

const isContextLost = (context: RenderingContext) =>
  'isContextLost' in context && context.isContextLost();

const loseContext = (context: RenderingContext) => {
  if ('getExtension' in context && !context.isContextLost()) {
    context.getExtension('WEBGL_lose_context')?.loseContext();
  }
};

export class ContextManager {
  readonly maxContexts: number;
  readonly maxFailures: number;
  private limit: number;
  private records = new Map<string, SceneRecord>();
  private pool: HeldCanvas[] = [];
  private owners = new WeakMap<HTMLCanvasElement, SceneRecord>();
  private registrations = 0;
  private reconciling = false;
  private reconcileAgain = false;

  constructor({ maxContexts = 8, maxFailures = 3 }: ContextManagerOptions = {}) {
    this.maxContexts = maxContexts;
    this.maxFailures = maxFailures;
    this.limit = maxContexts;
  }

  get contextLimit(): number {
    return this.limit;
  }

  get heldContexts(): number {
    return [...this.records.values()].filter((record) => record.held).length + this.pool.length;
  }

  register<T extends ContextType>(id: string, scene: Scene<T>): void {
    this.unregister(id);
    this.records.set(id, {
      scene,
      order: this.registrations++,
      should: 'inactive',
      failures: 0,
      generation: 0,
    });
  }

  unregister(id: string): void {
    const record = this.records.get(id);
    if (!record) {
      return;
    }
    this.records.delete(id);
    this.release(record, 'inactive');
    this.reconcile();
  }

  setShouldState(id: string, should: ContextShouldState): void {
    const record = this.records.get(id);
    if (!record || record.should === should) {
      return;
    }
    record.should = should;
    this.reconcile();
  }

  setCurrentState(id: string, current: 'ready' | 'running'): void {
    const record = this.records.get(id);
    if (record && (record.current === 'ready' || record.current === 'running')) {
      record.current = current;
    }
  }

  getShouldState(id: string): ContextShouldState | undefined {
    return this.records.get(id)?.should;
  }

  getCurrentState(id: string): ContextCurrentState | undefined {
    return this.records.get(id)?.current;
  }

  private reconcile(): void {
    if (this.reconciling) {
      this.reconcileAgain = true;
      return;
    }
    this.reconciling = true;
    try {
      do {
        this.reconcileAgain = false;
        const records = [...this.records.values()];
        const desired = new Set(
          records
            .filter((record) => record.should !== 'inactive' && record.failures < this.maxFailures)
            .sort(comparePriority)
            .slice(0, this.limit),
        );
        records
          .filter((record) => isLive(record) && !desired.has(record))
          .forEach((record) => this.release(record, 'inactive'));
        desired.forEach((record) => !isLive(record) && this.acquire(record));
        while (this.pool.length && this.heldContexts > this.limit) {
          this.discard(this.pool.shift()!);
        }
      } while (this.reconcileAgain);
    } finally {
      this.reconciling = false;
    }
  }

  private take(scene: Scene): HeldCanvas {
    const key = contextKey(scene);
    this.pool = this.pool.filter((held) => !isContextLost(held.context));
    const index = this.pool.findIndex((held) => held.key === key);
    if (index >= 0) {
      return this.pool.splice(index, 1)[0];
    }
    if (this.pool.length && this.heldContexts >= this.limit) {
      this.discard(this.pool.shift()!);
    }
    const canvas = document.createElement('canvas');
    canvas.addEventListener(LOST_EVENT[scene.type], () => {
      const owner = this.owners.get(canvas);
      if (owner?.held?.canvas === canvas) {
        this.handleBrowserLost(owner);
      }
    });
    const context = canvas.getContext(scene.type, scene.attributes) as RenderingContext | null;
    if (!context) {
      throw new Error('Canvas context is unavailable');
    }
    return { canvas, context, key };
  }

  private discard({ canvas, context }: HeldCanvas): void {
    canvas.remove();
    loseContext(context);
  }

  private async acquire(record: SceneRecord): Promise<void> {
    const generation = ++record.generation;
    record.current = 'created';
    try {
      const held = this.take(record.scene);
      record.held = held;
      this.owners.set(held.canvas, record);
      record.scene.mountCanvas(held.canvas);
      const cleanup = await record.scene.setup(held.context as never);
      if (generation !== record.generation) {
        cleanup?.();
        return;
      }
      record.cleanup = cleanup || undefined;
      record.current = 'ready';
    } catch {
      if (generation === record.generation) {
        record.failures++;
        this.release(record, 'lost');
        this.reconcile();
      }
    }
  }

  private release(record: SceneRecord, state: 'inactive' | 'lost'): void {
    const { cleanup, held } = record;
    record.generation++;
    record.current = state;
    record.cleanup = undefined;
    record.held = undefined;
    cleanup?.();
    if (!held) {
      return;
    }
    this.owners.delete(held.canvas);
    held.canvas.remove();
    if (!isContextLost(held.context)) {
      this.pool.push(held);
    }
  }

  private handleBrowserLost(record: SceneRecord): void {
    const held = [...this.records.values()].flatMap(({ held }) => (held ? [held] : []));
    this.limit = Math.max(
      1,
      [...held, ...this.pool].filter(({ context }) => !isContextLost(context)).length,
    );
    this.release(record, 'lost');
    this.reconcile();
  }
}

export const contextManager = new ContextManager();
