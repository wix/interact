import type { InteractConfig } from '@wix/interact';
import { effectEntry, type Focus } from '../model/draft';
import { addCondition, removeCondition } from './edits';
import type { Exercise, LessonDefinition } from './types';

const ZOOM: Focus = { interaction: 0, effect: 0 };

function conditionExercise(
  text: Omit<Exercise, 'done' | 'apply' | 'revert'>,
  name: string,
  condition: { type: string; predicate: string },
): Exercise {
  const has = (config: InteractConfig) => {
    const names = effectEntry(config, ZOOM)?.conditions;
    return Array.isArray(names) && names.includes(name);
  };
  return {
    ...text,
    done: has,
    apply: (config) => {
      const edit = addCondition(config, ZOOM, name, condition);
      return edit && { ...edit, focus: ZOOM };
    },
    revert: (config) => {
      const edit = removeCondition(config, ZOOM, name);
      return edit && { ...edit, focus: ZOOM };
    },
  };
}

/** Conditions: the motion runs only where its condition holds. */
export const cardGridLesson: LessonDefinition = {
  id: 'card-grid',
  title: 'Limit motion with conditions',
  group: 'List and grid',
  instruction: 'Hover a piece: only its own photo zooms.',
  labels: {
    'card-grid': 'the grid',
    'card-grid-item': 'each piece',
    'card-grid-image': "each piece's photo",
    'card-grid-title': "each piece's title",
  },
  sources: ['card-grid-item', 'card-grid'],
  targets: ['card-grid-image', 'card-grid-title'],
  steps: {
    trigger: {
      title: 'Trigger',
      question: 'What starts the zoom?',
      explanation:
        'Every piece is a source of its own: the interaction names the grid in `listContainer` and each piece in `listItemSelector`.',
    },
    target: {
      title: 'Target',
      question: 'Which photos may zoom?',
      explanation:
        "A list target paired with a list source moves only the hovered piece's photo. A `selector` condition narrows it further: the effect runs only on targets that match it.",
    },
    effect: {
      title: 'Effect',
      question: 'Where may it run?',
      explanation:
        'A `media` condition runs the effect only while a media query matches the browser window. Conditions are defined once in the root `conditions` and named by the effects that use them.',
    },
    test: {
      title: 'Test & export',
      question: 'Does each condition hold?',
      explanation:
        'Hover several pieces, and make the browser window narrower than the media query. There is no third kind to try: Interact does not evaluate `container` conditions yet, so one would never limit the motion, and this lesson leaves it out.',
    },
  },
  exercises: [
    conditionExercise(
      {
        id: 'selector-condition',
        step: 'target',
        prompt:
          'Add a `selector` condition, so only every other piece zooms: its predicate `.card-grid-item:nth-child(odd) *` must match the photo.',
        action: 'Zoom every other piece',
        expected:
          'Hover each piece: the first, third and fifth zoom, the others stay still. The condition is defined in `conditions` and named in the effect’s `conditions`.',
        undo: 'Zoom every piece',
      },
      'every-other',
      { type: 'selector', predicate: '.card-grid-item:nth-child(odd) *' },
    ),
    conditionExercise(
      {
        id: 'media-condition',
        step: 'effect',
        prompt:
          'Add a `media` condition, so the zoom runs only on wide windows: `(min-width: 1000px)`.',
        action: 'Zoom on wide windows only',
        expected:
          'Make the browser window narrower than 1000px and hover again: no zoom. Resizing the example does not count, since a media query reads the window, not the element. Matching the element is what a `container` condition is for, which Interact does not evaluate yet.',
        undo: 'Zoom at every width',
      },
      'wide',
      { type: 'media', predicate: '(min-width: 1000px)' },
    ),
  ],
  newInteraction: { source: 'card-grid-item', targets: ['card-grid-title'] },
};
