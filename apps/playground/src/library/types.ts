import type { InteractConfig } from '@wix/interact';

export interface ComponentKey {
  key: string;
  label: string;
  isList?: boolean;
  parentKey?: string;
  listContainer?: string;
  listItemSelector?: string;
  selector?: string;
}

export interface ComponentDefinition {
  id: string;
  name: string;
  description: string;
  keys: ComponentKey[];
  html: string;
  css: string;
  /**
   * The working config the example opens with. Drafts start from a copy, so editing never
   * changes it. Without one the example opens blank.
   */
  starter?: InteractConfig;
  /** Gallery hint for the gesture that plays the starter, e.g. "Scroll the headline into view". */
  gesture?: string;
  /** Gallery label of the button that runs the starter, e.g. "Try word reveal". */
  tryLabel?: string;
  /** Width in px the gallery still is laid out at before it is scaled to the tile. Default 720. */
  previewWidth?: number;
  /** Wires behaviour the markup needs (e.g. carousel buttons) and returns its cleanup. */
  setup?: (root: HTMLElement) => () => void;
}
