import type { InteractConfig } from '@wix/interact';
import type { Edit, Focus } from '../model/draft';

export type StepId = 'trigger' | 'target' | 'effect' | 'test';

export const STEPS: readonly StepId[] = ['trigger', 'target', 'effect', 'test'];

export interface LessonStep {
  /** Short name in the step indicator. */
  title: string;
  /** The one question the step asks. */
  question: string;
  /** Why the choice matters, in a sentence or two. Backticks mark config names. */
  explanation: string;
}

/**
 * The teaching layer over one shared scene and its starter config. Scenes, starters and element
 * addresses stay in `@wix/interact-scenes`; everything here is the lesson's own.
 */
export interface LessonDefinition {
  /** The scene id in `@wix/interact-scenes`, which is also the lesson id. */
  id: string;
  title: string;
  /** The pair of lessons it belongs to in the index, e.g. "Card and navigation". */
  group: string;
  /** What to do with the preview, shown above it. */
  instruction: string;
  steps: Record<StepId, LessonStep>;
  /**
   * Shorter names for the scene's elements, by scene key id. The card's photo is "Image" here
   * although the scene calls it "Photo (inside its frame)".
   */
  labels?: Record<string, string>;
  /** Scene key ids the Target step lists, in order. Defaults to every key of the scene. */
  targets?: string[];
  /** Scene key ids the Trigger step lists as sources, in order. Defaults to every key. */
  sources?: string[];
  /**
   * Names for parts that exist only while the preview runs, by selector: SplitText's words are
   * `.split-w`, which no scene key describes.
   */
  partLabels?: Record<string, string>;
  /** The edits the lesson suggests, each on its step. Every one changes a real config value. */
  exercises: Exercise[];
  /** The source and the targets, in order of preference, for a new interaction. */
  newInteraction: { source: string; targets: string[] };
}

/** A suggested edit and the change it should make visible, made and undone on request. */
export interface Exercise {
  id: string;
  step: StepId;
  /** What to try, before it is made. Backticks mark config names. */
  prompt: string;
  /** The button that makes the edit. */
  action: string;
  /** What to look for once it is made. */
  expected: string;
  /** The button that puts it back. */
  undo: string;
  /** Whether the draft has the edit. */
  done(config: InteractConfig): boolean;
  /**
   * The edit, with the fields it writes and the effect to focus on after. `undefined` when the
   * draft no longer has what the edit changes, e.g. after the learner rewrote it as JSON.
   */
  apply(config: InteractConfig): ExerciseEdit | undefined;
  revert(config: InteractConfig): ExerciseEdit | undefined;
}

export type ExerciseEdit = Edit & { focus?: Focus };
