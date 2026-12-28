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
  getScrollStateOffsetCss,
  getScrollStateRangeCss,
  usesScrollStateThreshold,
  buildContainerQueryProbeRules,
  CONTAINER_QUERY_PROBES,
  CSSRuleToString,
  SCROLL_TIMELINE_SUPPORTS,
  SCROLL_TRIGGER_SUPPORTS,
} from '../core/cssUtils';
import type { ContainerQueryFeature } from '../core/cssUtils';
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
  watcher: ScrollStateWatcher;
  timeline: string;
  range: string;
};

/** A scroller's sentinels by their animation names, styled by one selector and reported by one set of listeners. */
type SentinelHost = {
  selector: string;
  sentinels: Map<string, Sentinel>;
  controller: AbortController;
};

/** A group's fizban controller, measured and ticked apart, so that a batch of them reads before any of them writes. */
type ScrollRunner = {
  measure: () => void;
  tick: () => void;
  destroy: () => void;
};

type ScrollGroup = {
  scroller: Scroller;
  axis: ScrollStateAxis;
  watchers: Set<ScrollStateWatcher>;
  runner?: ScrollRunner;
};

const handlerMap = new WeakMap() as HandlerObjectMap;
const watchers = new Map<Scroller, Map<string, ScrollStateWatcher>>();
const sentinelHosts = new Map<HTMLElement, SentinelHost>();
const scrollGroups = new Map<Scroller, Map<ScrollStateAxis, ScrollGroup>>();
const startingGroups = new Set<ScrollGroup>();
const scrolledRunners = new Set<ScrollRunner>();
let scrollFrame = 0;
let sentinelSheet: CSSStyleSheet | undefined;
let probeSheet: CSSStyleSheet | undefined;
let sentinelRenderQueued = false;
let sentinelCount = 0;
let scrollerIdCount = 0;
let scrollOptionsGetter: () => Partial<scrollConfig> = () => ({});
let supportsCache: Map<string, boolean> = new Map();
let containerQueryFeatures: Partial<Record<ContainerQueryFeature, boolean>> = {};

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

function readContainerQueryProbe(feature: ContainerQueryFeature): string {
  return window
    .getComputedStyle(document.head)
    .getPropertyValue(CONTAINER_QUERY_PROBES[feature])
    .trim();
}

// adopted only for the read, so its rule on the root doesn't override the page's container
function probeContainerQuery(feature: ContainerQueryFeature): boolean {
  if (!('adoptedStyleSheets' in document)) {
    return false;
  }

  probeSheet ||= new CSSStyleSheet();
  probeSheet.replaceSync(
    buildContainerQueryProbeRules(new Set([feature]))
      .map(CSSRuleToString)
      .join('\n'),
  );

  document.adoptedStyleSheets = [...document.adoptedStyleSheets, probeSheet];
  const supported = readContainerQueryProbe(feature) === '1';
  document.adoptedStyleSheets = document.adoptedStyleSheets.filter((sheet) => sheet !== probeSheet);

  return supported;
}

/**
 * Neither style queries on custom properties nor scroll-state's `scrolled` can be detected by `CSS.supports()`, so
 * they're read from the probes generate() writes on `<head>` for the queries it writes, or else from the same probe
 * adopted by the runtime, e.g. where the page's CSS is of another config that doesn't query the feature.
 */
function supportsContainerQuery(feature: ContainerQueryFeature): boolean {
  let supported = containerQueryFeatures[feature];

  if (supported === undefined) {
    const value = readContainerQueryProbe(feature);
    supported = value ? value === '1' : probeContainerQuery(feature);
    containerQueryFeatures[feature] = supported;
  }

  return supported;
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

// the element's nearest ancestor (not itself) of a container name, the one a named container query finds
function getNamedAncestor(element: HTMLElement, containerName: string): HTMLElement | null {
  for (let ancestor = element.parentElement; ancestor; ancestor = ancestor.parentElement) {
    const names = window.getComputedStyle(ancestor).getPropertyValue('container-name').split(/\s+/);
    if (names.includes(containerName)) {
      return ancestor;
    }
  }

  return null;
}

/**
 * The element a scrollState interaction's scroller is: a keyword resolves like fizban's (so `'nearest'` counts
 * `overflow: hidden`), a selector to the source's closest match or else the first match in the document, and a
 * container name alone to the source's nearest ancestor of that name. A selector or container name that matches
 * nothing resolves to `null`, like the CSS it generates, which applies to no scroller (not the page's).
 */
export function resolveScroller(
  scroller: ScrollStateScroller = 'root',
  source: HTMLElement,
): Scroller | null {
  if (typeof scroller === 'string') {
    return normalizeScroller(resolveScrollSource(scroller, source));
  }

  const element = scroller.scrollerSelector
    ? source.closest(scroller.scrollerSelector) || document.querySelector(scroller.scrollerSelector)
    : getNamedAncestor(source, scroller.containerName!);

  return element && normalizeScroller(element);
}

/**
 * The container a state effect's generated query reaches from its target: the root, else the target's nearest
 * ancestor of the scroller's container, by the name the page gives it or else by the selector generate() names it
 * by. Container queries only reach an element's ancestors, so the target must be strictly inside it.
 */
function getQueryContainer(scroller: ScrollStateScroller, target: HTMLElement): HTMLElement | null {
  if (scroller === 'root') {
    return target === document.documentElement ? null : document.documentElement;
  }

  if (typeof scroller !== 'object') {
    return null;
  }

  return scroller.containerName
    ? getNamedAncestor(target, scroller.containerName)
    : (target.parentElement?.closest(scroller.scrollerSelector!) as HTMLElement | null) || null;
}

/**
 * Whether the browser applies the effect's scroll-state by the CSS generate() wrote for it, given that the CSS is on
 * the page and wires the effect (see `getScrollStateWiring`), so attaching it would play it twice:
 * - a time effect needs timeline triggers, which Chromium measures by an RTL scroller's negative `scrollLeft`, so
 *   they never fire on its horizontal axis
 * - a state effect needs the queries it uses, and to be strictly inside the container they reach. Of effects whose
 *   states can leak into each other, a gated state is only driven by CSS where its target can query the winner on
 *   its wrapper, which the probe generate() writes on the target tells (set only where scroll timelines and style
 *   queries are supported). It's read from the target, so whether generate() put the gate on the wrapper isn't
 *   inferred from the runtime's options.
 */
export function canUseNativeScrollStateCSS(
  target: HTMLElement,
  params: ScrollStateParams,
  isStateEffect: boolean,
  gate?: string,
  scroller?: Scroller | null,
): boolean {
  if (!isStateEffect) {
    return supports(SCROLL_TRIGGER_SUPPORTS) && !(scroller && isRtlAxis(scroller, params.axis));
  }

  // the cached checks first, so the reads of the target and its ancestors only run when they can decide
  if (params.direction && !supportsContainerQuery('scrolled')) {
    return false;
  }

  if (usesScrollStateThreshold(params)) {
    if (!gate && (!supports(SCROLL_TIMELINE_SUPPORTS) || !supportsContainerQuery('style'))) {
      return false;
    }
  } else if (!supports('(container-type: scroll-state)') || !supportsContainerQuery('style')) {
    return false;
  }

  if (gate && window.getComputedStyle(target).getPropertyValue(`${gate}-css`).trim() !== '1') {
    return false;
  }

  return !!getQueryContainer(params.scroller || 'root', target);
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
 *
 * A watcher is released a microtask after its last listener, so one that's re-subscribed in the same task (e.g. an
 * effect re-attached when its controller updates on a media change) keeps its state and its sentinel or scene.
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

    queueMicrotask(() => {
      const map = watchers.get(scroller);
      if (current.listeners.size || map?.get(key) !== current) {
        return;
      }

      map.delete(key);
      if (!map.size) {
        watchers.delete(scroller);
      }
      current.detach();
    });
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
    // The document's sentinel sheet can't style a scroller inside a shadow root.
    host.getRootNode() === document &&
    // a host's sentinels hide its other animations (their rule is important), so it's only read for its first
    (sentinelHosts.has(host) || !hasForeignAnimations(host))
  ) {
    return attachSentinel(watcher, host);
  }

  return attachScroll(watcher);
}

// ----- sentinels -----

function getSentinelHost(scroller: Scroller): HTMLElement {
  return scroller === window ? document.documentElement : (scroller as HTMLElement);
}

/** Whether the axis is an RTL scroller's horizontal one, whose `scrollLeft` runs from 0 to negative. */
function isRtlAxis(scroller: Scroller, axis?: ScrollStateAxis): boolean {
  return (
    axis === 'x' &&
    window.getComputedStyle(getSentinelHost(scroller)).getPropertyValue('direction') === 'rtl'
  );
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

/**
 * The sheet is rendered once per task, not per change: a sentinel's state only arrives by its animation events, which
 * are async, and replacing the sheet invalidates the whole document's styles, which the next effect's reads would
 * recalculate.
 */
function scheduleSentinelRender() {
  if (sentinelRenderQueued) {
    return;
  }

  sentinelRenderQueued = true;
  queueMicrotask(renderSentinels);
}

// important, so page-wide resets (e.g. for reduced motion) don't stop the sentinels
function renderSentinels() {
  sentinelRenderQueued = false;
  const keyframes: string[] = [];
  const rules: string[] = [];

  sentinelHosts.forEach(({ selector, sentinels }) => {
    const names = [...sentinels.keys()];
    const list = [...sentinels.values()];
    const declarations = [
      ['animation-name', names.join(', ')],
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

    names.forEach((name) => keyframes.push(`@keyframes ${name} { to { --${name}: 1; } }`));
    rules.push(
      `${selector} {\n${declarations.map(([name, value]) => `  ${name}: ${value} !important;`).join('\n')}\n}`,
    );
  });

  getSentinelSheet().replaceSync([...keyframes, ...rules].join('\n'));
}

// one set of listeners per host, so an animation event bubbling to :root isn't handled once per sentinel
function createSentinelHost(host: HTMLElement, isRoot: boolean): SentinelHost {
  let selector = ':root';

  if (!isRoot) {
    let id = host.getAttribute(SENTINEL_ATTRIBUTE);
    if (!id) {
      id = String(++scrollerIdCount);
      host.setAttribute(SENTINEL_ATTRIBUTE, id);
    }
    selector = `[${SENTINEL_ATTRIBUTE}="${id}"]`;
  }

  const sentinelHost: SentinelHost = {
    selector,
    sentinels: new Map(),
    controller: new AbortController(),
  };
  const onPhase = (event: Event) => {
    const { target, animationName, type } = event as AnimationEvent;
    const sentinel = target === host ? sentinelHost.sentinels.get(animationName) : undefined;
    if (sentinel) {
      setActive(sentinel.watcher, type === 'animationstart');
    }
  };

  SENTINEL_EVENTS.forEach((type) => {
    host.addEventListener(type, onPhase, {
      passive: true,
      signal: sentinelHost.controller.signal,
    });
  });

  return sentinelHost;
}

/**
 * Tier 2: an empty-looking animation on the scroller's scroll timeline, active past the offset. It starts when the
 * scroller passes the offset and ends when it's back (its after phase is unreachable), and a cancel (e.g. the scroller
 * is no longer scrollable) is a leave.
 */
function attachSentinel(watcher: ScrollStateWatcher, host: HTMLElement): () => void {
  const isRoot = host === document.documentElement;
  let sentinelHost = sentinelHosts.get(host);

  if (!sentinelHost) {
    sentinelHost = createSentinelHost(host, isRoot);
    sentinelHosts.set(host, sentinelHost);
  }

  const current = sentinelHost;
  const name = `${SENTINEL_PREFIX}${sentinelCount++}`;
  current.sentinels.set(name, {
    watcher,
    timeline: `scroll(${isRoot ? 'root' : 'self'} ${watcher.axis === 'x' ? 'inline' : 'block'})`,
    range: getScrollStateRangeCss(getScrollStateOffsetCss(watcher.offset)),
  });
  scheduleSentinelRender();

  return () => {
    current.sentinels.delete(name);

    if (!current.sentinels.size) {
      current.controller.abort();
      sentinelHosts.delete(host);
      if (!isRoot) {
        host.removeAttribute(SENTINEL_ATTRIBUTE);
      }
    }

    scheduleSentinelRender();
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
    group = { scroller, axis, watchers: new Set() };
    axisGroups.set(axis, group);
  }

  const current = group;
  current.watchers.add(watcher);
  scheduleScroll(current);

  return () => {
    current.watchers.delete(watcher);
    scheduleScroll(current);
  };
}

/**
 * A controller's scenes are set on creation, so it's recreated once its group's watchers change. Every group changed
 * in a task starts in one microtask, still before the page renders, so the groups are measured once per batch and
 * together, not each between the writes of the effects added around it.
 */
function scheduleScroll(group: ScrollGroup) {
  if (!startingGroups.size) {
    queueMicrotask(startScrolls);
  }

  startingGroups.add(group);
}

// every controller is measured before any is ticked, since a tick's enter or leave writes to the page
function startScrolls() {
  const groups = [...startingGroups];
  startingGroups.clear();

  const runners = groups.flatMap((group) => {
    group.runner?.destroy();
    group.runner = undefined;

    if (!group.watchers.size) {
      const axisGroups = scrollGroups.get(group.scroller);
      if (axisGroups?.get(group.axis) === group) {
        axisGroups.delete(group.axis);
        if (!axisGroups.size) {
          scrollGroups.delete(group.scroller);
        }
      }
      return [];
    }

    group.runner = createScrollRunner(group);
    return [group.runner];
  });

  runners.forEach((runner) => runner.tick());
}

/**
 * The scrolled controllers share one frame, so that one's enter or leave doesn't force the layout the next one reads:
 * each controller's own frame would read its scroller after the previous frame's writes.
 */
function requestScrollFrame(runner: ScrollRunner) {
  scrolledRunners.add(runner);
  scrollFrame ||= window.requestAnimationFrame(runScrollFrame);
}

function runScrollFrame() {
  scrollFrame = 0;
  const runners = [...scrolledRunners];
  scrolledRunners.clear();

  runners.forEach((runner) => runner.measure());
  runners.forEach((runner) => runner.tick());
}

/**
 * A group's controller, measured on creation. Its scroll listener and frame are the runtime's, not fizban's, so its
 * reads and writes join the other groups', and a destroyed controller has no frame left to tick it.
 */
function createScrollRunner(group: ScrollGroup): ScrollRunner {
  const { scroller, axis, watchers } = group;
  // fizban resolves the scenes' offsets in place, so each controller gets new ones
  const scenes = [...watchers].map((watcher) => ({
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

  const host = getSentinelHost(scroller);
  const horizontal = axis === 'x';
  const metrics =
    scroller === window ? document.scrollingElement || document.documentElement : host;
  // the logical position, like the CSS tiers' `inline` axis
  const sign = isRtlAxis(scroller, axis) ? -1 : 1;
  const getMaxScroll = () =>
    horizontal
      ? metrics.scrollWidth - metrics.clientWidth
      : metrics.scrollHeight - metrics.clientHeight;
  const maxScroll = getMaxScroll();
  // fizban resolves a percentage offset against the range it measured, which a scroller's content can outgrow
  // unobserved (it only observes the first child), so the controller is recreated once the range has changed
  const hasRangeOffset = [...watchers].some(
    ({ offset }) => typeof offset === 'object' && offset.unit === 'percentage',
  );

  // clamped, so an elastic overscroll doesn't flip the direction, to the live range: fizban's own clamp is to the
  // range it measured, which misses content added to an element scroller
  const getPosition = () => {
    const raw = horizontal
      ? scroller === window
        ? window.scrollX
        : host.scrollLeft
      : scroller === window
        ? window.scrollY
        : host.scrollTop;
    const max = getMaxScroll();

    if (hasRangeOffset && max !== maxScroll) {
      scheduleScroll(group);
    }

    return Math.max(0, Math.min(raw * sign, max));
  };

  // only the options that make sense for a scroller's position are taken from the defaults viewProgress shares,
  // e.g. not its `contentRoot`, nor its `velocityMax`, since only the velocity's sign is used, and a larger max would
  // round a small move's velocity to 0
  const { observeViewportResize = true, observeContentResize = true } = scrollOptionsGetter();

  // the trigger needs the direction from the velocity, and the position unsmoothed (fizban's default) so crossing the
  // offset isn't delayed. No scene has a `viewSource`, so viewport entry is off, sparing an unused IntersectionObserver
  const scroll = new Scroll({
    observeViewportResize,
    observeContentResize,
    root: host,
    horizontal,
    scenes,
    velocityActive: true,
    observeViewportEntry: false,
  });
  // start() would also listen to the scroll and read the raw position: the controller starts from the logical one
  scroll.setupEffect();
  const p = getPosition();
  Object.assign(scroll.progress, { p, prevP: p, vp: 0 });

  const runner: ScrollRunner = {
    measure: () => {
      scroll.progress.p = getPosition();
    },
    tick: () => scroll.tick(),
    destroy: () => {
      scroller.removeEventListener('scroll', onScroll);
      scrolledRunners.delete(runner);
      scroll.destroy();
    },
  };
  const onScroll = () => requestScrollFrame(runner);
  scroller.addEventListener('scroll', onScroll, { passive: true });

  return runner;
}

// ----- handler -----

function addScrollStateHandler(
  source: HTMLElement,
  target: HTMLElement,
  effect: (TimeEffect | StateEffect) & EffectBase,
  params: ScrollStateParams = {},
  { targetController, selectorCondition, animation, scrollStateScroller }: InteractOptions = {},
) {
  const scroller = scrollStateScroller || resolveScroller(params.scroller, source);

  // resolved first, so nothing is prepared for an effect whose scroller isn't on the page
  if (!scroller) {
    return;
  }

  const isTransition = isTransitionEffect(effect);
  let handler: ((event: TriggerEvent) => void) | null;
  let effectCleanup: (() => void) | undefined;

  if (isTransition) {
    handler = createTransitionHandler(
      target,
      targetController!,
      effect as StateEffect & EffectBase & { effectId: string },
      undefined,
      ENTER_LEAVE,
    );
  } else {
    const timeEffectHandler = createTimeEffectHandler(
      target,
      effect as TimeEffect & EffectBase,
      undefined,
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
  // a toggled state is the effect's own, so it's removed with it, e.g. before another effect replaces it
  const ownsState = isTransition && ((effect as StateEffect).stateAction ?? 'toggle') === 'toggle';
  let done = false;
  let entered = false;
  let unsubscribe: (() => void) | undefined;

  const listener = (event: TriggerEvent) => {
    if (done) {
      return;
    }

    // Gate the enter here, not in the shared handlers: a rejected enter must not consume
    // `once`, and an accepted one needs its leave even if the selector no longer matches.
    const isEnter = event.type === SCROLL_STATE_ENTER;
    if (isEnter) {
      if (selectorCondition && !target.matches(selectorCondition)) return;
    } else if (!entered) {
      return;
    }

    entered = isEnter;
    handler(event);

    if (once && isEnter) {
      done = true;
      unsubscribe?.();
    }
  };

  unsubscribe = subscribe(scroller, params, listener);

  // entered while subscribing
  if (done) {
    unsubscribe();
  }

  const cleanup = () => {
    unsubscribe!();
    effectCleanup?.();

    if (ownsState && entered) {
      handler(LEAVE_EVENT);
    }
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
  containerQueryFeatures = {};
}

export default {
  add: addScrollStateHandler,
  remove: removeScrollStateHandler,
  registerOptionsGetter,
  reset,
};
