type RangedAnimation = Animation & { rangeStart: string; rangeEnd: string };

const KEYFRAMES = 'motion-view-progress';
const HOST_ATTRIBUTE = 'data-motion-view-progress';

const hosts = new Map<Animation, HTMLElement>();
const documentsWithSheet = new WeakSet<Document>();
const detachObservers = new Map<Document, MutationObserver>();

function rangesRejectViewportUnits(target: Element, timeline: AnimationTimeline) {
  const probe = new Animation(new KeyframeEffect(target, []), timeline) as RangedAnimation;

  try {
    probe.rangeStart = 'cover 1vh';
    return false;
  } catch {
    return true;
  }
}

function releaseHost(animation: Animation) {
  const host = hosts.get(animation);

  if (!host) {
    return;
  }

  host.remove();
  hosts.delete(animation);

  const doc = host.ownerDocument;
  if (![...hosts.values()].some((other) => other.ownerDocument === doc)) {
    detachObservers.get(doc)?.disconnect();
    detachObservers.delete(doc);
  }
}

function cancelDetachedHosts() {
  hosts.forEach((_, animation) => {
    if (!(animation.effect as KeyframeEffect | null)?.target?.isConnected) {
      animation.cancel();
      releaseHost(animation);
    }
  });
}

function observeDetachedTargets(doc: Document) {
  if (detachObservers.has(doc)) {
    return;
  }

  const observer = new (doc.defaultView || window).MutationObserver(cancelDetachedHosts);
  observer.observe(doc, { childList: true, subtree: true });
  detachObservers.set(doc, observer);
}

function adoptHostSheet(doc: Document) {
  if (documentsWithSheet.has(doc)) {
    return;
  }

  const sheet = new (doc.defaultView || window).CSSStyleSheet();
  sheet.replaceSync(
    `@keyframes ${KEYFRAMES} {} [${HOST_ATTRIBUTE}] { position: fixed; top: 0; left: 0; width: 0; height: 0; visibility: hidden; pointer-events: none; animation: ${KEYFRAMES} auto linear both; }`,
  );
  doc.adoptedStyleSheets = [...doc.adoptedStyleSheets, sheet];
  documentsWithSheet.add(doc);
}

export function createViewProgressAnimation(effect: KeyframeEffect, timeline: AnimationTimeline) {
  const target = effect.target!;

  if (!rangesRejectViewportUnits(target, timeline)) {
    return new Animation(effect, timeline);
  }

  const doc = target.ownerDocument;
  adoptHostSheet(doc);

  const host = doc.createElement('div');
  host.setAttribute(HOST_ATTRIBUTE, '');
  host.setAttribute('aria-hidden', 'true');
  (doc.body || doc.documentElement).appendChild(host);

  const [animation] = host.getAnimations();
  animation.effect = effect;
  animation.timeline = timeline;
  animation.addEventListener('cancel', () => releaseHost(animation), { once: true });
  hosts.set(animation, host);
  observeDetachedTargets(doc);

  return animation;
}

export function setViewProgressRanges(animation: Animation, start: string, end: string) {
  const host = hosts.get(animation);

  if (host) {
    host.style.setProperty('animation-range-start', start);
    host.style.setProperty('animation-range-end', end);
  } else {
    (animation as RangedAnimation).rangeStart = start;
    (animation as RangedAnimation).rangeEnd = end;
  }
}
