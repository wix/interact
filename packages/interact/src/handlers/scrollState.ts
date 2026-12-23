import { Scroll, resolveScrollSource } from 'fizban';
import type {
  TimeEffect,
  StateEffect,
  EffectBase,
  HandlerObjectMap,
  InteractOptions,
  ScrollStateParams,
  ScrollStateAxis,
  ScrollStateScroller,
  ScrollDirection,
  EventTriggerConfigEnterLeave,
  TriggerEvent,
} from '../types';
import { isTransitionEffect } from '../utils';
import {
  getScrollStateName,
  getScrollStateOffsetCss,
  getScrollStateRangeCss,
  usesScrollStateThreshold,
  SCROLL_TIMELINE_SUPPORTS,
  SCROLL_TRIGGER_SUPPORTS,
} from '../core/cssUtils';
import { addHandlerToMap, removeElementFromHandlerMap } from './utilities';
import { createTimeEffectHandler, createTransitionHandler } from './effectHandlers';

const SCROLL_STATE_ENTER = 'scrollstateenter';
const SCROLL_STATE_LEAVE = 'scrollstateleave';
const ENTER_LEAVE: EventTriggerConfigEnterLeave = {
  enter: [SCROLL_STATE_ENTER],
  leave: [SCROLL_STATE_LEAVE],
};
const ENTER_EVENT: TriggerEvent = { type: SCROLL_STATE_ENTER };
const LEAVE_EVENT: TriggerEvent = { type: SCROLL_STATE_LEAVE };

const SENTINEL_PREFIX = 'intrct-scrl-s';
const SENTINEL_ATTRIBUTE = 'data-interact-scroll-state';
const SENTINEL_EVENTS = ['animationstart', 'animationend', 'animationcancel'];

const PROBE_ATTRIBUTE = 'data-interact-probe';
const PROBE_CSS = `@container style(--intrct-probe: 1) {
  [${PROBE_ATTRIBUTE}] > * { --intrct-probe-style: 1; }
}
@container intrct-probe scroll-state(scrolled: none) {
  [${PROBE_ATTRIBUTE}] > * { --intrct-probe-scrolled: 1; }
}`;

type Scroller = HTMLElement | Window;
type ScrollStateListener = (event: TriggerEvent) => void;

/** The scroll-state of a scroller, by its axis, offset and direction, shared by the effects watching it. */
type ScrollStateWatcher = {
  scroller: Scroller;
  axis: ScrollStateAxis;
  offset: NonNullable<ScrollStateParams['offset']>;
  direction?: ScrollDirection;
  listeners: Set<ScrollStateListener>;
  active: boolean;
  // latched, since the velocity is 0 when the scroll position is re-applied (e.g. on resize)
  lastDirection?: ScrollDirection;
  detach: () => void;
};

type Sentinel = {
  host: HTMLElement;
  selector: string;
  name: string;
  timeline: string;
  range: string;
};

type ScrollGroup = {
  watchers: Set<ScrollStateWatcher>;
  scroll?: { start: () => void; destroy: () => void };
  scheduled: boolean;
};

type ContainerQueryFeatures = { style: boolean; scrolled: boolean };

const handlerMap = new WeakMap() as HandlerObjectMap;
const watchers = new Map<Scroller, Map<string, ScrollStateWatcher>>();
const sentinels = new Map<ScrollStateWatcher, Sentinel>();
const scrollGroups = new Map<Scroller, Map<ScrollStateAxis, ScrollGroup>>();
let sentinelSheet: CSSStyleSheet | undefined;
let sentinelCount = 0;
let scrollerIdCount = 0;
let scrollOptionsGetter: () => Partial<scrollConfig> = () => ({});
let supportsCache: Map<string, boolean> = new Map();
let containerQueryFeatures: ContainerQueryFeatures | undefined;

function registerOptionsGetter(getter: () => Partial<scrollConfig>) {
  scrollOptionsGetter = getter;
}

// ----- feature probes -----

function supports(condition: string): boolean {
  let supported = supportsCache.get(condition);

  if (supported === undefined) {
    supported =
      typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && CSS.supports(condition);
    supportsCache.set(condition, supported);
  }

  return supported;
}

// neither style queries on custom properties nor scroll-state's `scrolled` can be detected by `CSS.supports()`
function getContainerQueryFeatures(): ContainerQueryFeatures {
  if (containerQueryFeatures) {
    return containerQueryFeatures;
  }

  if (!document.body) {
    return { style: false, scrolled: false };
  }

  const style = document.createElement('style');
  style.textContent = PROBE_CSS;

  const probe = document.createElement('div');
  probe.setAttribute(PROBE_ATTRIBUTE, '');
  probe.style.cssText =
    'position: absolute; visibility: hidden; width: 0; height: 0; overflow: hidden; --intrct-probe: 1; container: intrct-probe / scroll-state;';
  const child = probe.appendChild(document.createElement('div'));

  document.head.appendChild(style);
  document.body.appendChild(probe);

  const computed = window.getComputedStyle(child);
  containerQueryFeatures = {
    style: computed.getPropertyValue('--intrct-probe-style').trim() === '1',
    scrolled: computed.getPropertyValue('--intrct-probe-scrolled').trim() === '1',
  };

  probe.remove();
  style.remove();

  return containerQueryFeatures;
}

function isScrollStateCSSGenerated(configIndex?: number): boolean {
  const marker = getScrollStateName('--intrct-scrl-gen', undefined, configIndex);
  return window.getComputedStyle(document.documentElement).getPropertyValue(marker).trim() === '1';
}

// ----- scrollers -----

// the document's scroller, like fizban's
function normalizeScroller(element: Element | Window | null): Scroller {
  const doc = document;
  return !element ||
    element === window ||
    element === doc.documentElement ||
    element === doc.body ||
    element === doc.scrollingElement
    ? window
    : (element as HTMLElement);
}

/**
 * The element a scrollState interaction's scroller is: a keyword resolves like fizban's (so `'nearest'` counts
 * `overflow: hidden`), a selector to the source's closest match or else the first match in the document, and a
 * container name alone to the source's nearest ancestor of that name, the one a named container query finds.
 */
function resolveScroller(scroller: ScrollStateScroller = 'root', source: HTMLElement): Scroller {
  if (typeof scroller === 'string') {
    return normalizeScroller(resolveScrollSource(scroller, source));
  }

  if (scroller.selector) {
    return normalizeScroller(
      source.closest(scroller.selector) || document.querySelector(scroller.selector),
    );
  }

  for (let element = source.parentElement; element; element = element.parentElement) {
    const names = window.getComputedStyle(element).getPropertyValue('container-name').split(/\s+/);
    if (names.includes(scroller.containerName!)) {
      return normalizeScroller(element);
    }
  }

  return window;
}

/**
 * Whether the effect's scroll-state is applied by the CSS generate() wrote for it (see `isScrollStateEffectInCSS`),
 * so the runtime would play it twice: the CSS is on the page and the browser supports what it uses. A state effect
 * also has to be inside its scroller, since container queries only reach an element's ancestors.
 */
export function canUseNativeScrollStateCSS(
  source: HTMLElement,
  target: HTMLElement,
  params: ScrollStateParams,
  isStateEffect: boolean,
  configIndex?: number,
): boolean {
  if (!isStateEffect) {
    return supports(SCROLL_TRIGGER_SUPPORTS) && isScrollStateCSSGenerated(configIndex);
  }

  const usesThreshold = usesScrollStateThreshold(params);

  if (
    !supports(usesThreshold ? SCROLL_TIMELINE_SUPPORTS : '(container-type: scroll-state)') ||
    !isScrollStateCSSGenerated(configIndex) ||
    (usesThreshold && !getContainerQueryFeatures().style) ||
    (params.direction && !getContainerQueryFeatures().scrolled)
  ) {
    return false;
  }

  const { scroller = 'root' } = params;

  // a scroller object resolves to an ancestor of the source (or the window) when no selector or a closest match does
  if (
    scroller === 'root' ||
    (typeof scroller === 'object' &&
      source.contains(target) &&
      (!scroller.selector || source.closest(scroller.selector)))
  ) {
    return true;
  }

  const resolved = resolveScroller(scroller, source);
  return resolved === window || (resolved as HTMLElement).contains(target);
}

// ----- watchers -----

function setActive(watcher: ScrollStateWatcher, active: boolean) {
  if (watcher.active === active) {
    return;
  }

  watcher.active = active;
  const event = active ? ENTER_EVENT : LEAVE_EVENT;
  [...watcher.listeners].forEach((listener) => listener(event));
}

/**
 * Watches the scroll-state of `scroller`, calling `listener` with an enter event when it becomes active (right away
 * when it already is) and a leave event when it stops being active. Returns the unsubscribe.
 */
function subscribe(
  scroller: Scroller,
  { offset = 0, direction, axis = 'y' }: ScrollStateParams,
  listener: ScrollStateListener,
): () => void {
  const key = `${axis} ${getScrollStateOffsetCss(offset)} ${direction || ''}`;
  let scrollerWatchers = watchers.get(scroller);

  if (!scrollerWatchers) {
    scrollerWatchers = new Map();
    watchers.set(scroller, scrollerWatchers);
  }

  let watcher = scrollerWatchers.get(key);

  if (!watcher) {
    watcher = {
      scroller,
      axis,
      offset,
      direction,
      listeners: new Set(),
      active: false,
      detach: () => {},
    };
    watcher.detach = attachWatcher(watcher);
    scrollerWatchers.set(key, watcher);
  }

  const current = watcher;
  current.listeners.add(listener);

  if (current.active) {
    listener(ENTER_EVENT);
  }

  return () => {
    if (!current.listeners.delete(listener) || current.listeners.size) {
      return;
    }

    scrollerWatchers!.delete(key);
    if (!scrollerWatchers!.size) {
      watchers.delete(scroller);
    }
    current.detach();
  };
}

/**
 * Form 1 uses the browser's scroll timeline where it can, reported by a sentinel animation's phase events, unless the
 * scroller already runs animations, which the sentinel's would replace. Otherwise fizban measures the scroll.
 */
function attachWatcher(watcher: ScrollStateWatcher): () => void {
  const host = getSentinelHost(watcher.scroller);

  if (
    !watcher.direction &&
    supports(SCROLL_TIMELINE_SUPPORTS) &&
    'adoptedStyleSheets' in document &&
    !hasForeignAnimations(host)
  ) {
    return attachSentinel(watcher, host);
  }

  return attachScroll(watcher);
}

// ----- sentinels -----

function getSentinelHost(scroller: Scroller): HTMLElement {
  return scroller === window ? document.documentElement : (scroller as HTMLElement);
}

function hasForeignAnimations(host: HTMLElement): boolean {
  return window
    .getComputedStyle(host)
    .getPropertyValue('animation-name')
    .split(',')
    .some((name) => {
      const trimmed = name.trim();
      return !!trimmed && trimmed !== 'none' && !trimmed.startsWith(SENTINEL_PREFIX);
    });
}

function getSentinelSheet(): CSSStyleSheet {
  sentinelSheet ||= new CSSStyleSheet();

  if (!document.adoptedStyleSheets.includes(sentinelSheet)) {
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sentinelSheet];
  }

  return sentinelSheet;
}

// important, so page-wide resets (e.g. for reduced motion) don't stop the sentinels
function renderSentinels() {
  const bySelector = new Map<string, Sentinel[]>();
  sentinels.forEach((sentinel) => {
    bySelector.set(sentinel.selector, [...(bySelector.get(sentinel.selector) || []), sentinel]);
  });

  const keyframes = [...sentinels.values()].map(
    ({ name }) => `@keyframes ${name} { to { --${name}: 1; } }`,
  );
  const rules = [...bySelector].map(([selector, list]) => {
    const declarations = [
      ['animation-name', list.map(({ name }) => name).join(', ')],
      ['animation-duration', 'auto'],
      ['animation-timing-function', 'linear'],
      ['animation-delay', '0s'],
      ['animation-iteration-count', '1'],
      ['animation-direction', 'normal'],
      ['animation-fill-mode', 'none'],
      ['animation-play-state', 'running'],
      ['animation-timeline', list.map(({ timeline }) => timeline).join(', ')],
      ['animation-range', list.map(({ range }) => range).join(', ')],
    ];
    return `${selector} {\n${declarations.map(([name, value]) => `  ${name}: ${value} !important;`).join('\n')}\n}`;
  });

  getSentinelSheet().replaceSync([...keyframes, ...rules].join('\n'));
}

/**
 * Tier 2: an empty-looking animation on the scroller's scroll timeline, active past the offset. It starts when the
 * scroller passes the offset and ends when it's back (its after phase is unreachable), and a cancel (e.g. the scroller
 * is no longer scrollable) is a leave.
 */
function attachSentinel(watcher: ScrollStateWatcher, host: HTMLElement): () => void {
  const isRoot = host === document.documentElement;
  const axisCss = watcher.axis === 'x' ? 'inline' : 'block';
  let selector = ':root';

  if (!isRoot) {
    let id = host.getAttribute(SENTINEL_ATTRIBUTE);
    if (!id) {
      id = String(++scrollerIdCount);
      host.setAttribute(SENTINEL_ATTRIBUTE, id);
    }
    selector = `[${SENTINEL_ATTRIBUTE}="${id}"]`;
  }

  const name = `${SENTINEL_PREFIX}${sentinelCount++}`;
  sentinels.set(watcher, {
    host,
    selector,
    name,
    timeline: `scroll(${isRoot ? 'root' : 'self'} ${axisCss})`,
    range: getScrollStateRangeCss(getScrollStateOffsetCss(watcher.offset)),
  });
  renderSentinels();

  const controller = new AbortController();
  const onPhase = (event: Event) => {
    const { target, animationName, type } = event as AnimationEvent;
    if (target === host && animationName === name) {
      setActive(watcher, type === 'animationstart');
    }
  };

  SENTINEL_EVENTS.forEach((type) => {
    host.addEventListener(type, onPhase, { passive: true, signal: controller.signal });
  });

  return () => {
    controller.abort();
    sentinels.delete(watcher);

    if (!isRoot && ![...sentinels.values()].some((sentinel) => sentinel.host === host)) {
      host.removeAttribute(SENTINEL_ATTRIBUTE);
    }

    renderSentinels();
  };
}

// ----- fizban -----

/**
 * Tier 3: a fizban scene of 0.01px at the offset per watcher, in one controller per scroller and axis. The controller
 * rounds the position to 0.1px and reports progress 0 at the start, so progress above 0 means past the offset.
 */
function attachScroll(watcher: ScrollStateWatcher): () => void {
  const { scroller, axis } = watcher;
  let axisGroups = scrollGroups.get(scroller);

  if (!axisGroups) {
    axisGroups = new Map();
    scrollGroups.set(scroller, axisGroups);
  }

  let group = axisGroups.get(axis);

  if (!group) {
    group = { watchers: new Set(), scheduled: false };
    axisGroups.set(axis, group);
  }

  const current = group;
  current.watchers.add(watcher);
  scheduleScroll(scroller, axis, current);

  return () => {
    current.watchers.delete(watcher);
    scheduleScroll(scroller, axis, current);
  };
}

// a controller's scenes are set on creation, so it's recreated once the group's watchers change
function scheduleScroll(scroller: Scroller, axis: ScrollStateAxis, group: ScrollGroup) {
  if (group.scheduled) {
    return;
  }

  group.scheduled = true;
  queueMicrotask(() => startScroll(scroller, axis, group));
}

function startScroll(scroller: Scroller, axis: ScrollStateAxis, group: ScrollGroup) {
  group.scheduled = false;
  group.scroll?.destroy();
  group.scroll = undefined;

  if (!group.watchers.size) {
    const axisGroups = scrollGroups.get(scroller)!;
    axisGroups.delete(axis);
    if (!axisGroups.size) {
      scrollGroups.delete(scroller);
    }
    return;
  }

  // fizban resolves the scenes' offsets in place, so each controller gets new ones
  const scenes = [...group.watchers].map((watcher) => ({
    start: watcher.offset,
    duration: 0.01,
    effect: (_: unknown, progress: number, velocity?: number) => {
      if (velocity) {
        watcher.lastDirection = velocity > 0 ? 'end' : 'start';
      }

      setActive(
        watcher,
        progress > 0 && (!watcher.direction || watcher.lastDirection === watcher.direction),
      );
    },
  }));

  // the trigger needs the direction from the velocity, clamped so an elastic overscroll doesn't flip it, and the
  // position unsmoothed so crossing the offset isn't delayed
  const scroll = new Scroll({
    observeViewportResize: true,
    observeContentResize: true,
    ...scrollOptionsGetter(),
    root: getSentinelHost(scroller),
    horizontal: axis === 'x',
    scenes,
    velocityActive: true,
    clampToScrollRange: true,
    observeViewportEntry: false,
    transitionActive: false,
  });
  group.scroll = scroll;
  scroll.start();
}

// ----- handler -----

function addScrollStateHandler(
  source: HTMLElement,
  target: HTMLElement,
  effect: (TimeEffect | StateEffect) & EffectBase,
  params: ScrollStateParams = {},
  { targetController, selectorCondition, animation }: InteractOptions = {},
) {
  const isTransition = isTransitionEffect(effect);
  let handler: ((event: TriggerEvent) => void) | null;
  let effectCleanup: (() => void) | undefined;

  if (isTransition) {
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
      animation,
    );
    handler = timeEffectHandler?.handler ?? null;
    effectCleanup = timeEffectHandler?.cleanup;
  }

  if (!handler) {
    return;
  }

  const once = !isTransition && (effect as TimeEffect).triggerType === 'once';
  let done = false;
  let unsubscribe: (() => void) | undefined;

  const listener = (event: TriggerEvent) => {
    if (done) {
      return;
    }

    handler(event);

    if (once && event.type === SCROLL_STATE_ENTER) {
      done = true;
      unsubscribe?.();
    }
  };

  unsubscribe = subscribe(resolveScroller(params.scroller, source), params, listener);

  // entered while subscribing
  if (done) {
    unsubscribe();
  }

  const cleanup = () => {
    unsubscribe!();
    effectCleanup?.();
  };

  const handlerObj = { source, target, cleanup };
  addHandlerToMap(handlerMap, source, handlerObj);
  addHandlerToMap(handlerMap, target, handlerObj);
}

function removeScrollStateHandler(element: HTMLElement) {
  removeElementFromHandlerMap(handlerMap, element);
}

function reset() {
  supportsCache = new Map();
  containerQueryFeatures = undefined;
}

export default {
  add: addScrollStateHandler,
  remove: removeScrollStateHandler,
  registerOptionsGetter,
  reset,
};
