import { getCssUnits } from '@wix/motion';
import type { ScrollStateParams } from '../types';

/*
 * What the generated CSS and the runtime of the scrollState trigger share, so the runtime can find the CSS
 * that generate() wrote for a threshold.
 */

type Axis = NonNullable<ScrollStateParams['axis']>;
type ScrollerType = NonNullable<ScrollStateParams['scroller']>;
type Direction = NonNullable<ScrollStateParams['direction']>;

// partial implementations of scroll-driven animations lack animation-range
export const SCROLL_TIMELINE_SUPPORTS =
  '(animation-timeline: scroll()) and (animation-range: 0% 100%)';

// the scroll-state containers of Form 2, named so a nested container can't shadow them
export const ROOT_SCROLL_CONTAINER = '--intrct-root';
export const SCROLLER_SCROLL_CONTAINER = '--intrct-scrl-s';

export function getOffsetCss(offset: ScrollStateParams['offset'] = 0): string {
  return typeof offset === 'number' ? `${offset}px` : `${offset.value}${getCssUnits(offset.unit)}`;
}

export function getAxisCss(axis: Axis): 'block' | 'inline' {
  return axis === 'x' ? 'inline' : 'block';
}

/**
 * The animation range that is active only past the offset. Scroll progress is clamped to [0%, 100%], so the
 * after phase is unreachable: at or below the offset is "before", past it by any amount is "active". If the
 * scroll range shrinks to the offset or below, the animation goes idle.
 */
export function getScrollStateRange(offsetCss: string): string {
  return `calc(${offsetCss} + 0.1px) max(calc(${offsetCss} + 1px), calc(100% + 1px))`;
}

/**
 * The name of a threshold's keyframes, and of the property they set to 1 past the offset.
 * Thresholds of a scroller type, axis and offset share it, since each scroller element sets its own value.
 */
export function getScrollStateName(scroller: ScrollerType, axis: Axis, offsetCss: string): string {
  const offset = offsetCss.replace(/%/g, 'pct').replace(/\./g, '_');
  return `intrct-scrl-${scroller}-${axis}-${offset}`;
}

export function getScrolledQuery(axis: Axis, direction: Direction): string {
  return `scroll-state(scrolled: ${getAxisCss(axis)}-${direction})`;
}
