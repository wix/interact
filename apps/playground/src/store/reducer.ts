import type { Action, ComponentDraft, PlaygroundConfig, PlaygroundState } from '../types';
import { cardGridTargets, getComponent } from '@wix/interact-scenes';
import { isRegistryPath, nodeKind, ownerInteraction, type Selection } from '../model/entities';
import {
  getAt,
  insertAt,
  moveAt,
  patchAt,
  pathAfterInsert,
  pathAfterMove,
  pathAfterRemove,
  pathAfterRename,
  setAt,
  type ConfigPath,
} from '../model/paths';
import {
  changeTrigger,
  detachNode,
  duplicateNode,
  normalizeConfig,
  removeNode,
  toPlainConfig,
  renameEntry,
  shareNode,
} from '../model/operations';
import { hasErrors, validateConfig } from '../model/validation';

const EMPTY_CONFIG: PlaygroundConfig = { effects: {}, interactions: [] };
const { cards, imageZoom, images } = cardGridTargets;

function addCardHover(draft: ComponentDraft): ComponentDraft {
  const { effects, interactions } = draft.config;
  for (const [index, interaction] of interactions.entries()) {
    if (
      interaction.trigger !== 'hover' ||
      interaction.key !== cards.key ||
      interaction.listContainer !== cards.listContainer ||
      interaction.selector
    )
      continue;
    const refIndex =
      interaction.effects?.findIndex(
        (item) =>
          item.effectId &&
          effects[item.effectId] &&
          item.selector === images.selector &&
          item.listContainer === images.listContainer,
      ) ?? -1;
    if (refIndex !== -1)
      return { ...draft, selection: { path: ['interactions', index, 'effects', refIndex] } };
  }
  let id = 'zoom';
  for (let i = 2; id in effects; i++) id = `zoom${i}`;
  return {
    config: {
      ...draft.config,
      interactions: [
        ...interactions,
        {
          ...cards,
          trigger: 'hover',
          effects: [{ ...images, effectId: id }],
        },
      ],
      effects: { ...effects, [id]: structuredClone(imageZoom) },
    },
    selection: { path: ['interactions', interactions.length, 'effects', 0] },
  };
}

/** A fresh draft of an example: a copy of its starter, with the first interaction selected. */
export function createComponentDraft(componentId: string): ComponentDraft {
  const starter = getComponent(componentId)?.starter;
  if (!starter) return { config: EMPTY_CONFIG, selection: null };
  const config = normalizeConfig(structuredClone(starter));
  return { config, selection: config.interactions.length ? { path: ['interactions', 0] } : null };
}

const starterJson = new Map<string, string>();

/** Exported JSON with object keys sorted, so re-adding a field in another order still matches. */
function canonicalJson(config: PlaygroundConfig): string {
  return JSON.stringify(toPlainConfig(config), (_key, value) =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
      : value,
  );
}

/** Whether a config differs from the example's starter, compared as exported JSON. */
export function differsFromStarter(componentId: string, config: PlaygroundConfig): boolean {
  let starter = starterJson.get(componentId);
  if (starter === undefined) {
    starter = canonicalJson(createComponentDraft(componentId).config);
    starterJson.set(componentId, starter);
  }
  return canonicalJson(config) !== starter;
}

/** Examples whose draft this session no longer matches their starter. */
export function editedExamples(state: PlaygroundState): string[] {
  const configs: Record<string, PlaygroundConfig> = {};
  for (const [id, draft] of Object.entries(state.drafts)) configs[id] = draft.config;
  configs[state.activeComponentId] = state.config;
  return Object.keys(configs).filter((id) => differsFromStarter(id, configs[id]));
}

/** Whether an example opens with a working config rather than a blank one. */
export function hasStarter(componentId: string): boolean {
  return createComponentDraft(componentId).config.interactions.length > 0;
}

export function createInitialState(componentId = 'card-grid'): PlaygroundState {
  const { config, selection } = createComponentDraft(componentId);
  const issues = validateConfig(config);
  return {
    config,
    previewConfig: config,
    issues,
    jsonDraft: null,
    activeComponentId: componentId,
    drafts: {},
    selection,
    runtime: { reducedMotionPolicy: 'collapse', forceReducedMotion: false },
    history: { canUndo: false, canRedo: false },
    bottomPanel: 'none',
    scrollPreview: { stageHeight: 3 },
  };
}

/** Keeps a selection pointing at something that exists, falling back to its interaction. */
function repairSelection(config: PlaygroundConfig, selection: Selection | null): Selection | null {
  if (!selection) return null;
  if (getAt(config, selection.path) !== undefined && nodeKind(selection.path)) {
    if (selection.via && getAt(config, selection.via) === undefined)
      return { ...selection, via: undefined };
    return selection;
  }
  const owner = ownerInteraction(selection);
  return owner != null && config.interactions[owner] ? { path: ['interactions', owner] } : null;
}

function mapSelection(
  selection: Selection | null,
  map: (path: ConfigPath) => ConfigPath | null,
): Selection | null {
  if (!selection) return null;
  const path = map(selection.path);
  if (!path) return null;
  const via = selection.via ? map(selection.via) : undefined;
  return { ...selection, path, via: via ?? undefined };
}

function withConfig(
  state: PlaygroundState,
  config: PlaygroundConfig,
  selection: Selection | null = state.selection,
): PlaygroundState {
  const issues = validateConfig(config);
  return {
    ...state,
    config,
    issues,
    previewConfig: hasErrors(issues) ? state.previewConfig : config,
    selection: repairSelection(config, selection),
  };
}

export function reduce(state: PlaygroundState, action: Action): PlaygroundState {
  const { config, selection } = state;
  switch (action.type) {
    case 'SELECT_COMPONENT': {
      if (action.payload === state.activeComponentId) return state;
      const drafts = {
        ...state.drafts,
        [state.activeComponentId]: { config, selection, previewConfig: state.previewConfig },
      };
      const next = drafts[action.payload] ?? createComponentDraft(action.payload);
      const issues = validateConfig(next.config);
      return {
        ...state,
        drafts,
        activeComponentId: action.payload,
        config: next.config,
        previewConfig: hasErrors(issues) ? (next.previewConfig ?? EMPTY_CONFIG) : next.config,
        issues,
        selection: repairSelection(next.config, next.selection),
        jsonDraft: null,
      };
    }

    case 'SELECT':
      return { ...state, selection: repairSelection(config, action.payload) };

    case 'SET_SCOPE':
      return selection ? { ...state, selection: { ...selection, scope: action.payload } } : state;

    case 'SET_FIELD':
      return withConfig(state, setAt(config, action.payload.path, action.payload.value));

    case 'PATCH':
      return withConfig(state, patchAt(config, action.payload.path, action.payload.patch));

    case 'INSERT': {
      const { listPath, value, select } = action.payload;
      const list = getAt(config, listPath);
      const index = action.payload.index ?? (Array.isArray(list) ? list.length : 0);
      const next = insertAt(config, listPath, index, value);
      const moved = mapSelection(selection, (p) => pathAfterInsert(p, listPath, index));
      return withConfig(state, next, select ? { path: [...listPath, index] } : moved);
    }

    case 'REMOVE': {
      const path = action.payload;
      const next = removeNode(config, path);
      const after = isRegistryPath(path)
        ? mapSelection(selection, (p) => (p[0] === path[0] && p[1] === path[1] ? null : p))
        : mapSelection(selection, (p) => pathAfterRemove(p, path));
      return withConfig(state, next, after ?? fallbackAfterRemove(path));
    }

    case 'MOVE': {
      const { path, to } = action.payload;
      const next = moveAt(config, path, to);
      if (next === config) return state;
      return withConfig(
        state,
        next,
        mapSelection(selection, (p) => pathAfterMove(p, path, to)),
      );
    }

    case 'DUPLICATE': {
      const result = duplicateNode(config, action.payload);
      return withConfig(state, result.config, { path: result.path });
    }

    case 'DETACH':
      return withConfig(state, detachNode(config, action.payload), {
        path: action.payload,
        via: selection?.via,
      });

    case 'MAKE_SHARED': {
      const result = shareNode(config, action.payload.path, action.payload.id);
      return withConfig(state, result.config, {
        path: action.payload.path,
        via: selection?.via,
        scope: 'shared',
      });
    }

    case 'RENAME': {
      const { registry, from, to } = action.payload;
      const next = renameEntry(config, registry, from, to);
      if (next === config) return state;
      return withConfig(
        state,
        next,
        mapSelection(selection, (p) => pathAfterRename(p, registry, from, to)),
      );
    }

    case 'CHANGE_TRIGGER':
      return withConfig(state, changeTrigger(config, action.payload.index, action.payload.trigger));

    case 'SET_CONFIG':
      return { ...withConfig(state, normalizeConfig(action.payload)), jsonDraft: null };

    case 'SET_JSON_DRAFT':
      return { ...state, jsonDraft: action.payload };

    case 'RESET_CONFIG':
      return { ...withConfig(state, EMPTY_CONFIG, null), jsonDraft: null };

    case 'RESET_TO_STARTER': {
      if (!differsFromStarter(state.activeComponentId, config)) return state;
      const starter = createComponentDraft(state.activeComponentId);
      return { ...withConfig(state, starter.config, starter.selection), jsonDraft: null };
    }

    case 'ADD_CONDITION': {
      const { id, condition, usagePath, applied } = action.payload;
      if (config.conditions?.[id]) return state;
      const next = setAt(config, ['conditions', id], condition);
      return withConfig(state, setAt(next, usagePath, [...applied, id]));
    }

    case 'ADD_CARD_HOVER': {
      const next = addCardHover({ config, selection });
      return next.config === config
        ? { ...state, selection: next.selection }
        : withConfig(state, next.config, next.selection);
    }

    case 'RESTORE':
      return withConfig(state, action.payload.config, action.payload.selection);

    case 'SET_RUNTIME':
      return { ...state, runtime: { ...state.runtime, ...action.payload } };

    case 'SET_BOTTOM_PANEL':
      return { ...state, bottomPanel: action.payload };

    case 'SET_SCROLL_PREVIEW':
      return { ...state, scrollPreview: { ...state.scrollPreview, ...action.payload } };

    default:
      return state;
  }
}

function fallbackAfterRemove(path: ConfigPath): Selection | null {
  const owner = ownerInteraction({ path });
  return owner != null && path.length > 2 ? { path: ['interactions', owner] } : null;
}
