import { switchTrigger } from './exercises';
import type { LessonDefinition } from './types';

/** Hover against interest: the same underline, and who can reach it. */
export const navMenuLesson: LessonDefinition = {
  id: 'nav-menu',
  title: 'Underline links for pointer and keyboard',
  group: 'Card and navigation',
  instruction: 'Hover over the links, or Tab through them, to draw each underline.',
  labels: {
    'nav-menu': 'Navigation',
    'nav-menu-item': 'each link',
    'nav-menu-underline': "each link's underline",
    'nav-cta': 'Button',
  },
  sources: ['nav-menu-item', 'nav-menu', 'nav-cta'],
  targets: ['nav-menu-underline', 'nav-menu-item', 'nav-cta'],
  steps: {
    trigger: {
      title: 'Trigger',
      question: 'Who can start it?',
      explanation:
        '`interest` answers the pointer and keyboard focus alike. The source is a list: `listContainer` and `listItemSelector` make every link a source of its own.',
    },
    target: {
      title: 'Target',
      question: 'Which underline draws?',
      explanation:
        "A list source paired with a list target animates by position: hovering the second link draws the second underline, not all five. The target's `selector` finds the underline inside each item.",
    },
    effect: {
      title: 'Effect',
      question: 'How does it draw?',
      explanation:
        '`scaleX(0)` to `scaleX(1)` grows the line from its transform origin. `triggerType: "alternate"` draws it on enter and takes it back on leave.',
    },
    test: {
      title: 'Test & export',
      question: 'Does the keyboard get it too?',
      explanation:
        'Tab through the links as well as hovering them. Then simulate a page that sets `allowA11yTriggers: false` and try again: that page setting decides what `hover` and `click` do for the keyboard, but never changes `interest` or `activate`.',
    },
  },
  exercises: [
    switchTrigger(
      {
        id: 'hover-interest',
        step: 'trigger',
        prompt:
          'Switch to `hover` and Tab through the links. They still underline: `Interact.allowA11yTriggers` is on by default and runs `hover` as `interest`.',
        action: 'Use hover',
        expected:
          'The config now says `hover`, and the keyboard still works only because of a page setting the config does not show. On the Test step, simulate `allowA11yTriggers: false` and Tab again: the links stay plain. Switch back to `interest` and they underline whatever the page sets.',
        undo: 'Back to interest',
      },
      { interaction: 0, effect: 0 },
      'interest',
      'hover',
    ),
  ],
  newInteraction: { source: 'nav-cta', targets: ['nav-cta'] },
};
