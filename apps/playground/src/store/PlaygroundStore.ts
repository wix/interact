import type { PlaygroundState, Action, ComponentDraft } from '../types';
import { createInitialState, reduce } from './reducer';
import { pathKey } from '../model/paths';

const MAX_UNDO = 100;
const COALESCE_MS = 800;

const UNDOABLE_ACTIONS = new Set<Action['type']>([
  'SET_FIELD',
  'PATCH',
  'INSERT',
  'REMOVE',
  'MOVE',
  'DUPLICATE',
  'DETACH',
  'MAKE_SHARED',
  'RENAME',
  'CHANGE_TRIGGER',
  'SET_CONFIG',
  'RESET_CONFIG',
  'RESET_TO_STARTER',
  'ADD_CONDITION',
  'ADD_CARD_HOVER',
]);

interface History {
  undo: ComponentDraft[];
  redo: ComponentDraft[];
  lastKey?: string;
  lastTime?: number;
}

/** Repeated edits of one field in quick succession (typing, spinning a number) undo together. */
function coalesceKey(action: Action): string | undefined {
  if (action.type === 'SET_FIELD') return `field:${pathKey(action.payload.path)}`;
  if (action.type === 'PATCH')
    return `patch:${pathKey(action.payload.path)}:${Object.keys(action.payload.patch).sort().join(',')}`;
  return undefined;
}

export class PlaygroundStore extends EventTarget {
  private state: PlaygroundState;
  private histories = new Map<string, History>();

  constructor() {
    super();
    this.state = createInitialState();
  }

  getState(): Readonly<PlaygroundState> {
    return this.state;
  }

  private get history(): History {
    const id = this.state.activeComponentId;
    let history = this.histories.get(id);
    if (!history) {
      history = { undo: [], redo: [] };
      this.histories.set(id, history);
    }
    return history;
  }

  private snapshot(): ComponentDraft {
    return { config: this.state.config, selection: this.state.selection };
  }

  dispatch(action: Action): void {
    if (action.type === 'UNDO' || action.type === 'REDO') {
      const history = this.history;
      const [from, to] =
        action.type === 'UNDO' ? [history.undo, history.redo] : [history.redo, history.undo];
      const target = from.pop();
      if (!target) return;
      to.push(this.snapshot());
      history.lastKey = undefined;
      this.commit(reduce(this.state, { type: 'RESTORE', payload: target }), action);
      return;
    }

    const prev = this.state;
    const next = reduce(prev, action);
    if (next === prev) return;

    if (!UNDOABLE_ACTIONS.has(action.type)) this.history.lastKey = undefined;
    if (next.activeComponentId !== prev.activeComponentId) {
      const incoming = this.histories.get(next.activeComponentId);
      if (incoming) incoming.lastKey = undefined;
    }

    if (UNDOABLE_ACTIONS.has(action.type) && next.config !== prev.config) {
      const history = this.history;
      const key = coalesceKey(action);
      const now = Date.now();
      const coalesce =
        key !== undefined && key === history.lastKey && now - (history.lastTime ?? 0) < COALESCE_MS;
      if (!coalesce) {
        history.undo.push({ config: prev.config, selection: prev.selection });
        if (history.undo.length > MAX_UNDO) history.undo.shift();
      }
      history.redo = [];
      history.lastKey = key;
      history.lastTime = now;
    }
    this.commit(next, action);
  }

  private commit(next: PlaygroundState, action: Action): void {
    const history = this.histories.get(next.activeComponentId);
    const canUndo = !!history?.undo.length;
    const canRedo = !!history?.redo.length;
    this.state =
      next.history.canUndo === canUndo && next.history.canRedo === canRedo
        ? next
        : { ...next, history: { canUndo, canRedo } };
    this.dispatchEvent(new CustomEvent('state-change', { detail: { action } }));
  }

  get canUndo(): boolean {
    return this.state.history.canUndo;
  }
}

export const store = new PlaygroundStore();
