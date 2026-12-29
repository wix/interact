import type { Condition, InteractConfig, TriggerType } from '@wix/interact';
import type { Action, BottomPanel, JsonDraft, RuntimeOptions, ScrollPreviewState } from '../types';
import type { EditScope, Registry, Selection } from '../model/entities';
import type { ConfigPath } from '../model/paths';

export const selectComponent = (id: string): Action => ({ type: 'SELECT_COMPONENT', payload: id });

export const select = (selection: Selection | null): Action => ({
  type: 'SELECT',
  payload: selection,
});

export const selectPath = (path: ConfigPath, via?: ConfigPath): Action => select({ path, via });

export const setScope = (scope: EditScope): Action => ({ type: 'SET_SCOPE', payload: scope });

/** Sets one value; `undefined` deletes an object key. */
export const setField = (path: ConfigPath, value: unknown): Action => ({
  type: 'SET_FIELD',
  payload: { path, value },
});

/** Shallow-merges into the object at `path`; `undefined` values delete keys. */
export const patch = (path: ConfigPath, values: Record<string, unknown>): Action => ({
  type: 'PATCH',
  payload: { path, patch: values },
});

export const insert = (
  listPath: ConfigPath,
  value: unknown,
  options: { index?: number; select?: boolean } = {},
): Action => ({ type: 'INSERT', payload: { listPath, value, ...options } });

export const remove = (path: ConfigPath): Action => ({ type: 'REMOVE', payload: path });

export const move = (path: ConfigPath, to: number): Action => ({
  type: 'MOVE',
  payload: { path, to },
});

export const duplicate = (path: ConfigPath): Action => ({ type: 'DUPLICATE', payload: path });

export const detach = (path: ConfigPath): Action => ({ type: 'DETACH', payload: path });

export const makeShared = (path: ConfigPath, id?: string): Action => ({
  type: 'MAKE_SHARED',
  payload: { path, id },
});

export const rename = (registry: Registry, from: string, to: string): Action => ({
  type: 'RENAME',
  payload: { registry, from, to },
});

export const changeTrigger = (index: number, trigger: TriggerType): Action => ({
  type: 'CHANGE_TRIGGER',
  payload: { index, trigger },
});

export const setConfig = (config: InteractConfig): Action => ({
  type: 'SET_CONFIG',
  payload: config,
});

export const setJsonDraft = (draft: JsonDraft | null): Action => ({
  type: 'SET_JSON_DRAFT',
  payload: draft,
});

/** Clears every interaction from the active example. */
export const resetConfig = (): Action => ({ type: 'RESET_CONFIG' });

/** Restores the active example's starter config, as one undoable step. */
export const resetToStarter = (): Action => ({ type: 'RESET_TO_STARTER' });

export const undo = (): Action => ({ type: 'UNDO' });

export const redo = (): Action => ({ type: 'REDO' });

export const setRuntime = (options: Partial<RuntimeOptions>): Action => ({
  type: 'SET_RUNTIME',
  payload: options,
});

export const setBottomPanel = (panel: BottomPanel): Action => ({
  type: 'SET_BOTTOM_PANEL',
  payload: panel,
});

export const setScrollPreview = (preview: Partial<ScrollPreviewState>): Action => ({
  type: 'SET_SCROLL_PREVIEW',
  payload: preview,
});

/** Defines a condition and applies it at `usagePath` (a node's `conditions` list), as one step. */
export const addCondition = (
  id: string,
  condition: Condition,
  usagePath: ConfigPath,
  applied: string[],
): Action => ({ type: 'ADD_CONDITION', payload: { id, condition, usagePath, applied } });
