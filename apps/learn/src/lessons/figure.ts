import type { InteractConfig } from '@wix/interact';
import { readRange, resolvedEffect, setRange, type Focus } from '../model/draft';
import { effectIndexBySelector, effectsOf, interactionsOf, setInteractions } from './edits';
import type { Exercise, LessonDefinition } from './types';

const PHOTO: Focus = { interaction: 0, effect: 0 };
const PHOTO_SELECTOR = '.media-wrapper';

function setBoth(config: InteractConfig, name: string, from: string) {
  const effect = resolvedEffect(config, PHOTO);
  if (readRange(effect, 'rangeStart')?.name !== from) return undefined;
  const start = setRange(config, PHOTO, 'rangeStart', { name, percent: 0 });
  const end = setRange(start.config, PHOTO, 'rangeEnd', { name, percent: 100 });
  return { config: end.config, paths: [...start.paths, ...end.paths], focus: PHOTO };
}

const rangeExercise: Exercise = {
  id: 'contain-range',
  step: 'effect',
  prompt:
    'Drift the photo only while the whole figure is on screen: set both ends of its range to `contain`, 0% to 100%.',
  action: 'Use the contain range',
  expected:
    'Scroll slowly: the photo holds still as the figure enters, drifts while all of it shows, and stops before it leaves. `cover` spans every moment any part of it is visible; `contain` only those when all of it is.',
  undo: 'Back to cover',
  done: (config) => readRange(resolvedEffect(config, PHOTO), 'rangeStart')?.name === 'contain',
  apply: (config) => setBoth(config, 'contain', 'cover'),
  revert: (config) => setBoth(config, 'cover', 'contain'),
};

function pointerIndex(config: InteractConfig): number {
  return interactionsOf(config).findIndex((i) => i.trigger === 'pointerMove');
}

/** Moves the photo's drift to a pointer interaction; the caption keeps its scroll range. */
function toPointer(config: InteractConfig) {
  if (pointerIndex(config) >= 0) return undefined;
  const interactions = interactionsOf(config);
  const scroll = interactions[0];
  const at = effectIndexBySelector(scroll, PHOTO_SELECTOR);
  if (scroll?.trigger !== 'viewProgress' || at < 0) return undefined;
  const photo = effectsOf(scroll)[at];
  const next = [...interactions];
  next[0] = { ...scroll, effects: effectsOf(scroll).filter((_, i) => i !== at) };
  next.push({
    key: scroll.key,
    trigger: 'pointerMove',
    params: { hitArea: 'self', axis: 'y' },
    effects: [
      Object.fromEntries(
        Object.entries(photo).filter(([field]) => field !== 'rangeStart' && field !== 'rangeEnd'),
      ),
    ],
  });
  const added = next.length - 1;
  return {
    config: setInteractions(config, next),
    paths: [
      ['interactions', 0, 'effects'],
      ['interactions', added],
    ],
    focus: { interaction: added, effect: 0 },
  };
}

function toScroll(config: InteractConfig) {
  const pointer = pointerIndex(config);
  const interactions = interactionsOf(config);
  const scroll = interactions[0];
  const photo = effectsOf(interactions[pointer])[0];
  if (pointer <= 0 || scroll?.trigger !== 'viewProgress' || !photo) return undefined;
  const restored = {
    ...photo,
    rangeStart: { name: 'cover', offset: { value: 0, unit: 'percentage' } },
    rangeEnd: { name: 'cover', offset: { value: 100, unit: 'percentage' } },
  };
  const next = interactions.filter((_, i) => i !== pointer);
  next[0] = { ...scroll, effects: [restored, ...effectsOf(scroll)] };
  return {
    config: setInteractions(config, next),
    paths: [['interactions', 0, 'effects', 0]],
    focus: PHOTO,
  };
}

const pointerExercise: Exercise = {
  id: 'pointer-tracking',
  step: 'trigger',
  prompt:
    'Or track the pointer instead of the scroll: the photo moves to its own `pointerMove` interaction, where `params.axis: "y"` maps the pointer’s height over the figure to the same keyframes.',
  action: 'Follow the pointer',
  expected:
    'Move the pointer up and down over the figure: the photo drifts with it, while the caption still rises as you scroll. The photo lost its `rangeStart` and `rangeEnd`, which only scroll uses. Pointer tracking has no keyboard equivalent, so keep it decorative.',
  undo: 'Back to scrolling',
  done: (config) => pointerIndex(config) >= 0,
  apply: toPointer,
  revert: toScroll,
};

/** Scroll-linked motion and its range; pointer tracking as the alternative. */
export const figureLesson: LessonDefinition = {
  id: 'figure',
  title: 'Drift a photo as the page scrolls',
  group: 'Hero and figure',
  instruction: 'Scroll past the figure: the photo drifts inside its frame.',
  labels: {
    figure: 'the figure',
    'figure-image': 'Image frame',
    'figure-photo': 'Photo',
    'figure-caption': 'Caption',
    'figure-credit': 'Credit',
  },
  sources: ['figure', 'figure-image'],
  targets: ['figure-photo', 'figure-caption', 'figure-credit'],
  steps: {
    trigger: {
      title: 'Trigger',
      question: 'What drives the drift?',
      explanation:
        '`viewProgress` ties the effects to the scroll: as the figure moves through the viewport, they move through their keyframes. Scroll back and they run backwards.',
    },
    target: {
      title: 'Target',
      question: 'What drifts?',
      explanation:
        'The photo moves inside its frame, which clips it, so the frame stays put. Its keyframes scale it up so the moving photo never shows its edges.',
    },
    effect: {
      title: 'Effect',
      question: 'Over which stretch of scrolling?',
      explanation:
        'A scroll effect has no duration. `rangeStart` and `rangeEnd` say where in the figure’s journey through the viewport it starts and ends: a named range, such as `cover` or `contain`, and an offset in it.',
    },
    test: {
      title: 'Test & export',
      question: 'Does it follow the scroll?',
      explanation:
        'Scroll the example up and down. With reduced motion the photo holds its final place instead of moving.',
    },
  },
  exercises: [rangeExercise, pointerExercise],
  newInteraction: { source: 'figure-caption', targets: ['figure-caption'] },
};
