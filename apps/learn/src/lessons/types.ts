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
  /** The edit the Target step suggests: retarget the effect from one scene key to another. */
  suggestedTarget: {
    from: string;
    to: string;
    /** What to look for in the preview after the edit. */
    expected: string;
  };
  /** The source and the targets, in order of preference, for a new interaction. */
  newInteraction: { source: string; targets: string[] };
}
