import { retarget } from './exercises';
import type { LessonDefinition } from './types';

/** The first lesson: the product card's hover zoom, from the shared scene's starter. */
export const cardLesson: LessonDefinition = {
  id: 'card',
  title: 'Zoom a product photo on hover',
  group: 'Card and navigation',
  instruction: 'Hover over the card to zoom its image.',
  labels: {
    card: 'Card',
    'card-image': 'Image frame',
    'card-photo': 'Image',
    'card-title': 'Title',
    'card-cta': 'Button',
    'card-badge': 'Badge',
    'card-price': 'Price',
  },
  sources: ['card', 'card-image', 'card-title', 'card-cta'],
  targets: ['card-photo', 'card-title', 'card-cta', 'card-price', 'card-badge', 'card-image'],
  steps: {
    trigger: {
      title: 'Trigger',
      question: 'What starts the animation?',
      explanation:
        'An interaction listens on one element, its source (`key`), for one event, its `trigger`. The whole card is the source, so the zoom starts wherever the pointer enters it.',
    },
    target: {
      title: 'Target',
      question: 'Which element changes?',
      explanation:
        "Each effect names its own target, so the element you hover and the element that moves can differ. The card is the source; the effect's `key` and `selector` pick what scales.",
    },
    effect: {
      title: 'Effect',
      question: 'How does it move?',
      explanation:
        'The keyframes say what changes, `duration` how long it takes and `easing` how it accelerates. `triggerType: "alternate"` plays it forward on enter and back on leave.',
    },
    test: {
      title: 'Test & export',
      question: 'Does it do what you meant?',
      explanation:
        'Try the gesture, or press Replay. Then compare reduced motion: by default every effect uses the `collapse` policy and jumps straight to its end state. The config you copy is plain JSON for `Interact.create()`.',
    },
  },
  exercises: [
    retarget(
      {
        id: 'source-target',
        step: 'target',
        prompt:
          'Point this effect at the Title. The card still listens; only the element that moves changes.',
        action: 'Target the Title',
        expected:
          'Hover the card again: the title grows while the image stays still, and the JSON now names `card-title`.',
        undo: 'Back to the Image',
      },
      'card',
      { interaction: 0, effect: 0 },
      'card-photo',
      'card-title',
    ),
  ],
  newInteraction: { source: 'card', targets: ['card-photo', 'card-title', 'card-cta'] },
};
