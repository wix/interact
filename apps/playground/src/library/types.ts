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

/** How the gallery draws an example's still. */
export interface Thumbnail {
  /** Width in px the still is laid out at before it is scaled to the tile. Default 720. */
  width?: number;
  /** Which part of a scene taller than the tile shows. Default 'center'. */
  align?: 'start' | 'center';
}

export interface ComponentDefinition {
  id: string;
  name: string;
  description: string;
  keys: ComponentKey[];
  html: string;
  css: string;
  /**
   * The working config the example opens with: plain JSON, no functions or `Infinity`, so it
   * copies, validates and exports as is. Drafts start from a copy, so editing never changes it.
   * Without one the example opens blank.
   */
  starter?: InteractConfig;
  /** Gallery hint for the gesture that plays the starter, e.g. "Scroll the headline into view". */
  gesture?: string;
  /** Gallery label of the button that runs the starter, e.g. "Try word reveal". */
  tryLabel?: string;
  thumbnail?: Thumbnail;
  /**
   * A list container that scrolls inside the scene, such as a carousel track. View triggers on
   * its items fire as the scene scrolls itself, so they get no extra stage scroll space.
   */
  innerScroller?: string;
  /** Wires behaviour the markup needs (e.g. carousel buttons) and returns its cleanup. */
  setup?: (root: HTMLElement) => () => void;
  /**
   * Puts the scene in the state that shows the example best, e.g. a disclosure open, wherever
   * Interact doesn't run: the gallery still, and the stage while Timeline or Pick pauses the
   * preview. Runs after `setup`; the stage remounts the scene when the preview resumes.
   */
  still?: (root: HTMLElement) => void;
}
