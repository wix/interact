import { Interact, add, generate } from '@wix/interact/web';
import * as presets from '@wix/motion-presets';

Interact.registerEffects(presets);

// ---------------------------------------------------------------- modes

const qs = new URLSearchParams(location.search);
const CSS_MODE = qs.get('css') === '1';
const WEB = qs.get('web') === '1';
const REDUCED = qs.get('reduced') === '1';

history.scrollRestoration = 'manual';
window.scrollTo(0, 0);

const OFF = '#2a2f3b';
const ON = '#22c55e';
const PLAY = '#3b82f6';
const ALT = '#f59e0b';
const PCT = (value) => ({ value, unit: 'percentage' });

// ---------------------------------------------------------------- features

function probeContainerFeatures() {
  const style = document.createElement('style');
  style.textContent = `@container style(--pq: 1) { .pq > * { --pq-style: 1; } }
@container pq scroll-state(scrolled: none) { .pq > * { --pq-scrolled: 1; } }`;
  const probe = document.createElement('div');
  probe.className = 'pq';
  probe.style.cssText =
    'position:absolute;visibility:hidden;width:0;height:0;overflow:hidden;--pq:1;container:pq / scroll-state;';
  const child = probe.appendChild(document.createElement('div'));
  document.head.append(style);
  document.body.append(probe);
  const cs = getComputedStyle(child);
  const result = {
    style: cs.getPropertyValue('--pq-style').trim() === '1',
    scrolled: cs.getPropertyValue('--pq-scrolled').trim() === '1',
  };
  probe.remove();
  style.remove();
  return result;
}

const probed = probeContainerFeatures();
const FEATURES = {
  'scroll timeline': CSS.supports('(animation-timeline: scroll()) and (animation-range: 0% 100%)'),
  'animation-trigger': CSS.supports(
    '(animation-trigger: --x play) and (animation-timeline: scroll()) and (animation-range: 0% 100%)',
  ),
  'scroll-state container': CSS.supports('(container-type: scroll-state)'),
  'style() queries': probed.style,
  'scrolled query': probed.scrolled,
};

// ---------------------------------------------------------------- effect helpers

const state = (color = ON, extra = []) => ({
  transition: {
    duration: 250,
    easing: 'ease-out',
    styleProperties: [{ name: 'background-color', value: color }, ...extra],
  },
});

const time = (name, extra = {}, color = PLAY) => ({
  keyframeEffect: { name, keyframes: [{ backgroundColor: OFF }, { backgroundColor: color }] },
  duration: 400,
  easing: 'linear',
  fill: 'both',
  ...extra,
});

// ---------------------------------------------------------------- markup helpers

// the keyed element; with custom elements its first child is the target
const K = (key, cls = '', inner = '', attrs = '') =>
  WEB
    ? `<interact-element data-interact-key="${key}"><div class="${cls}" ${attrs}>${inner}</div></interact-element>`
    : `<div data-interact-key="${key}" class="${cls}" ${attrs}>${inner}</div>`;

const keyed = (key) => document.querySelector(`[data-interact-key="${key}"]`);
const T = (key) => (WEB ? keyed(key)?.firstElementChild : keyed(key));
const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];

const describe = (params) => {
  const parts = [];
  const { offset, direction, axis, scroller } = params;
  if (offset !== undefined)
    parts.push(`offset ${typeof offset === 'number' ? offset : `${offset.value}%`}`);
  if (direction) parts.push(`dir ${direction}`);
  if (axis) parts.push(`axis ${axis}`);
  if (scroller) parts.push(typeof scroller === 'string' ? scroller : JSON.stringify(scroller));
  return parts.join(' · ') || 'defaults';
};

// ---------------------------------------------------------------- cases

const config = {
  conditions: {
    desktop: { type: 'media', predicate: 'min-width: 1000px' },
    wide: { type: 'media', predicate: 'min-width: 1300px' },
    armed: { type: 'selector', predicate: '.armed' },
  },
  effects: {
    hl: state(ALT),
  },
  interactions: [],
};

/**
 * A case: interactions it adds, the swatch markup, and how to check it.
 * - sc: the scroller the page measures (window or an element)
 * - checks: elements and the colour they show when active
 * - expect(s): the expected active state from the tracked state `s`
 * - cssPath: whether the generated CSS should play it (shown in CSS mode)
 */
const cases = [];
const caseById = new Map();

function defineCase(c) {
  c.axis ||= c.params?.axis || 'y';
  c.expect ||= (s) => s.active;
  c.checks ||= [{ get: () => [T(c.key)], on: c.on || ON }];
  cases.push(c);
  caseById.set(c.id, c);
  (c.interactions || []).forEach((interaction) => config.interactions.push(interaction));
  return c;
}

// one interaction on swatch `key`, its source and target
function simple(id, title, params, effect, extra = {}) {
  return defineCase({
    id,
    key: id,
    title,
    params,
    desc: extra.desc || describe(params),
    on: effect.keyframeEffect || effect.customEffect ? PLAY : ON,
    interactions: [{ key: id, trigger: 'scrollState', params, effects: [effect] }],
    ...extra,
  });
}

// ----- root scroller

const ROOT = { sc: () => window, group: 'root' };

simple('r-s0', 'state · offset 0', {}, state(), { ...ROOT, cssPath: true });
simple('r-s600', 'state · 600px', { offset: 600 }, state(), { ...ROOT, cssPath: true });
simple('r-s50p', 'state · 50%', { offset: PCT(50) }, state(), { ...ROOT, cssPath: true });
simple('r-sdir-end', 'state · dir end', { offset: 200, direction: 'end' }, state(), {
  ...ROOT,
  cssPath: true,
});
simple('r-sdir-start', 'state · dir start', { offset: 0, direction: 'start' }, state(), {
  ...ROOT,
  cssPath: true,
});
simple('r-t-alt', 'time · alternate', { offset: 400 }, time('r-t-alt'), { ...ROOT, cssPath: true });
simple('r-t-once', 'time · once', { offset: 400 }, time('r-t-once', { triggerType: 'once' }), {
  ...ROOT,
  cssPath: true,
  expect: (s) => s.ever,
  desc: 'offset 400 · stays after first enter',
});
simple('r-t-rep', 'time · repeat', { offset: 400 }, time('r-t-rep', { triggerType: 'repeat' }), {
  ...ROOT,
  cssPath: true,
});
simple(
  'r-t-state',
  'time · state',
  { offset: 400 },
  time('r-t-state', { triggerType: 'state', duration: 2500 }),
  {
    ...ROOT,
    cssPath: true,
    manual: 'plays (2.5s) while past 400, pauses when back above it, resumes on re-enter',
    desc: 'offset 400 · 2.5s, pause on leave',
  },
);
simple('r-t-dir', 'time · dir end', { offset: 200, direction: 'end' }, time('r-t-dir'), {
  ...ROOT,
  cssPath: false,
  desc: 'offset 200 · dir end (runtime only)',
});
simple(
  'r-named',
  'namedEffect FadeIn',
  { offset: 400 },
  { namedEffect: { type: 'FadeIn' }, duration: 400, fill: 'both' },
  {
    ...ROOT,
    cssPath: true,
    // before the first enter the runtime may not have applied the effect yet
    checks: [{ get: () => [T('r-named')], prop: 'opacity', on: '1', off: '0', offInitial: '1' }],
    desc: 'offset 400 · opacity 0 → 1',
  },
);
simple(
  'r-custom',
  'customEffect',
  { offset: 400 },
  {
    customEffect: (element, progress) => {
      element.style.backgroundColor =
        progress >= 0.999 ? PLAY : progress <= 0.001 ? OFF : '#7c3aed';
      element.textContent = progress.toFixed(2);
    },
    duration: 400,
    fill: 'both',
  },
  { ...ROOT, cssPath: false, desc: 'offset 400 · runtime only' },
);

defineCase({
  ...ROOT,
  id: 'r-addrm',
  key: 'r-addrm',
  title: 'stateAction add / remove',
  desc: 'add at 800 · remove at 1400 (runtime only)',
  cssPath: false,
  on: ALT,
  interactions: [
    {
      key: 'r-addrm',
      trigger: 'scrollState',
      params: { offset: 800 },
      effects: [{ effectId: 'hl', stateAction: 'add' }],
    },
    {
      key: 'r-addrm',
      trigger: 'scrollState',
      params: { offset: 1400 },
      effects: [{ effectId: 'hl', stateAction: 'remove' }],
    },
  ],
  onSample(s, at) {
    const a800 = at(800);
    const a1400 = at(1400);
    if (a800 && !s.a800) s.on = true;
    if (a1400 && !s.a1400) s.on = false;
    s.a800 = a800;
    s.a1400 = a1400;
  },
  expect: (s) => !!s.on,
});

defineCase({
  ...ROOT,
  id: 'r-gate',
  key: 'r-gate',
  title: 'alternatives (state gate)',
  desc: 'offset 300 · default: green + opacity .35 · ≥1000px: amber only',
  cssPath: WEB,
  params: { offset: 300 },
  interactions: [
    {
      key: 'r-gate',
      trigger: 'scrollState',
      params: { offset: 300 },
      effects: [
        state(ON, [{ name: 'opacity', value: '0.35' }]),
        { ...state(ALT), conditions: ['desktop'] },
      ],
    },
  ],
  evaluate(s) {
    const el = T('r-gate');
    const cs = getComputedStyle(el);
    const desktop = matchMedia('(min-width: 1000px)').matches;
    const want = !s.active
      ? { bg: norm(OFF), opacity: '1' }
      : desktop
        ? { bg: norm(ALT), opacity: '1' }
        : { bg: norm(ON), opacity: '0.35' };
    const got = { bg: cs.backgroundColor, opacity: cs.opacity };
    return {
      pass: got.bg === want.bg && got.opacity === want.opacity,
      detail: `want ${want.bg}/${want.opacity} got ${got.bg}/${got.opacity}`,
    };
  },
});

defineCase({
  ...ROOT,
  id: 'r-selcond',
  key: 'r-selcond',
  title: 'selector condition',
  desc: 'offset 300 · only while swatch has .armed',
  cssPath: true,
  swatchClass: 'sw armed',
  controls: `<button data-arm="r-selcond">toggle .armed</button>`,
  params: { offset: 300 },
  interactions: [
    {
      key: 'r-selcond',
      trigger: 'scrollState',
      params: { offset: 300 },
      effects: [{ ...state(), conditions: ['armed'] }],
    },
  ],
  expect: (s) => {
    const armed = T('r-selcond').classList.contains('armed');
    // the runtime gates only the enter, while CSS applies the condition live
    return cssPlays('r-selcond') ? s.active && armed : !!s.enteredArmed;
  },
  onSample(s, at) {
    const active = at(300);
    if (active && !s.prevActive) s.enteredArmed = T('r-selcond').classList.contains('armed');
    if (!active) s.enteredArmed = false;
    s.prevActive = active;
  },
});

defineCase({
  ...ROOT,
  id: 'r-media',
  key: 'r-media',
  title: 'media condition',
  desc: 'offset 300 · interaction only at ≥1300px',
  cssPath: true,
  params: { offset: 300 },
  interactions: [
    {
      key: 'r-media',
      trigger: 'scrollState',
      params: { offset: 300 },
      conditions: ['wide'],
      effects: [state()],
    },
  ],
  expect: (s) => s.active && matchMedia('(min-width: 1300px)').matches,
});

defineCase({
  ...ROOT,
  id: 'r-seq',
  key: 'r-seq',
  title: 'sequence · listContainer',
  desc: 'offset 400 · 5 dots staggered 120ms (runtime only)',
  cssPath: false,
  swatch: K('r-seq', 'sw has-dots', `<div class="dots">${'<i></i>'.repeat(5)}</div>`),
  checks: [{ get: () => [...T('r-seq').querySelectorAll('.dots > i')], on: PLAY }],
  params: { offset: 400 },
  interactions: [
    {
      key: 'r-seq',
      trigger: 'scrollState',
      params: { offset: 400 },
      sequences: [{ offset: 120, effects: [{ listContainer: '.dots', ...time('r-seq-dot') }] }],
    },
  ],
});

simple(
  'r-cancel',
  'reducedMotion cancel',
  { offset: 400 },
  { ...time('r-cancel'), reducedMotionPolicy: 'cancel' },
  {
    ...ROOT,
    cssPath: true,
    desc: 'offset 400 · stays off with reduced motion',
    expect: (s) => !REDUCED && s.active,
  },
);

simple('r-missing', 'missing scroller', { scroller: { scrollerSelector: '#nope' } }, state(), {
  ...ROOT,
  cssPath: true,
  desc: "scrollerSelector '#nope' · never active",
  expect: () => false,
});

// ----- element scrollers

const cards = [];

function card(def) {
  cards.push(def);
  def.cases.forEach((c) => defineCase({ group: def.id, ...c }));
}

const vmarks = (offsets, height) =>
  `<div class="content" style="height:${height}px">${offsets
    .map(([y, label]) => `<div class="mark" style="top:${y}px">${label}</div>`)
    .join('')}</div>`;

const hmarks = (offsets, width) =>
  `<div class="track" style="width:${width}px">${offsets
    .map(([x, label]) => `<div class="vmark" style="inset-inline-start:${x}px">${label}</div>`)
    .join('')}</div>`;

const tileFor = (id) => `<div class="tile-slot" data-slot="${id}"></div>`;

// E1: scrollerSelector, targets inside and outside the scroller
{
  const sc = () => $('#p1');
  const p = (extra = {}) => ({ offset: 100, scroller: { scrollerSelector: '#p1' }, ...extra });
  card({
    id: 'e1',
    title: 'scrollerSelector — targets inside and outside the scroller',
    desc: 'State effects outside the scroller can’t use its container query, so the runtime plays them even with generated CSS. Time effects use the global timeline-trigger in CSS.',
    body: `<div class="panel" id="p1"><div class="sticky">${tileFor('e1-s')}${tileFor('e1-t')}${tileFor('e1-sd')}</div>${vmarks([[100, 'offset 100']], 900)}</div>
<div class="outside">${tileFor('e1-so')}${tileFor('e1-to')}</div>`,
    scrollerIds: ['p1'],
    cases: [
      { id: 'e1-s', key: 'e1-s', title: 'state (inside)', params: p(), sc, cssPath: true },
      {
        id: 'e1-t',
        key: 'e1-t',
        title: 'time (inside)',
        params: p(),
        sc,
        cssPath: true,
        on: PLAY,
        effect: time('e1-t'),
      },
      {
        id: 'e1-sd',
        key: 'e1-sd',
        title: 'state dir end',
        params: p({ offset: 0, direction: 'end' }),
        sc,
        cssPath: true,
      },
      { id: 'e1-so', key: 'e1-so', title: 'state (outside)', params: p(), sc, cssPath: false },
      {
        id: 'e1-to',
        key: 'e1-to',
        title: 'time (outside)',
        params: p(),
        sc,
        cssPath: true,
        on: PLAY,
        effect: time('e1-to'),
      },
    ],
  });
}

// E2: scrollerSelector + containerName set by the page
{
  const sc = () => $('#p2');
  const p = (extra = {}) => ({
    offset: 120,
    scroller: { scrollerSelector: '#p2', containerName: 'user-panel' },
    ...extra,
  });
  card({
    id: 'e2',
    title: 'scrollerSelector + containerName',
    desc: 'The page sets container-name: user-panel and container-type: scroll-state on #p2; generate() must not override them.',
    body: `<div class="panel" id="p2"><div class="sticky">${tileFor('e2-s')}${tileFor('e2-sd')}${tileFor('e2-t')}</div>${vmarks([[120, 'offset 120']], 900)}</div>`,
    scrollerIds: ['p2'],
    cases: [
      { id: 'e2-s', key: 'e2-s', title: 'state', params: p(), sc, cssPath: true },
      {
        id: 'e2-sd',
        key: 'e2-sd',
        title: 'state dir end · 0',
        params: p({ offset: 0, direction: 'end' }),
        sc,
        cssPath: true,
      },
      {
        id: 'e2-t',
        key: 'e2-t',
        title: 'time',
        params: p(),
        sc,
        cssPath: true,
        on: PLAY,
        effect: time('e2-t'),
      },
    ],
  });
}

// E3: containerName only
{
  const sc = () => $('#p3');
  const p = (extra = {}) => ({ offset: 150, scroller: { containerName: 'named-a' }, ...extra });
  card({
    id: 'e3',
    title: 'containerName only',
    desc: 'The page sets container-name: named-a and container-type: scroll-state. CSS plays the state at offset 0 and the time effect (trigger on the source by scroll(nearest)); the state at 150 is runtime only.',
    body: `<div class="panel named-a" id="p3"><div class="sticky">${tileFor('e3-s0')}${tileFor('e3-s150')}${tileFor('e3-t')}</div>${vmarks([[150, 'offset 150']], 900)}</div>`,
    scrollerIds: ['p3'],
    cases: [
      {
        id: 'e3-s0',
        key: 'e3-s0',
        title: 'state · 0',
        params: p({ offset: 0 }),
        sc,
        cssPath: true,
      },
      { id: 'e3-s150', key: 'e3-s150', title: 'state · 150', params: p(), sc, cssPath: false },
      {
        id: 'e3-t',
        key: 'e3-t',
        title: 'time · 150',
        params: p(),
        sc,
        cssPath: true,
        on: PLAY,
        effect: time('e3-t'),
      },
    ],
  });
}

// E4: 'self' — the panel is the source
{
  const sc = () => $('#p4');
  const p = (extra = {}) => ({ offset: 100, scroller: 'self', ...extra });
  card({
    id: 'e4',
    title: "scroller: 'self'",
    desc: 'The scrolling panel is the interaction’s source; the swatches inside are its targets. Runtime only.',
    body: K(
      'e4',
      'panel',
      `<div class="sticky">${tileFor('e4-s')}${tileFor('e4-t')}${tileFor('e4-sd')}</div>${vmarks([[100, 'offset 100']], 900)}`,
      'id="p4"',
    ),
    scrollerIds: ['p4'],
    cases: [
      { id: 'e4-s', key: 'e4-s', title: 'state', params: p(), sc, cssPath: false, source: 'e4' },
      {
        id: 'e4-t',
        key: 'e4-t',
        title: 'time',
        params: p(),
        sc,
        cssPath: false,
        source: 'e4',
        on: PLAY,
        effect: time('e4-t'),
      },
      {
        id: 'e4-sd',
        key: 'e4-sd',
        title: 'state dir start · 0',
        params: p({ offset: 0, direction: 'start' }),
        sc,
        cssPath: false,
        source: 'e4',
      },
    ],
  });
}

// E5: 'nearest' with overflow: hidden
{
  const sc = () => $('#p5');
  const p = (extra = {}) => ({ offset: 100, scroller: 'nearest', ...extra });
  card({
    id: 'e5',
    title: "scroller: 'nearest' — overflow: hidden ancestor",
    desc: 'The panel is overflow: hidden; scroll it with the slider. Runtime only.',
    body: `<div class="controls"><input type="range" min="0" max="670" value="0" id="p5-range" style="width:240px"><span id="p5-val">0</span></div>
<div class="panel hidden" id="p5"><div class="sticky">${tileFor('e5-s')}${tileFor('e5-t')}${tileFor('e5-sd')}</div>${vmarks([[100, 'offset 100']], 900)}</div>`,
    scrollerIds: ['p5'],
    cases: [
      { id: 'e5-s', key: 'e5-s', title: 'state', params: p(), sc, cssPath: false },
      {
        id: 'e5-t',
        key: 'e5-t',
        title: 'time',
        params: p(),
        sc,
        cssPath: false,
        on: PLAY,
        effect: time('e5-t'),
      },
      {
        id: 'e5-sd',
        key: 'e5-sd',
        title: 'state dir end · 0',
        params: p({ offset: 0, direction: 'end' }),
        sc,
        cssPath: false,
      },
    ],
  });
}

// E6 / E7: horizontal, LTR and RTL
for (const [id, dir] of [
  ['e6', 'ltr'],
  ['e7', 'rtl'],
]) {
  const pid = `p${id.slice(1)}`;
  const sc = () => $(`#${pid}`);
  const p = (extra = {}) => ({
    offset: 200,
    axis: 'x',
    scroller: { scrollerSelector: `#${pid}` },
    ...extra,
  });
  card({
    id,
    title: `axis: 'x' — ${dir.toUpperCase()}`,
    desc:
      dir === 'rtl'
        ? 'dir="rtl": scrollLeft runs from 0 to negative; the offset is logical (from the inline start).'
        : 'Horizontal scroller by scrollerSelector, and the same scroller found by nearest.',
    body: `<div class="panel horizontal" id="${pid}" dir="${dir}"><div class="hrow"><div class="sticky-x">${tileFor(`${id}-s`)}${tileFor(`${id}-t`)}${tileFor(`${id}-n`)}${tileFor(`${id}-nd`)}</div>${hmarks([[200, 'offset 200']], 1200)}</div></div>`,
    scrollerIds: [pid],
    cases: [
      { id: `${id}-s`, key: `${id}-s`, title: 'state', params: p(), sc, cssPath: true },
      {
        id: `${id}-t`,
        key: `${id}-t`,
        title: 'time',
        params: p(),
        sc,
        cssPath: true,
        on: PLAY,
        effect: time(`${id}-t`),
      },
      {
        id: `${id}-n`,
        key: `${id}-n`,
        title: "state 'nearest'",
        params: p({ scroller: 'nearest' }),
        sc,
        cssPath: false,
      },
      {
        id: `${id}-nd`,
        key: `${id}-nd`,
        title: "time 'nearest' dir end",
        params: p({ scroller: 'nearest', direction: 'end', offset: 100 }),
        sc,
        cssPath: false,
        on: PLAY,
        effect: time(`${id}-nd`),
      },
    ],
  });
}

// E8: direction on an element scroller
{
  const sc = () => $('#p8');
  const p = (extra = {}) => ({ scroller: { scrollerSelector: '#p8' }, ...extra });
  card({
    id: 'e8',
    title: 'direction on an element scroller',
    desc: 'State with direction is CSS (scroll-state(scrolled)); time with direction is runtime only.',
    body: `<div class="panel" id="p8"><div class="sticky">${tileFor('e8-ss')}${tileFor('e8-se')}${tileFor('e8-te')}</div>${vmarks([[60, 'offset 60']], 900)}</div>`,
    scrollerIds: ['p8'],
    cases: [
      {
        id: 'e8-ss',
        key: 'e8-ss',
        title: 'state dir start · 0',
        params: p({ offset: 0, direction: 'start' }),
        sc,
        cssPath: true,
      },
      {
        id: 'e8-se',
        key: 'e8-se',
        title: 'state dir end · 60',
        params: p({ offset: 60, direction: 'end' }),
        sc,
        cssPath: true,
      },
      {
        id: 'e8-te',
        key: 'e8-te',
        title: 'time dir end · 60',
        params: p({ offset: 60, direction: 'end' }),
        sc,
        cssPath: false,
        on: PLAY,
        effect: time('e8-te'),
      },
    ],
  });
}

// E9: effect listContainer (+ listItemSelector), with items added later
{
  const sc = () => $('#p9');
  const params = { offset: 80, scroller: { scrollerSelector: '#p9' } };
  const chips = (n, pick) =>
    Array.from(
      { length: n },
      (_, i) => `<span class="${pick && i % 2 ? 'pick' : ''}">item ${i + 1}</span>`,
    ).join('');
  card({
    id: 'e9',
    title: 'effect listContainer / listItemSelector',
    desc: 'Row 1: state on every .chips-a item. Row 2: time effect on .chips-b items matching .pick (dashed). “Add item” appends to both lists.',
    controls: `<button id="e9-add">Add item</button>`,
    body: K(
      'e9',
      '',
      `<div class="panel" id="p9"><div class="sticky" style="grid-template-columns:1fr"><div class="tile"><div class="tile-h"><b>state · every item</b><span class="badge" data-badge="e9-a"></span></div><div class="chips chips-a">${chips(4)}</div></div><div class="tile"><div class="tile-h"><b>time · .pick items</b><span class="badge" data-badge="e9-b"></span></div><div class="chips chips-b">${chips(4, true)}</div></div></div>${vmarks([[80, 'offset 80']], 900)}</div>`,
    ),
    scrollerIds: ['p9'],
    cases: [
      {
        id: 'e9-a',
        noTile: true,
        params,
        sc,
        cssPath: true,
        checks: [{ get: () => $$('#p9 .chips-a > span'), on: ON }],
        interactions: [
          {
            key: 'e9',
            trigger: 'scrollState',
            params,
            effects: [{ key: 'e9', listContainer: '.chips-a', ...state() }],
          },
        ],
      },
      {
        id: 'e9-b',
        noTile: true,
        params,
        sc,
        cssPath: true,
        checks: [
          { get: () => $$('#p9 .chips-b > span.pick'), on: PLAY },
          { get: () => $$('#p9 .chips-b > span:not(.pick)'), on: OFF },
        ],
        interactions: [
          {
            key: 'e9',
            trigger: 'scrollState',
            params,
            effects: [
              { key: 'e9', listContainer: '.chips-b', listItemSelector: '.pick', ...time('e9-b') },
            ],
          },
        ],
      },
    ],
  });
}

// E10: interaction listContainer, each item its own horizontal 'self' scroller
{
  const item = (i) =>
    `<div class="hitem"><div class="strip">item ${i} — scroll me sideways past 40px →</div></div>`;
  card({
    id: 'e10',
    title: "interaction listContainer — each item is a 'self' scroller",
    desc: 'Each item is the source and the target; it turns green once scrolled past 40px. “Add item” checks that new items are wired.',
    controls: `<button id="e10-add">Add item</button><span class="badge" data-badge="e10"></span>`,
    body: K('e10', '', `<div class="hlist">${[1, 2, 3].map(item).join('')}</div>`),
    cases: [
      {
        id: 'e10',
        noTile: true,
        params: { offset: 40, axis: 'x', scroller: 'self' },
        cssPath: false,
        perElement: true,
        sc: null,
        checks: [{ get: () => $$('.hlist > .hitem'), on: ON, scOf: (el) => el }],
        interactions: [
          {
            key: 'e10',
            listContainer: '.hlist',
            trigger: 'scrollState',
            params: { offset: 40, axis: 'x', scroller: 'self' },
            effects: [{ key: 'e10', listContainer: '.hlist', ...state() }],
          },
        ],
      },
    ],
  });
  window.__e10Item = item;
}

// E11: sequences on an element scroller
{
  const sc = () => $('#p11');
  const params = { offset: 100, scroller: { scrollerSelector: '#p11' } };
  const dots = `<div class="dots">${'<i></i>'.repeat(6)}</div>`;
  card({
    id: 'e11',
    title: 'sequences on an element scroller',
    desc: 'Sequences are always played by the runtime. Left: alternate. Right: triggerType once.',
    body: `<div class="panel" id="p11"><div class="sticky" style="grid-template-columns:1fr 1fr">${tileFor('e11-a')}${tileFor('e11-o')}</div>${vmarks([[100, 'offset 100']], 900)}</div>`,
    scrollerIds: ['p11'],
    cases: [
      {
        id: 'e11-a',
        key: 'e11-a',
        title: 'sequence alternate',
        params,
        sc,
        cssPath: false,
        swatch: K('e11-a', 'sw has-dots', dots),
        checks: [{ get: () => [...T('e11-a').querySelectorAll('.dots > i')], on: PLAY }],
        interactions: [
          {
            key: 'e11-a',
            trigger: 'scrollState',
            params,
            sequences: [
              { offset: 80, effects: [{ listContainer: '.dots', ...time('e11-a-dot') }] },
            ],
          },
        ],
      },
      {
        id: 'e11-o',
        key: 'e11-o',
        title: 'sequence once',
        params,
        sc,
        cssPath: false,
        swatch: K('e11-o', 'sw has-dots', dots),
        expect: (s) => s.ever,
        checks: [{ get: () => [...T('e11-o').querySelectorAll('.dots > i')], on: PLAY }],
        interactions: [
          {
            key: 'e11-o',
            trigger: 'scrollState',
            params,
            sequences: [
              {
                offset: 80,
                triggerType: 'once',
                effects: [{ listContainer: '.dots', ...time('e11-o-dot') }],
              },
            ],
          },
        ],
      },
    ],
  });
}

// E12: CSS and runtime effects on one scroller
{
  const sc = () => $('#p12');
  const p = (extra = {}) => ({ offset: 100, scroller: { scrollerSelector: '#p12' }, ...extra });
  card({
    id: 'e12',
    title: 'generated CSS and runtime on one scroller',
    desc: 'With generated CSS the panel runs a threshold animation, so the runtime’s direction effect must measure it with fizban instead of a sentinel (which would replace that animation).',
    body: `<div class="panel" id="p12"><div class="sticky">${tileFor('e12-s')}${tileFor('e12-t')}${tileFor('e12-s2')}</div>${vmarks(
      [
        [100, 'offset 100'],
        [300, 'offset 300'],
      ],
      900,
    )}</div>`,
    scrollerIds: ['p12'],
    cases: [
      { id: 'e12-s', key: 'e12-s', title: 'state · 100 (CSS)', params: p(), sc, cssPath: true },
      {
        id: 'e12-t',
        key: 'e12-t',
        title: 'time dir end (runtime)',
        params: p({ direction: 'end' }),
        sc,
        cssPath: false,
        on: PLAY,
        effect: time('e12-t'),
      },
      {
        id: 'e12-s2',
        key: 'e12-s2',
        title: 'state add · 300 (runtime)',
        params: p({ offset: 300 }),
        sc,
        cssPath: false,
        on: ALT,
        effect: { ...state(ALT), stateAction: 'add' },
        expect: (s) => s.ever,
      },
    ],
  });
}

// E13: percentage offset and content that changes size
{
  const sc = () => $('#p13');
  card({
    id: 'e13',
    title: 'percentage offset + content that grows',
    desc: '50% of the scroll range. “Toggle content” resizes the content, which moves the offset; the runtime must re-measure.',
    controls: `<button id="e13-grow">Toggle content (900 ↔ 1800px)</button>`,
    body: `<div class="panel" id="p13"><div class="sticky">${tileFor('e13-s')}${tileFor('e13-n')}${tileFor('e13-t')}</div><div class="content" id="p13-content" style="height:900px"><div class="mark" id="p13-mark">50%</div></div></div>`,
    scrollerIds: ['p13'],
    cases: [
      {
        id: 'e13-s',
        key: 'e13-s',
        title: 'state selector',
        params: { offset: PCT(50), scroller: { scrollerSelector: '#p13' } },
        sc,
        cssPath: true,
      },
      {
        id: 'e13-n',
        key: 'e13-n',
        title: "state 'nearest'",
        params: { offset: PCT(50), scroller: 'nearest' },
        sc,
        cssPath: false,
      },
      {
        id: 'e13-t',
        key: 'e13-t',
        title: "time 'nearest'",
        params: { offset: PCT(50), scroller: 'nearest' },
        sc,
        cssPath: false,
        on: PLAY,
        effect: time('e13-t'),
      },
    ],
  });
}

// cases defined inside cards with `effect` get a single interaction from their own key (or a source key)
cases.forEach((c) => {
  if (c.interactions || (!c.effect && !c.key)) return;
  const effect = c.effect || state(c.on && c.on !== ON ? c.on : ON);
  c.interactions = [
    {
      key: c.source || c.key,
      trigger: 'scrollState',
      params: c.params,
      effects: [c.source ? { key: c.key, ...effect } : effect],
    },
  ];
  config.interactions.push(...c.interactions);
});
cases.forEach((c) => {
  c.on ||= ON;
  c.desc ||= describe(c.params || {});
  c.checks = c.checks?.length ? c.checks : [{ get: () => [T(c.key)], on: c.on }];
});

// ---------------------------------------------------------------- render

function renderTile(c) {
  const swatch = c.swatch || K(c.key, c.swatchClass || 'sw');
  return `<div class="tile" data-case="${c.id}">
  <div class="tile-h"><b>${c.title}</b><span class="badge" data-badge="${c.id}">…</span></div>
  <div class="tile-p">${c.desc}${CSS_MODE ? ` · <i>${c.cssPath ? 'CSS' : 'runtime'}</i>` : ''}</div>
  ${swatch}
  ${c.controls ? `<div class="controls">${c.controls}</div>` : ''}
  <div class="meta" data-meta="${c.id}"></div>
</div>`;
}

$('#hud').innerHTML = cases
  .filter((c) => c.group === 'root')
  .map(renderTile)
  .join('');

$('#cards').innerHTML = cards
  .map(
    (def) => `<section class="card" id="card-${def.id}">
  <h3>${def.title}</h3>
  <p class="desc">${def.desc}</p>
  ${def.controls ? `<div class="controls">${def.controls}</div>` : ''}
  ${def.body}
  <div class="scinfo" data-scinfo="${def.id}"></div>
</section>`,
  )
  .join('');

// fill tile slots inside cards
$$('[data-slot]').forEach((slot) => {
  const c = caseById.get(slot.dataset.slot);
  slot.outerHTML = renderTile(c);
});

// root rulers
function placeRulers() {
  $$('.ruler').forEach((el) => el.remove());
  const max = document.scrollingElement.scrollHeight - innerHeight;
  const toolbar = parseFloat(
    getComputedStyle(document.documentElement).getPropertyValue('--toolbar-h'),
  );
  [
    [0, 'offset 0'],
    [200, '200'],
    [300, '300'],
    [400, '400'],
    [600, '600'],
    [800, '800 (add)'],
    [1400, '1400 (remove)'],
    [max / 2, `50% (${Math.round(max / 2)}px)`],
  ].forEach(([y, label]) => {
    const el = document.createElement('div');
    el.className = 'ruler';
    el.style.top = `${y + toolbar}px`;
    el.textContent = `scrollY > ${label}`;
    document.body.append(el);
  });
}
placeRulers();

// ---------------------------------------------------------------- toolbar

const modeLink = (label, key) => {
  const next = new URLSearchParams(qs);
  const isOn = qs.get(key) === '1';
  if (isOn) next.delete(key);
  else next.set(key, '1');
  return `<a class="pill ${isOn ? 'on' : ''}" href="?${next}">${label}</a>`;
};
$('#modes').innerHTML = [
  modeLink('Generated CSS', 'css'),
  modeLink('Custom elements', 'web'),
  modeLink('Reduced motion', 'reduced'),
].join('');
$('#features').innerHTML = Object.entries(FEATURES)
  .map(
    ([name, ok]) =>
      `<span class="pill ${ok ? 'yes' : 'no'}" title="${name}">${ok ? '✓' : '✗'} ${name}</span>`,
  )
  .join('');

// ---------------------------------------------------------------- interact

let generatedCSS = '';
if (CSS_MODE) {
  generatedCSS = generate(config, { useFirstChild: WEB, forceReducedMotion: REDUCED });
  const style = document.createElement('style');
  style.dataset.interactStyle = '0';
  style.textContent = generatedCSS;
  document.head.append(style);
  $('#gen-css').textContent = generatedCSS;
} else {
  $('#gen').style.display = 'none';
}

Interact.setup({ forceReducedMotion: REDUCED });
const instance = Interact.create(config, { useCustomElement: WEB });
if (!WEB) {
  $$('[data-interact-key]').forEach((el) => add(el, el.dataset.interactKey));
}
window.__interact = { Interact, instance, config, cases, generatedCSS, features: FEATURES };

// whether the generated CSS is expected to play a case in this browser
function cssPlays(id) {
  const c = caseById.get(id);
  return CSS_MODE && c.cssPath && FEATURES['scroll timeline'];
}

// ---------------------------------------------------------------- expected state

const normCache = new Map();
function norm(color) {
  if (!normCache.has(color)) {
    const el = document.createElement('div');
    el.style.backgroundColor = color;
    document.body.append(el);
    normCache.set(color, getComputedStyle(el).backgroundColor);
    el.remove();
  }
  return normCache.get(color);
}

// last scroll direction per scroller and axis, like scroll-state(scrolled)
const directions = new WeakMap();
const lastPositions = new WeakMap();

function metrics(sc, axis) {
  if (sc === window) {
    const se = document.scrollingElement;
    return axis === 'x'
      ? { pos: scrollX, max: se.scrollWidth - se.clientWidth }
      : { pos: scrollY, max: se.scrollHeight - se.clientHeight };
  }
  const rtl = getComputedStyle(sc).direction === 'rtl';
  return axis === 'x'
    ? { pos: rtl ? -sc.scrollLeft : sc.scrollLeft, max: sc.scrollWidth - sc.clientWidth }
    : { pos: sc.scrollTop, max: sc.scrollHeight - sc.clientHeight };
}

function trackDirection(sc) {
  const dirs = directions.get(sc) || {};
  const last = lastPositions.get(sc) || {};
  for (const axis of ['x', 'y']) {
    const { pos } = metrics(sc, axis);
    // every scroller starts at 0 on load
    const previous = last[axis] ?? 0;
    if (pos !== previous) dirs[axis] = pos > previous ? 'end' : 'start';
    last[axis] = pos;
  }
  directions.set(sc, dirs);
  lastPositions.set(sc, last);
}

function activeAt(sc, axis, offset = 0, direction) {
  if (!sc) return false;
  const { pos, max } = metrics(sc, axis);
  if (max <= 0) return false;
  const px = typeof offset === 'number' ? offset : (offset.value / 100) * max;
  if (!(pos > px + 0.05)) return false;
  return !direction || directions.get(sc)?.[axis] === direction;
}

const caseState = new Map(cases.map((c) => [c.id, {}]));

function sample(c) {
  if (c.perElement) return;
  const sc = c.sc?.();
  const s = caseState.get(c.id);
  const p = c.params || {};
  s.active = activeAt(sc, c.axis, p.offset, p.direction);
  if (s.active) s.ever = true;
  c.onSample?.(s, (offset) => activeAt(sc, c.axis, offset));
}

function sampleAll() {
  cases.forEach(sample);
}

// ---------------------------------------------------------------- checks

function readValue(el, prop = 'background-color') {
  return getComputedStyle(el).getPropertyValue(prop).trim();
}

function matches(el, prop, value) {
  const got = readValue(el, prop);
  return prop === 'background-color' ? got === norm(value) : got === value;
}

function runtimeState(el) {
  if (el.dataset.interactEffect) return el.dataset.interactEffect;
  const wrapper = el.parentElement;
  const states = wrapper?._internals?.states;
  return states && states.size ? [...states].join(' ') : '';
}

function evaluateCase(c) {
  const s = caseState.get(c.id);
  if (c.manual) return { status: 'manual', detail: c.manual };
  if (c.evaluate) {
    const { pass, detail } = c.evaluate(s);
    return { status: pass ? 'pass' : 'fail', detail };
  }
  const problems = [];
  let total = 0;
  for (const check of c.checks) {
    const els = check.get().filter(Boolean);
    if (!els.length) problems.push('no elements');
    for (const el of els) {
      total++;
      const expected = check.scOf
        ? activeAt(check.scOf(el), c.axis, c.params.offset, c.params.direction)
        : c.expect(s);
      const prop = check.prop || 'background-color';
      const off = check.off ?? OFF;
      const wants =
        check.on === OFF
          ? [OFF]
          : expected
            ? [check.on]
            : [off, ...(check.offInitial && !s.ever ? [check.offInitial] : [])];
      if (!wants.some((want) => matches(el, prop, want))) {
        const label = el.textContent.trim().slice(0, 12) || el.tagName.toLowerCase();
        problems.push(
          `${label}: want ${expected ? 'on' : 'off'} (${prop} ${wants.join('|')}) got ${readValue(el, prop)}`,
        );
      }
    }
  }
  const sc = c.sc?.();
  const where = sc
    ? ` [pos ${Math.round(metrics(sc, c.axis).pos)} dir ${directions.get(sc)?.[c.axis] || '-'}]`
    : '';
  return {
    status: problems.length ? 'fail' : 'pass',
    detail: problems.length
      ? problems.join('; ') + where
      : `${total} element(s) ok · expected ${c.perElement ? 'per item' : c.expect(s) ? 'on' : 'off'}`,
  };
}

function scrollerInfo(el) {
  if (!el) return '';
  const cs = getComputedStyle(el);
  const tier =
    el.hasAttribute('data-interact-scroll-state') ||
    (el === document.documentElement && sentinelRules().some((r) => r.startsWith(':root')))
      ? 'runtime sentinel'
      : 'no sentinel';
  return `animation-name: ${cs.animationName} · container: ${cs.containerName || 'none'} / ${cs.containerType} · ${tier}`;
}

function sentinelRules() {
  return document.adoptedStyleSheets
    .flatMap((sheet) => [...sheet.cssRules])
    .filter((rule) => rule.selectorText && /animation-name: intrct-scrl-s/.test(rule.cssText))
    .map((rule) => rule.selectorText);
}

// what the runtime did to the targets of cases the generated CSS plays, which would then be played twice
const runtimeOnCSS = new Set();

function trackRuntimeOnCSS() {
  cases.forEach((c) => {
    if (c.manual || !cssPlays(c.id)) return;
    c.checks
      .flatMap((check) => check.get().filter(Boolean))
      .forEach((el) => {
        const state = runtimeState(el);
        if (state) runtimeOnCSS.add(`${c.id}: runtime state "${state}"`);
      });
    if (c.key && Interact.getController(c.key)?.sheet) {
      runtimeOnCSS.add(`${c.id}: runtime stylesheet`);
    }
  });
}

function evaluateAll() {
  sampleAll();
  trackRuntimeOnCSS();
  const results = cases.map((c) => ({ c, ...evaluateCase(c) }));
  results.forEach(({ c, status, detail }) => {
    const badge = $(`[data-badge="${c.id}"]`);
    if (badge) {
      badge.className = `badge ${status}`;
      badge.textContent = status.toUpperCase();
      badge.title = detail;
    }
    const meta = $(`[data-meta="${c.id}"]`);
    if (meta) {
      const target = c.key && T(c.key);
      const rs = target ? runtimeState(target) : '';
      meta.textContent = `${status === 'fail' ? detail : ''}${rs ? ` · runtime state: ${rs}` : ''}`;
    }
  });
  cards.forEach((def) => {
    const info = $(`[data-scinfo="${def.id}"]`);
    const ids = def.scrollerIds || [];
    if (info)
      info.textContent = ids
        .map((id) => `#${id}: ${scrollerInfo(document.getElementById(id))}`)
        .join('\n');
  });
  $('#root-info').textContent =
    `:root ${scrollerInfo(document.documentElement)} · sentinel rules: ${sentinelRules().join(', ') || 'none'}`;
  const count = (status) => results.filter((r) => r.status === status).length;
  $('#summary').innerHTML =
    `<span class="badge pass">${count('pass')} pass</span><span class="badge fail">${count('fail')} fail</span><span class="badge manual">${count('manual')} manual</span>`;
  return results;
}

// ---------------------------------------------------------------- events

let idleTimer;
function onScroll(event) {
  const sc = event.target === document ? window : event.target;
  trackDirection(sc);
  sampleAll();
  $('#pos').textContent = `scrollY ${Math.round(scrollY)}`;
  $$('.badge[data-badge]').forEach((b) => {
    if (!b.classList.contains('manual')) {
      b.className = 'badge';
      b.textContent = '…';
    }
  });
  clearTimeout(idleTimer);
  idleTimer = setTimeout(evaluateAll, 900);
}
document.addEventListener('scroll', onScroll, { capture: true, passive: true });
addEventListener('resize', () => {
  placeRulers();
  clearTimeout(idleTimer);
  idleTimer = setTimeout(evaluateAll, 900);
});

const later = () => {
  clearTimeout(idleTimer);
  idleTimer = setTimeout(evaluateAll, 900);
};

document.addEventListener('click', (event) => {
  const arm = event.target.closest('[data-arm]');
  if (arm) {
    T(arm.dataset.arm).classList.toggle('armed');
    later();
  }
});

$('#p5-range').addEventListener('input', (event) => {
  $('#p5').scrollTop = +event.target.value;
  $('#p5-val').textContent = event.target.value;
});

let chipCount = 4;
$('#e9-add').addEventListener('click', () => {
  chipCount++;
  const a = document.createElement('span');
  a.textContent = `item ${chipCount}`;
  $('#p9 .chips-a').append(a);
  const b = document.createElement('span');
  b.textContent = `item ${chipCount}`;
  if (chipCount % 2 === 0) b.className = 'pick';
  $('#p9 .chips-b').append(b);
  later();
});

let itemCount = 3;
$('#e10-add').addEventListener('click', () => {
  itemCount++;
  const wrap = document.createElement('div');
  wrap.innerHTML = window.__e10Item(itemCount);
  $('.hlist').append(wrap.firstElementChild);
  later();
});

$('#e13-grow').addEventListener('click', () => {
  const content = $('#p13-content');
  content.style.height = content.style.height === '900px' ? '1800px' : '900px';
  requestAnimationFrame(() => {
    const sc = $('#p13');
    $('#p13-mark').style.top = `${(sc.scrollHeight - sc.clientHeight) / 2}px`;
    later();
  });
});
requestAnimationFrame(() => {
  const sc = $('#p13');
  $('#p13-mark').style.top = `${(sc.scrollHeight - sc.clientHeight) / 2}px`;
});

$('#evaluate').addEventListener('click', evaluateAll);

// ---------------------------------------------------------------- run all

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// a relative scroll, like a wheel or a key: scroll-state(scrolled) ignores absolute ones (scrollTo)
function scrollTo(sc, axis, pos) {
  const rtl = sc !== window && getComputedStyle(sc).direction === 'rtl';
  const delta = (pos - metrics(sc, axis).pos) * (axis === 'x' && rtl ? -1 : 1);
  const opts =
    axis === 'x' ? { left: delta, behavior: 'instant' } : { top: delta, behavior: 'instant' };
  sc.scrollBy(opts);
}

// each scroller goes down past every offset of its cases and back up
function plan() {
  const groups = new Map();
  for (const c of cases) {
    const p = c.params || {};
    const scs = c.perElement ? c.checks[0].get() : [c.sc?.()];
    for (const sc of scs) {
      if (!sc) continue;
      const key = sc;
      const group = groups.get(key) || { sc, axis: c.axis, offsets: new Set(), cases: new Set() };
      const { max } = metrics(sc, c.axis);
      const offs = c.id === 'r-addrm' ? [800, 1400] : [p.offset ?? 0];
      offs.forEach((o) =>
        group.offsets.add(typeof o === 'number' ? o : Math.round((o.value / 100) * max)),
      );
      group.cases.add(c);
      groups.set(key, group);
    }
  }
  return [...groups.values()].map((group) => {
    const { max } = metrics(group.sc, group.axis);
    const offs = [...group.offsets].sort((a, b) => a - b);
    const down = [0, ...offs.map((o) => Math.min(o + 40, max)), max];
    const up = [
      ...offs
        .slice()
        .reverse()
        .map((o) => Math.max(o - 40, 0)),
      Math.min(30, max),
      0,
    ];
    return { ...group, steps: [...down, ...up] };
  });
}

async function runAll() {
  const button = $('#run');
  button.disabled = true;
  const report = $('#report');
  report.style.display = 'block';
  report.textContent = 'running…';
  const failures = [];
  const groups = plan();
  const total = Math.max(...groups.map((g) => g.steps.length));
  for (let i = 0; i < total; i++) {
    groups.forEach((g) => {
      if (i < g.steps.length) scrollTo(g.sc, g.axis, g.steps[i]);
    });
    await sleep(Number(new URLSearchParams(location.search).get('wait')) || 1300);
    const results = evaluateAll();
    results.forEach(({ c, status, detail }) => {
      if (status !== 'fail') return;
      const g = groups.find((group) => group.cases.has(c));
      const step = g ? g.steps[Math.min(i, g.steps.length - 1)] : '?';
      failures.push(`[step ${i} @${step}] ${c.id}: ${detail}`);
    });
    report.textContent = `step ${i + 1}/${total} · ${failures.length} failure(s)\n${failures.join('\n')}`;
  }
  report.textContent = `done · ${failures.length} failure(s)\n${failures.join('\n') || 'all checks passed'}`;
  button.disabled = false;
  window.__lastRun = failures;
  return failures;
}
$('#run').addEventListener('click', runAll);
window.__runAll = runAll;
window.__evaluateAll = () =>
  evaluateAll().map(({ c, status, detail }) => ({ id: c.id, status, detail }));
window.__runtimeOnCSS = () => [...runtimeOnCSS];

setTimeout(evaluateAll, 600);
