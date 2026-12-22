type RangedAnimation = Animation & { rangeStart: string; rangeEnd: string };
type Ranges = { start: string; end: string };
type Size = { width: number; height: number };
type ViewportProbe = {
  container: HTMLElement;
  observer: ResizeObserver;
  sizes: Map<string, Size>;
  ranges: Map<RangedAnimation, Ranges>;
};

const VIEWPORT_KINDS = ['', 's', 'l', 'd'];
const VIEWPORT_LENGTH = /(-?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)([sld]?)v(w|h|i|b|min|max)\b/gi;

const probes = new Map<Document, ViewportProbe>();

function hasViewportLengths(range: string) {
  return range.search(VIEWPORT_LENGTH) !== -1;
}

function resolveViewportLengths(range: string, sizes: Map<string, Size>) {
  return range.replace(VIEWPORT_LENGTH, (_, value: string, kind: string, axis: string) => {
    const { width, height } = sizes.get(kind.toLowerCase())!;
    const lengths: Record<string, number> = {
      w: width,
      i: width,
      h: height,
      b: height,
      min: Math.min(width, height),
      max: Math.max(width, height),
    };

    return `${(parseFloat(value) * lengths[axis.toLowerCase()]) / 100}px`;
  });
}

function writeRanges(animation: RangedAnimation, { start, end }: Ranges) {
  animation.rangeStart = start;
  animation.rangeEnd = end;
}

function removeProbe(doc: Document, probe: ViewportProbe) {
  probe.observer.disconnect();
  probe.container.remove();
  probes.delete(doc);
}

function untrack(doc: Document, animation: RangedAnimation) {
  const probe = probes.get(doc);

  if (probe?.ranges.delete(animation) && !probe.ranges.size) {
    removeProbe(doc, probe);
  }
}

function writeProbeRanges(doc: Document, probe: ViewportProbe) {
  probe.ranges.forEach((ranges, animation) => {
    if ((animation.effect as KeyframeEffect | null)?.target?.isConnected) {
      writeRanges(animation, {
        start: resolveViewportLengths(ranges.start, probe.sizes),
        end: resolveViewportLengths(ranges.end, probe.sizes),
      });
    } else {
      probe.ranges.delete(animation);
    }
  });

  if (!probe.ranges.size) {
    removeProbe(doc, probe);
  }
}

function createProbe(doc: Document): ViewportProbe {
  const container = doc.createElement('div');
  container.setAttribute('aria-hidden', 'true');
  container.style.cssText =
    'position:fixed;top:0;left:0;width:0;height:0;overflow:hidden;visibility:hidden;pointer-events:none';

  const boxes = VIEWPORT_KINDS.map((kind) => {
    const box = doc.createElement('div');
    box.style.cssText = `position:absolute;top:0;left:0;width:100${kind}vw;height:100${kind}vh`;
    container.appendChild(box);
    return box;
  });

  const probe: ViewportProbe = {
    container,
    sizes: new Map(),
    ranges: new Map(),
    observer: new (doc.defaultView || window).ResizeObserver((entries) => {
      entries.forEach(({ target, contentRect }) => {
        probe.sizes.set(VIEWPORT_KINDS[boxes.indexOf(target as HTMLDivElement)], {
          width: contentRect.width,
          height: contentRect.height,
        });
      });

      if (probe.sizes.size === VIEWPORT_KINDS.length) {
        writeProbeRanges(doc, probe);
      }
    }),
  };

  boxes.forEach((box) => probe.observer.observe(box));
  (doc.body || doc.documentElement).appendChild(container);

  return probe;
}

function trackViewportRanges(animation: RangedAnimation, ranges: Ranges, doc: Document) {
  const probe = probes.get(doc) || createProbe(doc);
  probes.set(doc, probe);
  probe.ranges.set(animation, ranges);
  animation.addEventListener('cancel', () => untrack(doc, animation), { once: true });

  if (probe.sizes.size === VIEWPORT_KINDS.length) {
    writeProbeRanges(doc, probe);
  }
}

export function setViewProgressRanges(animation: Animation, start: string, end: string) {
  const rangedAnimation = animation as RangedAnimation;
  const ranges = { start, end };

  try {
    writeRanges(rangedAnimation, ranges);
  } catch (error) {
    const target = (animation.effect as KeyframeEffect | null)?.target;

    if ((error as Error)?.name !== 'TypeError' || !target || !hasViewportLengths(start + end)) {
      throw error;
    }

    trackViewportRanges(rangedAnimation, ranges, target.ownerDocument);
  }
}
