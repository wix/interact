import type { InteractConfig, Condition, SequenceConfig, Effect } from '@wix/interact';

/** Playground always maintains a defined effects map (InteractConfig.effects is optional). */
export type PlaygroundConfig = Omit<InteractConfig, 'effects'> & {
  effects: Record<string, Effect>;
};

export interface ScrollPreviewState {
  enabled: boolean;
  stickyTop?: number;
  stickyBottom?: number;
  stageHeight: number;
}

export type EffectContext =
  | { source: 'interaction' }
  | { source: 'sequence'; sequenceId: string; effectIndex: number };

export type BottomPanel = 'none' | 'json' | 'timeline';

export interface PlaygroundState {
  config: PlaygroundConfig;
  activeComponentId: string;
  selectedInteractionIndex: number | null;
  selectedEffectId: string | null;
  selectedEffectContext: EffectContext | null;
  bottomPanel: BottomPanel;
  scrollPreview: ScrollPreviewState;
}

export type Action =
  | { type: 'SELECT_COMPONENT'; payload: string }
  | { type: 'SET_CONFIG'; payload: InteractConfig }
  | { type: 'ADD_INTERACTION' }
  | { type: 'ADD_CARD_HOVER' }
  | { type: 'REMOVE_INTERACTION'; payload: number }
  | {
      type: 'UPDATE_INTERACTION';
      payload: { index: number; data: Partial<InteractConfig['interactions'][number]> };
    }
  | { type: 'SELECT_INTERACTION'; payload: number | null }
  | { type: 'ADD_EFFECT'; payload: { id: string; effect: Effect } }
  | { type: 'UPDATE_EFFECT'; payload: { id: string; effect: Effect } }
  | { type: 'REMOVE_EFFECT'; payload: string }
  | { type: 'SELECT_EFFECT'; payload: { id: string | null; context?: EffectContext } }
  | { type: 'SET_BOTTOM_PANEL'; payload: BottomPanel }
  | { type: 'SET_SCROLL_PREVIEW'; payload: Partial<ScrollPreviewState> }
  | { type: 'RESET_CONFIG' }
  | { type: 'ADD_CONDITION'; payload: { id: string; condition: Condition } }
  | { type: 'UPDATE_CONDITION'; payload: { id: string; condition: Condition } }
  | { type: 'REMOVE_CONDITION'; payload: string }
  | { type: 'ADD_SEQUENCE'; payload: { id: string; sequence: SequenceConfig } }
  | { type: 'UPDATE_SEQUENCE'; payload: { id: string; sequence: SequenceConfig } }
  | { type: 'REMOVE_SEQUENCE'; payload: string }
  | { type: 'UNDO' };
