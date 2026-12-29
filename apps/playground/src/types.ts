import type { Condition, InteractConfig, Effect, TriggerType } from '@wix/interact';
import type { EditScope, Registry, Selection } from './model/entities';
import type { ConfigPath } from './model/paths';
import type { Issue } from './model/validation';

/** Playground always maintains a defined effects map (InteractConfig.effects is optional). */
export type PlaygroundConfig = Omit<InteractConfig, 'effects'> & {
  effects: Record<string, Effect>;
};

export interface ScrollPreviewState {
  stickyTop?: number;
  stickyBottom?: number;
  stageHeight: number;
}

export type BottomPanel = 'none' | 'json' | 'timeline';

/** Instance options the preview passes to `Interact.create()` and `generate()`. */
export interface RuntimeOptions {
  reducedMotionPolicy: string;
  forceReducedMotion: boolean;
}

/** JSON text that could not become the config, kept apart from it. */
export interface JsonDraft {
  text: string;
  issues: Issue[];
}

export interface ComponentDraft {
  config: PlaygroundConfig;
  selection: Selection | null;
  /** The example's last config without errors, kept while another example is open. */
  previewConfig?: PlaygroundConfig;
}

export interface PlaygroundState {
  /** The config being edited. It may have errors. */
  config: PlaygroundConfig;
  /** The last config without errors; the preview and timeline run it. */
  previewConfig: PlaygroundConfig;
  issues: Issue[];
  jsonDraft: JsonDraft | null;
  activeComponentId: string;
  /** Work on other components, kept while switching. */
  drafts: Record<string, ComponentDraft>;
  selection: Selection | null;
  runtime: RuntimeOptions;
  history: { canUndo: boolean; canRedo: boolean };
  bottomPanel: BottomPanel;
  scrollPreview: ScrollPreviewState;
}

export type Action =
  | { type: 'SELECT_COMPONENT'; payload: string }
  | { type: 'SELECT'; payload: Selection | null }
  | { type: 'SET_SCOPE'; payload: EditScope }
  | { type: 'SET_FIELD'; payload: { path: ConfigPath; value: unknown } }
  | { type: 'PATCH'; payload: { path: ConfigPath; patch: Record<string, unknown> } }
  | {
      type: 'INSERT';
      payload: { listPath: ConfigPath; index?: number; value: unknown; select?: boolean };
    }
  | { type: 'REMOVE'; payload: ConfigPath }
  | { type: 'MOVE'; payload: { path: ConfigPath; to: number } }
  | { type: 'DUPLICATE'; payload: ConfigPath }
  | { type: 'DETACH'; payload: ConfigPath }
  | { type: 'MAKE_SHARED'; payload: { path: ConfigPath; id?: string } }
  | { type: 'RENAME'; payload: { registry: Registry; from: string; to: string } }
  | { type: 'CHANGE_TRIGGER'; payload: { index: number; trigger: TriggerType } }
  | { type: 'SET_CONFIG'; payload: InteractConfig }
  | { type: 'SET_JSON_DRAFT'; payload: JsonDraft | null }
  | { type: 'RESET_CONFIG' }
  | { type: 'RESET_TO_STARTER' }
  | {
      type: 'ADD_CONDITION';
      payload: { id: string; condition: Condition; usagePath: ConfigPath; applied: string[] };
    }
  | { type: 'ADD_CARD_HOVER' }
  | { type: 'RESTORE'; payload: ComponentDraft }
  | { type: 'UNDO' }
  | { type: 'REDO' }
  | { type: 'SET_RUNTIME'; payload: Partial<RuntimeOptions> }
  | { type: 'SET_BOTTOM_PANEL'; payload: BottomPanel }
  | { type: 'SET_SCROLL_PREVIEW'; payload: Partial<ScrollPreviewState> };
