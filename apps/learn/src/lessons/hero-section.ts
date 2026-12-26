import type { InteractConfig } from '@wix/interact';
import {
  sequenceAt,
  setSequenceOffset,
  setSplitType,
  splitTextAt,
  type Focus,
} from '../model/draft';
import type { Exercise, LessonDefinition } from './types';

const WORDS: Focus = { interaction: 0, effect: 0, sequence: 0 };

/** Splits the headline into other parts, and sets how far apart they rise. */
function split(config: InteractConfig, from: string, to: string, offset: number) {
  if (splitTextAt(config, WORDS)?.type !== from) return undefined;
  const typed = setSplitType(config, WORDS, to);
  if (!typed.paths.length) return undefined;
  const timed = sequenceAt(typed.config, WORDS)
    ? setSequenceOffset(typed.config, WORDS, offset)
    : { config: typed.config, paths: [] };
  return { config: timed.config, paths: [...typed.paths, ...timed.paths], focus: WORDS };
}

const charsExercise: Exercise = {
  id: 'words-to-chars',
  step: 'target',
  prompt:
    'Reveal the headline character by character: `$splitText.type` becomes `chars`, and the effect’s selector follows it from `.split-w` to `.split-c`. There are many more characters than words, so the stagger drops to 30 ms.',
  action: 'Split into characters',
  expected:
    'Press Replay: the letters rise one by one. Three values changed together; with the type alone the effect would still look for `.split-w`, which no longer exists.',
  undo: 'Back to words',
  done: (config) => splitTextAt(config, WORDS)?.type === 'chars',
  apply: (config) => split(config, 'words', 'chars', 30),
  revert: (config) => split(config, 'chars', 'words', 90),
};

/** SplitText: an interaction splits its text, and its effects animate the parts. */
export const heroSectionLesson: LessonDefinition = {
  id: 'hero-section',
  title: 'Reveal a headline word by word',
  group: 'Hero and figure',
  instruction: 'Scroll the hero into view: its headline rises in word by word.',
  labels: {
    hero: 'the hero',
    'hero-title': 'Title',
    'hero-text': 'Text',
    'hero-cta': 'Button',
    'hero-image': 'Background',
    'hero-object': 'Shell',
  },
  partLabels: {
    '.split-w': 'each word',
    '.split-c': 'each character',
    '.split-l': 'each line',
    '.split-s': 'each sentence',
  },
  sources: ['hero', 'hero-title'],
  targets: ['hero-title', 'hero-text', 'hero-cta', 'hero-object'],
  steps: {
    trigger: {
      title: 'Trigger',
      question: 'When does the headline appear?',
      explanation:
        '`viewEnter` on the hero fires once 40% of it shows. The interaction also carries `$splitText`, which the SplitText plugin handles: it splits the `.hero-title` text before the effects run.',
    },
    target: {
      title: 'Target',
      question: 'Which parts rise?',
      explanation:
        'SplitText wraps each word in a span with the class `split-w` (`split-c` for characters). The effect targets those spans with `selector`; they only exist once the preview runs, so the example’s markup has none to count.',
    },
    effect: {
      title: 'Effect',
      question: 'How does each part rise?',
      explanation:
        'A sequence gives every part the same effect, each `offset` ms after the one before. `hideUntilReady` keeps the headline hidden until it is split, so it never flashes in whole.',
    },
    test: {
      title: 'Test & export',
      question: 'Does it read well?',
      explanation:
        'Press Replay to scroll the hero into view again. Screen readers still read the headline whole. The config needs `Interact.use("splitText", splitTextPlugin)` on the page, from `@wix/splittext/plugin`.',
    },
  },
  exercises: [charsExercise],
  newInteraction: { source: 'hero-cta', targets: ['hero-cta'] },
};
