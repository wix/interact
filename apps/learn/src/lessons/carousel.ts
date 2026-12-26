import type { InteractConfig } from '@wix/interact';
import { isObj, setAt, type Obj } from '../model/paths';
import {
  addressOf,
  effectIndexBySelector,
  effectsOf,
  interactionsOf,
  setInteractions,
  without,
} from './edits';
import type { Exercise, LessonDefinition } from './types';

const IMAGE = '.carousel-slide-media';
const CAPTION = '.carousel-caption';
const CHAIN_ID = 'image-settle';

function chainIndex(config: InteractConfig): number {
  return interactionsOf(config).findIndex(
    (i) => i.trigger === 'animationEnd' && isObj(i.params) && i.params.effectId === CHAIN_ID,
  );
}

/**
 * Takes the caption out of the slide's view trigger and starts it from the end of the image's
 * settle instead. Only an effect that plays through to its end once sends that end, so the
 * image's settle moves into `effects` as `once`, where `params.effectId` can name it.
 */
function chain(config: InteractConfig) {
  if (chainIndex(config) >= 0 || config.effects?.[CHAIN_ID]) return undefined;
  const interactions = interactionsOf(config);
  const index = interactions.findIndex(
    (i) => effectIndexBySelector(i, IMAGE) >= 0 && effectIndexBySelector(i, CAPTION) >= 0,
  );
  if (index < 0) return undefined;
  const source = interactions[index];
  const effects = effectsOf(source);
  const image = effects[effectIndexBySelector(source, IMAGE)];
  const caption = effects[effectIndexBySelector(source, CAPTION)];
  if (image.effectId !== undefined || !isObj(image.keyframeEffect)) return undefined;

  const settle = { ...without(image, 'effectId', 'triggerType'), triggerType: 'once' };
  const imageRef = { ...addressOf(image), effectId: CHAIN_ID };
  const follower = {
    ...addressOf(image),
    trigger: 'animationEnd',
    params: { effectId: CHAIN_ID },
    effects: [caption],
  };
  const next = [...interactions];
  next[index] = {
    ...source,
    effects: effects.filter((e) => e !== caption).map((e) => (e === image ? imageRef : e)),
  };
  next.push(follower);
  const added = next.length - 1;
  return {
    config: setAt(setInteractions(config, next), ['effects', CHAIN_ID], settle),
    paths: [
      ['effects', CHAIN_ID],
      ['interactions', index, 'effects'],
      ['interactions', added],
    ],
    focus: { interaction: added, effect: 0 },
  };
}

/** Puts the caption back beside the image, both on the slide's view trigger. */
function unchain(config: InteractConfig) {
  const follower = chainIndex(config);
  const settle = config.effects?.[CHAIN_ID] as Obj | undefined;
  if (follower < 0 || !isObj(settle)) return undefined;
  const interactions = interactionsOf(config);
  const index = interactions.findIndex(
    (i, n) => n !== follower && effectsOf(i).some((e) => e.effectId === CHAIN_ID),
  );
  if (index < 0) return undefined;
  const source = interactions[index];
  const captions = effectsOf(interactions[follower]);
  const effects = effectsOf(source).map((e) =>
    e.effectId === CHAIN_ID
      ? {
          ...without(e, 'effectId'),
          ...addressOf(e),
          ...without(settle, 'triggerType'),
          triggerType: 'repeat',
        }
      : e,
  );
  const next = interactions.filter((_, n) => n !== follower);
  const at = follower < index ? index - 1 : index;
  next[at] = { ...source, effects: [...captions, ...effects] };
  return {
    config: setAt(setInteractions(config, next), ['effects', CHAIN_ID], undefined),
    paths: [['interactions', at, 'effects']],
    focus: { interaction: at, effect: 0 },
  };
}

const chainExercise: Exercise = {
  id: 'caption-after-image',
  step: 'trigger',
  prompt:
    'Make each caption wait for its image. The caption moves to a second interaction whose trigger is `animationEnd`: it plays when the image’s settle, now named `image-settle` in `effects`, ends.',
  action: 'Chain the caption',
  expected:
    'Move to another slide: the photo settles first, then its caption rises. The new interaction listens on the photo itself, where the settle ends. The settle now plays `once`, the first time each slide comes into view, since Interact reports the end of a `once` effect, not of a `repeat` one.',
  undo: 'Play them together again',
  done: (config) => chainIndex(config) >= 0,
  apply: chain,
  revert: unchain,
};

/** Chaining: one effect starts when another ends. */
export const carouselLesson: LessonDefinition = {
  id: 'carousel',
  title: 'Chain a caption after its image',
  group: 'Header and carousel',
  instruction: 'Swipe, scroll or use the arrows: each slide’s photo settles as it snaps in.',
  labels: {
    carousel: 'Carousel',
    'carousel-slide': 'each slide',
    'carousel-image': "each slide's photo",
    'carousel-caption': "each slide's caption",
    'carousel-title': "each slide's title",
    'carousel-arrow': 'Arrows',
  },
  sources: ['carousel-slide', 'carousel-image', 'carousel-arrow'],
  targets: ['carousel-caption', 'carousel-image', 'carousel-title'],
  steps: {
    trigger: {
      title: 'Trigger',
      question: 'When does each caption start?',
      explanation:
        'Each slide is a source: `viewEnter` fires as it scrolls into the track, and `params.threshold: 0.6` waits until most of it shows. Both effects start together, the caption only `delay` ms later.',
    },
    target: {
      title: 'Target',
      question: 'What moves on each slide?',
      explanation:
        'The slides are a list, and so are the captions and photos: a list source paired with a list target animates only the slide that entered.',
    },
    effect: {
      title: 'Effect',
      question: 'How does it move?',
      explanation:
        '`triggerType: "repeat"` plays again every time a slide comes back. An effect that another one waits for plays `once` instead: Interact reports when a `once` effect ends, and that end is what `animationEnd` listens for.',
    },
    test: {
      title: 'Test & export',
      question: 'Does each caption wait its turn?',
      explanation:
        'Move between slides and watch the order. With reduced motion every effect jumps to its end state, so the chain completes at once.',
    },
  },
  exercises: [chainExercise],
  newInteraction: { source: 'carousel-arrow', targets: ['carousel-arrow'] },
};
