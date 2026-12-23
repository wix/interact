type RangedAnimation = Animation & { rangeStart: string; rangeEnd: string };

const KEYFRAMES = 'motion-view-progress';
const HOST_ATTRIBUTE = 'data-motion-view-progress';

const documentsWithSheet = new WeakSet<Document>();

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

function createCSSRangedAnimation(animation: Animation, start: string, end: string) {
  const effect = animation.effect as KeyframeEffect;
  const doc = effect.target!.ownerDocument;
  adoptHostSheet(doc);

  const host = doc.createElement('div');
  host.setAttribute(HOST_ATTRIBUTE, '');
  host.setAttribute('aria-hidden', 'true');
  host.style.setProperty('animation-range-start', start);
  host.style.setProperty('animation-range-end', end);
  (doc.body || doc.documentElement).appendChild(host);

  const [cssAnimation] = host.getAnimations();
  cssAnimation.id = animation.id;
  cssAnimation.timeline = animation.timeline;
  cssAnimation.effect = effect;
  cssAnimation.addEventListener('cancel', () => host.remove(), { once: true });
  if (animation.replaceState === 'persisted') {
    cssAnimation.persist();
  }
  animation.cancel();

  return cssAnimation;
}

export function setViewProgressRanges(animation: Animation, start: string, end: string) {
  try {
    (animation as RangedAnimation).rangeStart = start;
    (animation as RangedAnimation).rangeEnd = end;
    return animation;
  } catch {
    return createCSSRangedAnimation(animation, start, end);
  }
}
