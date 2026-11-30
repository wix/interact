import { Scroll, resolveScrollSource } from 'fizban';
import type {
  TimeEffect,
  StateEffect,
  EffectBase,
  HandlerObjectMap,
  InteractOptions,
  ScrollStateParams,
  EventTriggerConfigEnterLeave,
} from '../types';
import { addHandlerToMap, removeElementFromHandlerMap } from './utilities';
import { createTimeEffectHandler, createTransitionHandler } from './effectHandlers';
import {
  SCROLL_TIMELINE_SUPPORTS,
  getAxisCss,
  getOffsetCss,
  getScrollStateName,
  getScrollStateRange,
} from '../core/scrollState';

/*
 * The scrollState trigger is active while the scroller is scrolled past `offset` (Form 1), or past
 * `offset` and last scrolled toward `direction` (Form 2). Each threshold crossing feeds the shared
 * effect handlers as an enter or a leave event.
 *
 * Tier 1 (StateEffects): when the CSS that generate() writes for the threshold is on the page and the browser
 * supports it, CSS applies the state and no JS runs.
 *
 * Tier 2 (Form 1, scroll-timeline browsers): a hidden sentinel element runs an empty scroll-driven
 * CSS animation that is active only past the offset, so `animationstart` / `animationend` report
 * the crossings without a scroll listener. The sentinel is a separate element so its `animation`
 * never overrides the page's own animations on the scroller.
 *
 * Tier 3 (Form 2, or no scroll timelines): one fizban Scroll controller per scroller and axis, with
 * a scene per offset. fizban resolves the offset units, re-resolves them on resize, and reports the
 * scroll direction through the scene's velocity.
 */

type Axis = NonNullable<ScrollStateParams['axis']>;
type ScrollerType = NonNullable<ScrollStateParams['scroller']>;
type StateListener = (isActive: boolean) => void;

const ENTER_EVENT = 'scrollstate:enter';
const LEAVE_EVENT = 'scrollstate:leave';
const ENTER_LEAVE: EventTriggerConfigEnterLeave = { enter: [ENTER_EVENT], leave: [LEAVE_EVENT] };

const SENTINEL_KEYFRAMES = 'intrct-scrl-sentinel';
const SENTINEL_STYLE =
  'position:fixed;top:0;left:0;width:0;height:0;overflow:hidden;visibility:hidden;pointer-events:none;';
const SCROLL_TIMELINE_ATTR = 'data-interact-scroll-timeline';

const handlerMap = new WeakMap() as HandlerObjectMap;
let scrollOptionsGetter: () => Partial<scrollConfig> = () => ({});

function registerOptionsGetter(getter: () => Partial<scrollConfig>) {
  scrollOptionsGetter = getter;
}

let supportsScrollTimeline: boolean | undefined;
let supportsTimelineScope: boolean | undefined;
let supportsScrolledQuery: boolean | undefined;

function hasScrollTimeline(): boolean {
  if (supportsScrollTimeline === undefined) {
    supportsScrollTimeline = !!window.CSS?.supports?.(SCROLL_TIMELINE_SUPPORTS);
    supportsTimelineScope = !!window.CSS?.supports?.('timeline-scope: --x');
  }

  return supportsScrollTimeline;
}

function canUseSentinel(scrollerEl: HTMLElement | null): boolean {
  // a scroller other than the root is reached through a named timeline scoped to body
  return hasScrollTimeline() && (!scrollerEl || !!supportsTimelineScope);
}

/**
 * Whether container queries support `scroll-state(scrolled: …)`, which CSS.supports() can't tell. An unknown
 * feature makes a query unknown, which fails it, so only a supporting browser matches the tautology.
 */
function hasScrolledQuery(): boolean {
  if (supportsScrolledQuery === undefined) {
    const query = 'scroll-state(scrolled: block-end)';
    const container = document.createElement('div');
    const probe = document.createElement('div');
    const style = document.createElement('style');

    container.style.container = '--intrct-probe / scroll-state';
    style.textContent = `@container --intrct-probe ${query} or (not ${query}) { [data-intrct-probe] { --intrct-probe: 1; } }`;
    probe.setAttribute('data-intrct-probe', '');
    container.appendChild(probe);
    document.head.appendChild(style);
    document.body.appendChild(container);

    supportsScrolledQuery =
      getComputedStyle(probe).getPropertyValue('--intrct-probe').trim() === '1';

    container.remove();
    style.remove();
  }

  return supportsScrolledQuery;
}

/**
 * Whether the CSS that generate() writes applies the trigger's state to the target, so no JS is needed: it's
 * on the page when the threshold's animation runs on its host (see scrollStateToCSS in core/css.ts), and it
 * reaches only the host's descendants.
 */
function isAppliedByCSS(source: HTMLElement, target: HTMLElement, params: ScrollStateParams) {
  const scroller = params.scroller || 'root';
  // the scroll-state container must be the scroller, which CSS can't select for nearest
  if (params.direction && scroller === 'nearest') return false;

  const host = scroller === 'root' ? document.documentElement : source;
  if (host === target || !host.contains(target)) return false;
  if (!hasScrollTimeline() || (params.direction && !hasScrolledQuery())) return false;

  const name = getScrollStateName(scroller, params.axis || 'y', getOffsetCss(params.offset));
  return getComputedStyle(host).animationName.split(/,\s*/).includes(name);
}

/**
 * The element whose scroll position drives the trigger, or null for the root scroller.
 */
function getScrollerElement(source: HTMLElement, scroller: ScrollerType): HTMLElement | null {
  const scrollerEl = resolveScrollSource(scroller, source) as HTMLElement | Window;
  return scrollerEl === window ? null : (scrollerEl as HTMLElement);
}

const scrollerIds = new WeakMap<HTMLElement, number>();
let nextScrollerId = 0;

function getScrollerId(scrollerEl: HTMLElement): number {
  let id = scrollerIds.get(scrollerEl);

  if (id === undefined) {
    id = nextScrollerId++;
    scrollerIds.set(scrollerEl, id);
  }

  return id;
}

function getScrollerKey(scrollerEl: HTMLElement | null, axis: Axis): string {
  return `${scrollerEl ? getScrollerId(scrollerEl) : 'root'}|${axis}`;
}

/*
 * Tier 2: CSS phase events
 */

type Sentinel = {
  element: HTMLElement;
  isActive: boolean;
  listeners: Set<StateListener>;
  timeline?: { name: string; scrollerEl: HTMLElement; axis: Axis };
};

const sentinels = new Map<string, Sentinel>();
let sentinelStyleEl: HTMLStyleElement | null = null;

function renderSentinelStyle() {
  const timelinesByScroller = new Map<HTMLElement, NonNullable<Sentinel['timeline']>[]>();

  sentinels.forEach(({ timeline }) => {
    if (!timeline) return;

    const timelines = timelinesByScroller.get(timeline.scrollerEl) || [];
    // sentinels of one scroller and axis share its timeline
    if (!timelines.some(({ name }) => name === timeline.name)) {
      timelines.push(timeline);
    }
    timelinesByScroller.set(timeline.scrollerEl, timelines);
  });

  const rules = [`@keyframes ${SENTINEL_KEYFRAMES} {}`];
  const names: string[] = [];

  timelinesByScroller.forEach((timelines, scrollerEl) => {
    const declarations = timelines.map(({ name, axis }) => `${name} ${getAxisCss(axis)}`);
    // the sentinels are in body, so a body scroller's timelines reach them unscoped
    if (scrollerEl !== document.body) {
      names.push(...timelines.map(({ name }) => name));
    }
    rules.push(
      `[${SCROLL_TIMELINE_ATTR}="${getScrollerId(scrollerEl)}"] { scroll-timeline: ${declarations.join(', ')}; }`,
    );
  });

  // scoped on body, the sentinels' parent, since generate() owns `:root { timeline-scope }`
  if (names.length) {
    rules.push(`body { timeline-scope: ${names.join(', ')}; }`);
  }

  if (!sentinelStyleEl) {
    sentinelStyleEl = document.createElement('style');
    sentinelStyleEl.setAttribute('data-interact-scroll-state', '');
    document.head.appendChild(sentinelStyleEl);
  }

  sentinelStyleEl.textContent = rules.join('\n');
}

function createSentinel(
  key: string,
  scrollerEl: HTMLElement | null,
  axis: Axis,
  offsetCss: string,
): Sentinel {
  const element = document.createElement('div');
  const sentinel: Sentinel = { element, isActive: false, listeners: new Set() };
  let timelineCss = `scroll(root ${getAxisCss(axis)})`;

  if (scrollerEl) {
    const id = getScrollerId(scrollerEl);
    sentinel.timeline = { name: `--intrct-tl-${id}-${axis}`, scrollerEl, axis };
    timelineCss = sentinel.timeline.name;
    scrollerEl.setAttribute(SCROLL_TIMELINE_ATTR, String(id));
  }

  // active only past the offset, and idle (firing animationcancel) if the scroll range shrinks to it

  element.setAttribute('aria-hidden', 'true');
  element.setAttribute(
    'style',
    SENTINEL_STYLE +
      `animation-name:${SENTINEL_KEYFRAMES};animation-duration:auto;animation-fill-mode:none;` +
      `animation-timeline:${timelineCss};animation-range:${getScrollStateRange(offsetCss)};`,
  );

  const setActive = (isActive: boolean) => (event: Event) => {
    if (event.target !== element) return;

    // the sentinel is internal, so its events don't reach the page's listeners
    event.stopPropagation();

    if (sentinel.isActive !== isActive) {
      sentinel.isActive = isActive;
      sentinel.listeners.forEach((listener) => listener(isActive));
    }
  };

  element.addEventListener('animationstart', setActive(true));
  element.addEventListener('animationend', setActive(false));
  element.addEventListener('animationcancel', setActive(false));

  sentinels.set(key, sentinel);
  renderSentinelStyle();
  document.body.appendChild(element);

  return sentinel;
}

function subscribeSentinel(
  scrollerEl: HTMLElement | null,
  axis: Axis,
  offsetCss: string,
  listener: StateListener,
): () => void {
  const key = `${getScrollerKey(scrollerEl, axis)}|${offsetCss}`;
  const sentinel = sentinels.get(key) || createSentinel(key, scrollerEl, axis, offsetCss);

  sentinel.listeners.add(listener);

  if (sentinel.isActive) {
    listener(true);
  }

  return () => {
    if (!sentinel.listeners.delete(listener) || sentinel.listeners.size) return;

    sentinel.element.remove();
    sentinels.delete(key);

    const timeline = sentinel.timeline;
    if (
      timeline &&
      ![...sentinels.values()].some((s) => s.timeline?.scrollerEl === timeline.scrollerEl)
    ) {
      timeline.scrollerEl.removeAttribute(SCROLL_TIMELINE_ATTR);
    }

    renderSentinelStyle();
  };
}

/*
 * Tier 3: fizban scroll controller
 */

type Threshold = {
  offset: ScrollStateParams['offset'];
  isPast: boolean;
  subscribers: Set<() => void>;
};

type ScrollSource = {
  scrollerEl: HTMLElement | null;
  axis: Axis;
  // sign of the last non-zero scroll velocity, latched while idle
  direction: -1 | 0 | 1;
  thresholds: Map<string, Threshold>;
  scroll?: InstanceType<typeof Scroll>;
};

const scrollSources = new Map<string, ScrollSource>();

/**
 * (Re)starts the source's controller with one scene per threshold. A scene is active once the
 * position is past its offset, since fizban's progress is 0 up to and exactly at `start`.
 */
function startScrollSource(source: ScrollSource) {
  source.scroll?.destroy();

  const scenes = [...source.thresholds.values()].map((threshold) => ({
    start: threshold.offset || 0,
    duration: 0.01,
    effect: (_scene: unknown, progress: number, velocity?: number) => {
      // the start and resize re-ticks have no velocity, so they keep the latched direction
      if (velocity) {
        source.direction = velocity > 0 ? 1 : -1;
      }

      threshold.isPast = progress > 0;
      threshold.subscribers.forEach((subscriber) => subscriber());
    },
  }));

  source.scroll = new Scroll({
    horizontal: source.axis === 'x',
    observeViewportResize: true,
    observeContentResize: true,
    ...scrollOptionsGetter(),
    root: source.scrollerEl || window,
    scenes,
    // the trigger relies on these: direction comes from velocity, the clamp keeps an overscroll
    // bounce from flipping it, and a lerp would only delay the crossing
    velocityActive: true,
    clampToScrollRange: true,
    observeViewportEntry: false,
    transitionActive: false,
  });
  source.scroll.start();
}

function subscribeScrollListener(
  scrollerEl: HTMLElement | null,
  axis: Axis,
  params: ScrollStateParams,
  listener: StateListener,
): () => void {
  const key = getScrollerKey(scrollerEl, axis);
  const offsetKey = getOffsetCss(params.offset);
  const wantedDirection = params.direction === 'start' ? -1 : 1;
  let source = scrollSources.get(key);

  if (!source) {
    source = { scrollerEl, axis, direction: 0, thresholds: new Map() };
    scrollSources.set(key, source);
  }

  const resolved = source;
  let threshold = resolved.thresholds.get(offsetKey);
  const isNewThreshold = !threshold;

  if (!threshold) {
    threshold = { offset: params.offset, isPast: false, subscribers: new Set() };
    resolved.thresholds.set(offsetKey, threshold);
  }

  const resolvedThreshold = threshold;
  const subscriber = () =>
    listener(
      resolvedThreshold.isPast && (!params.direction || resolved.direction === wantedDirection),
    );

  resolvedThreshold.subscribers.add(subscriber);

  if (isNewThreshold) {
    // starting the controller ticks the current position into every scene
    startScrollSource(resolved);
  } else {
    subscriber();
  }

  return () => {
    if (!resolvedThreshold.subscribers.delete(subscriber) || resolvedThreshold.subscribers.size) {
      return;
    }

    resolved.thresholds.delete(offsetKey);

    if (resolved.thresholds.size) {
      startScrollSource(resolved);
    } else {
      resolved.scroll?.destroy();
      scrollSources.delete(key);
    }
  };
}

function addScrollStateHandler(
  source: HTMLElement,
  target: HTMLElement,
  effect: (TimeEffect | StateEffect) & EffectBase,
  params: ScrollStateParams,
  { targetController, selectorCondition, animation: preCreatedAnimation }: InteractOptions,
) {
  const isTransition =
    (effect as StateEffect).transition || (effect as StateEffect).transitionProperties;

  let handler: ((event: Event) => void) | null;
  let effectCleanup: (() => void) | undefined;
  let once = false;

  if (isTransition) {
    const stateAction = (effect as StateEffect).stateAction ?? 'toggle';
    // generate() writes only toggled states, since CSS can't hold a one-way change
    if (stateAction === 'toggle' && isAppliedByCSS(source, target, params)) {
      return;
    }

    handler = createTransitionHandler(
      target,
      targetController!,
      effect as StateEffect & EffectBase & { effectId: string },
      selectorCondition,
      ENTER_LEAVE,
    );
  } else {
    const timeEffectHandler = createTimeEffectHandler(
      target,
      effect as TimeEffect & EffectBase,
      selectorCondition,
      ENTER_LEAVE,
      preCreatedAnimation,
    );
    handler = timeEffectHandler?.handler ?? null;
    effectCleanup = timeEffectHandler?.cleanup;
    // a 'once' animation replays on every enter, so the trigger detaches after the first
    once = (effect as TimeEffect).triggerType === 'once';
  }

  if (!handler) {
    return;
  }

  const resolvedHandler = handler;
  const axis = params.axis || 'y';
  const scrollerEl = getScrollerElement(source, params.scroller || 'root');
  let isActive = false;
  let isDone = false;
  let unsubscribe: (() => void) | undefined;

  const listener: StateListener = (active) => {
    if (isDone || active === isActive) return;

    isActive = active;
    resolvedHandler(new Event(active ? ENTER_EVENT : LEAVE_EVENT));

    if (active && once) {
      isDone = true;
      unsubscribe?.();
    }
  };

  unsubscribe =
    !params.direction && canUseSentinel(scrollerEl)
      ? subscribeSentinel(scrollerEl, axis, getOffsetCss(params.offset), listener)
      : subscribeScrollListener(scrollerEl, axis, params, listener);

  // the first state may already have completed a 'once' trigger
  if (isDone) {
    unsubscribe();
  }

  const cleanup = () => {
    unsubscribe?.();
    effectCleanup?.();
  };

  const handlerObj = { source, target, cleanup };
  addHandlerToMap(handlerMap, source, handlerObj);
  addHandlerToMap(handlerMap, target, handlerObj);
}

function removeScrollStateHandler(element: HTMLElement) {
  removeElementFromHandlerMap(handlerMap, element);
}

export default {
  add: addScrollStateHandler,
  remove: removeScrollStateHandler,
  registerOptionsGetter,
};
