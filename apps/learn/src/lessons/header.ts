import { switchTrigger } from './exercises';
import type { LessonDefinition } from './types';

/** A disclosure: one button opens a menu and closes it again. */
export const headerLesson: LessonDefinition = {
  id: 'header',
  title: 'Open a menu with a button',
  group: 'Header and carousel',
  instruction: 'Press Menu to unfold the panel, then press it again to fold it away.',
  labels: {
    header: 'Header',
    'header-menu': 'Menu button',
    'header-panel': 'Menu panel',
    'header-panel-link': 'each menu link',
    'header-title': 'Title',
    'header-subtitle': 'Subtitle',
    'header-action': 'each account link',
  },
  sources: ['header-menu', 'header-title', 'header-action'],
  targets: ['header-panel', 'header-panel-link', 'header-title', 'header-subtitle'],
  steps: {
    trigger: {
      title: 'Trigger',
      question: 'What opens the menu?',
      explanation:
        'A disclosure button toggles: the first press opens, the next one closes. `click` runs on the pointer, and on Enter and Space only while the page leaves `allowA11yTriggers` on. `activate` always answers all three.',
    },
    target: {
      title: 'Target',
      question: 'What unfolds?',
      explanation:
        'This interaction runs a sequence, not a single effect: first the panel, then its links. Each effect in `sequences[0].effects` names its own target.',
    },
    effect: {
      title: 'Effect',
      question: 'How does it unfold?',
      explanation:
        'The sequence starts each effect `offset` ms after the one before. `triggerType: "alternate"` on the sequence plays it forward on one press and back on the next, which is what makes the button a toggle.',
    },
    test: {
      title: 'Test & export',
      question: 'Can everyone open it?',
      explanation:
        'Press Menu with the pointer, then Tab to it and press Enter. Simulate a page that sets `allowA11yTriggers: false` to see what a plain `click` leaves out.',
    },
  },
  exercises: [
    switchTrigger(
      {
        id: 'click-activate',
        step: 'trigger',
        prompt:
          'Use `activate`, the trigger made for buttons like this one: a click, Enter or Space, whatever the page sets.',
        action: 'Use activate',
        expected:
          'Tab to Menu and press Enter: the panel unfolds and its links follow; press it again to fold it away. On the Test step, simulate `allowA11yTriggers: false`: the keyboard still opens it, which `click` would not.',
        undo: 'Back to click',
      },
      { interaction: 0, effect: 0, sequence: 0 },
      'click',
      'activate',
    ),
  ],
  newInteraction: { source: 'header-title', targets: ['header-title', 'header-subtitle'] },
};
