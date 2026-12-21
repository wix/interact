// The build generates this config's CSS and the page binds its triggers. generate() skips list
// keys (`key[]`), so Interact renders those transitions when the elements bind.

function feedback(key, properties, selector) {
  return {
    key,
    trigger: 'interest',
    effects: [
      {
        ...(selector && { selector }),
        stateAction: 'toggle',
        transition: {
          duration: 200,
          easing: 'ease',
          styleProperties: Object.entries(properties).map(([name, value]) => ({ name, value })),
        },
      },
    ],
  };
}

// With x at thirds, the curve is a cubic polynomial of scroll progress.
const curve = (y1, y2) => `cubic-bezier(${1 / 3}, ${y1}, ${2 / 3}, ${y2})`;
const easeOut = curve(1, 1);

// .ch-runway leaves the viewport over the scroll distance of the morph.
const exit = (value) => ({ name: 'exit', offset: { value, unit: 'percentage' } });

// Same-target effects in one interaction cascade instead of running together.
function morph(selector, name, end, easing, from, to) {
  return {
    key: 'chapter-runway',
    trigger: 'viewProgress',
    conditions: ['two-column'],
    effects: [
      {
        key: 'chapter-hero',
        selector,
        keyframeEffect: { name, keyframes: [from, to] },
        rangeStart: exit(0),
        rangeEnd: exit(end),
        easing,
        fill: 'both',
        reducedMotionPolicy: 'cancel',
      },
    ],
  };
}

// generate() and Interact.create() must agree on these. Scripts mount their configs from index 1.
export const options = { configIndex: 0 };

export const config = {
  conditions: {
    // docs-chapter.css collapses to one column below this width.
    'two-column': { type: 'media', predicate: '(min-width: 1280px)' },
  },
  interactions: [
    feedback('docs-previous', { color: '#fff' }),
    ...['docs-footer-previous', 'docs-footer-next'].map((key) =>
      feedback(key, { color: '#fff', 'border-color': 'var(--doc-border-strong)' }),
    ),
    feedback(
      'docs-reference[]',
      { opacity: '1', transform: 'translateY(-50%) translateX(0)' },
      '.lk',
    ),

    // The banner narrows into the rail column, then settles to its square.
    morph(
      '.tg-preview',
      'chapter-width',
      30,
      easeOut,
      { width: 'calc(300% + 2 * var(--doc-col-gap))' },
      { width: '100%' },
    ),
    morph(
      '.tg-preview',
      'chapter-height',
      100,
      easeOut,
      { height: 'var(--doc-hero-h)' },
      { height: '100cqw' },
    ),
    // The article starts under the banner and ends beside the square:
    // (hero + gap) × (1 − p²) below its place, less the runway still to scroll.
    morph(
      '.flow',
      'chapter-runway',
      100,
      'linear',
      { translate: '0 calc(var(--doc-hero-runway) * -1)' },
      { translate: '0 0' },
    ),
    morph(
      '.flow',
      'chapter-trail',
      100,
      curve(0, 1 / 3),
      { transform: 'translateY(calc(var(--doc-hero-h) + var(--doc-space-10)))' },
      { transform: 'none' },
    ),
  ],
};
