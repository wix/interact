import type { InteractConfig } from '@wix/interact';
import { isObj, type Obj } from '../model/paths';
import { addressOf, interactionsOf, setInteractions, without } from './edits';
import type { Exercise, LessonDefinition } from './types';

const ROOT = 'card-list';
const DEFAULT_OFFSET = 120;

/** The one inline sequence of the first interaction, when it is the list's own. */
function sequenceOf(interaction: Obj | undefined): Obj | undefined {
  const sequences = interaction?.sequences;
  if (!Array.isArray(sequences) || sequences.length !== 1 || !isObj(sequences[0])) return undefined;
  const effects = sequences[0].effects;
  return Array.isArray(effects) &&
    effects.length === 1 &&
    isObj(effects[0]) &&
    effects[0].listContainer
    ? sequences[0]
    : undefined;
}

/**
 * From one source that staggers every row to every row as its own source. Each row then plays
 * when it scrolls into view itself, since a list source pairs each item with its own target.
 */
function perItem(config: InteractConfig) {
  const interactions = interactionsOf(config);
  const interaction = interactions[0];
  const sequence = sequenceOf(interaction);
  if (!interaction || interaction.listContainer || !sequence) return undefined;
  const effect = (sequence.effects as Obj[])[0];
  const next = [...interactions];
  next[0] = {
    ...addressOf({
      key: effect.key ?? interaction.key,
      listContainer: effect.listContainer,
      listItemSelector: effect.listItemSelector,
    }),
    ...without(interaction, 'sequences'),
    effects: [effect],
  };
  return {
    config: setInteractions(config, next),
    paths: [
      ['interactions', 0, 'listContainer'],
      ['interactions', 0, 'listItemSelector'],
      ['interactions', 0, 'effects'],
    ],
    focus: { interaction: 0, effect: 0 },
  };
}

/** Back to the list root as the one source, staggering the rows in a sequence. */
function staggered(config: InteractConfig) {
  const interactions = interactionsOf(config);
  const interaction = interactions[0];
  const effects = interaction?.effects;
  if (
    !interaction?.listContainer ||
    interaction.sequences ||
    !Array.isArray(effects) ||
    effects.length !== 1 ||
    !isObj(effects[0])
  )
    return undefined;
  const next = [...interactions];
  next[0] = {
    key: interaction.key ?? ROOT,
    ...without(interaction, 'effects'),
    sequences: [{ offset: DEFAULT_OFFSET, effects }],
  };
  return {
    config: setInteractions(config, next),
    paths: [
      ['interactions', 0, 'key'],
      ['interactions', 0, 'sequences'],
    ],
    focus: { interaction: 0, effect: 0, sequence: 0 },
  };
}

const perItemExercise: Exercise = {
  id: 'per-item',
  step: 'target',
  prompt:
    'Compare per-item targeting: make every row its own source, with `listContainer` and `listItemSelector` on the interaction, and drop the sequence.',
  action: 'Make each row its own source',
  expected:
    'Scroll the list slowly: each row now rises when it enters view itself, not on a timer. A list source animates only its own item, so the rows no longer wait for one another.',
  undo: 'Stagger them again',
  done: (config) => !!interactionsOf(config)[0]?.listContainer,
  apply: perItem,
  revert: staggered,
};

/** Staggering a list with a sequence, against per-item targeting. */
export const cardListLesson: LessonDefinition = {
  id: 'card-list',
  title: 'Stagger rows into view',
  group: 'List and grid',
  instruction: 'Scroll the list into view: its rows rise in one after another.',
  labels: {
    'card-list': 'the list',
    'card-list-item': 'each row',
    'card-list-image': "each row's thumbnail",
    'card-list-title': "each row's title",
  },
  sources: ['card-list', 'card-list-item'],
  targets: ['card-list-item', 'card-list-image', 'card-list-title'],
  steps: {
    trigger: {
      title: 'Trigger',
      question: 'What starts the rows?',
      explanation:
        'The whole list is one source: `viewEnter` fires once 30% of it shows (`params.threshold: 0.3`), and every row is animated from that one moment.',
    },
    target: {
      title: 'Target',
      question: 'Which rows move, and when?',
      explanation:
        "The effect's `listContainer` and `listItemSelector` target every row. Inside `sequences`, each row gets the same effect, started `offset` ms after the row before.",
    },
    effect: {
      title: 'Effect',
      question: 'How far apart?',
      explanation:
        'The sequence `offset` is the stagger. `fill: "backwards"` holds each row at its first keyframe until its turn, so no row shows before it rises.',
    },
    test: {
      title: 'Test & export',
      question: 'Does the order read well?',
      explanation:
        'Press Replay to scroll the list into view again. With reduced motion the rows appear at once, in their final place.',
    },
  },
  exercises: [perItemExercise],
  newInteraction: { source: 'card-list-item', targets: ['card-list-image', 'card-list-title'] },
};
