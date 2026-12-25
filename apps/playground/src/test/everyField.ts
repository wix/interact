import type { InteractConfig } from '@wix/interact';

/**
 * One valid config that sets every serializable built-in field `@wix/interact` accepts: all eight
 * supported triggers with their parameters, timed, scrub and state effects in both transition
 * formats, keyframes with per-frame metadata, shared effects and sequences used with overrides,
 * all three condition types, reduced-motion policies at every level (including a replacement
 * effect), SplitText with every serializable option, and an unknown plugin.
 *
 * Falsy values (`0`, `false`) are deliberate: they are where "drop the default" logic loses data.
 * Left out: `interactionId` (runtime only), `customEffect` and SplitText's function options.
 */
export const everyField = {
  conditions: {
    desktop: { type: 'media', predicate: '(min-width: 1024px)' },
    open: { type: 'selector', predicate: '[data-open]' },
    roomy: { type: 'container', predicate: '(min-width: 400px)' },
  },
  effects: {
    fade: {
      duration: 300,
      delay: 0,
      easing: 'ease-out',
      iterations: 1,
      alternate: false,
      fill: 'both',
      reversed: false,
      composite: 'replace',
      triggerType: 'once',
      conditions: ['desktop'],
      reducedMotionPolicy: 'cancel',
      namedEffect: { type: 'FadeIn' },
      $custom: { flags: [false, 0, null] },
    },
    still: {
      duration: 1,
      keyframeEffect: { name: 'still', keyframes: [{ opacity: 1 }] },
    },
  },
  sequences: {
    intro: {
      delay: 0,
      offset: 80,
      offsetEasing: 'ease-in',
      triggerType: 'repeat',
      conditions: ['desktop'],
      reducedMotionPolicy: 'still',
      effects: [
        { effectId: 'fade', key: 'card' },
        { key: 'card', duration: 200, namedEffect: { type: 'SlideIn', from: 'left', start: 0 } },
      ],
    },
  },
  interactions: [
    {
      key: 'card',
      selector: '.media',
      trigger: 'hover',
      conditions: ['desktop', 'open'],
      reducedMotionPolicy: 'ignore',
      $analytics: { event: 'hover', sample: 0 },
      $splitText: {
        container: '.title',
        type: ['words', 'chars'],
        nested: 'flatten',
        hideUntilReady: false,
        aria: 'none',
        preserveText: false,
        contentAttribute: 'attribute-only',
        wordGlue: 'none',
        partIndexing: false,
        autoSplit: false,
        ignore: 'sup',
        wrapperClass: { words: 'w', chars: 'c' },
        wrapperStyle: { chars: { display: 'inline-block', opacity: 0 } },
        wrapperAttrs: { words: { 'data-part': 'word' } },
      },
      effects: [
        {
          key: 'list',
          listContainer: '.items',
          listItemSelector: 'li',
          duration: 400,
          delay: 0,
          easing: 'cubic-bezier(0.2, 0, 0, 1)',
          iterations: 2,
          alternate: true,
          fill: 'forwards',
          reversed: true,
          composite: 'add',
          triggerType: 'alternate',
          conditions: ['roomy'],
          reducedMotionPolicy: 'fade',
          $splitText: { container: '.label', type: 'lines', nested: 0 },
          keyframeEffect: {
            name: 'rise',
            keyframes: [
              {
                offset: 0,
                easing: 'ease-in',
                composite: 'accumulate',
                opacity: 0,
                transform: 'translateY(8px)',
              },
              { offset: 1, opacity: 1, transform: 'none' },
            ],
          },
        },
        { effectId: 'fade', selector: '.title', duration: 600, delay: 0, reversed: false },
      ],
      sequences: [
        {
          sequenceId: 'intro',
          delay: 50,
          offset: 0,
          offsetEasing: 'linear',
          conditions: ['open'],
          reducedMotionPolicy: 'collapse',
        },
      ],
    },
    {
      key: 'list',
      listContainer: '.items',
      listItemSelector: 'li',
      trigger: 'click',
      effects: [
        {
          stateAction: 'toggle',
          transition: {
            duration: 200,
            delay: 0,
            easing: 'ease',
            styleProperties: [
              { name: 'opacity', value: '0.5' },
              { name: 'color', value: 'gold' },
            ],
          },
        },
      ],
    },
    {
      key: 'card',
      trigger: 'interest',
      effects: [
        {
          stateAction: 'add',
          transitionProperties: [
            { name: 'color', value: 'red', duration: 100, delay: 0, easing: 'linear' },
            { name: 'scale', value: '1.1', duration: 0 },
          ],
        },
      ],
    },
    {
      key: 'card',
      trigger: 'activate',
      sequences: [
        {
          delay: 0,
          offset: 40,
          offsetEasing: 'ease-out',
          triggerType: 'state',
          conditions: ['desktop'],
          reducedMotionPolicy: 'cancel',
          effects: [
            { duration: 300, namedEffect: { type: 'Pulse', scale: 0.9, iterationDelay: 0 } },
          ],
        },
      ],
    },
    {
      key: 'card',
      trigger: 'viewEnter',
      params: { threshold: 0, inset: '-10%', useSafeViewEnter: false },
      effects: [{ effectId: 'fade' }],
    },
    {
      key: 'card',
      trigger: 'viewProgress',
      effects: [
        {
          easing: 'linear',
          iterations: 1,
          alternate: false,
          fill: 'both',
          reversed: false,
          composite: 'add',
          rangeStart: { name: 'cover', offset: { value: 0, unit: 'percentage' } },
          rangeEnd: { name: 'exit', offset: { value: 20, unit: 'px' } },
          keyframeEffect: {
            name: 'drift',
            keyframes: [{ translate: '0 0' }, { translate: '0 -40px' }],
          },
        },
        { namedEffect: { type: 'ParallaxScroll', speed: 0.5 } },
      ],
    },
    {
      key: 'card',
      trigger: 'pointerMove',
      params: { hitArea: 'self', axis: 'x' },
      effects: [
        {
          centeredToTarget: false,
          transitionDuration: 0,
          transitionEasing: 'hardBackOut',
          keyframeEffect: { name: 'lean', keyframes: [{ rotate: '-4deg' }, { rotate: '4deg' }] },
        },
        { namedEffect: { type: 'Tilt3DMouse', angle: 10, perspective: 800 } },
      ],
    },
    {
      key: 'card',
      trigger: 'animationEnd',
      params: { effectId: 'fade' },
      effects: [{ effectId: 'still' }],
    },
  ],
} satisfies InteractConfig;
