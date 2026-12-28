import type { LengthPercentage, RangeOffset } from '@wix/motion';

export type { LengthPercentage, RangeOffset };

export type Axis = 'x' | 'y';
export type PointerMoveAxis = Axis;
export type ScrollStateAxis = Axis;

export type ScrollDirection = 'end' | 'start';
/**
 * A scroller given by a selector of its element from the document (`scrollerSelector`), by the name of a container
 * the page already sets on it (`containerName`), or both.
 */
export type ScrollStateScrollerContainer =
  | { scrollerSelector: string; containerName?: string }
  | { scrollerSelector?: string; containerName: string };
export type ScrollStateScroller = 'root' | 'self' | 'nearest' | ScrollStateScrollerContainer;

export type TriggerType =
  | 'hover'
  | 'click'
  | 'viewEnter'
  | 'animationEnd'
  | 'viewProgress'
  | 'pointerMove'
  | 'activate'
  | 'interest'
  | 'scrollState';

export type EventTriggerKind = 'toggle' | 'enterLeave';
export type EventTriggerConfigToggle = readonly string[] | string[];
export type EventTriggerConfigEnterLeave = {
  enter?: readonly string[];
  leave?: readonly string[];
};

export type EventTriggerConfig = string | EventTriggerConfigToggle | EventTriggerConfigEnterLeave;

export type EventTriggerParams = {
  eventConfig: EventTriggerConfig;
};

export type ViewEnterParams = {
  threshold?: number;
  inset?: string;
  useSafeViewEnter?: boolean;
};

export type PointerMoveParams = {
  hitArea?: 'root' | 'self';
  axis?: PointerMoveAxis;
};

export type AnimationEndParams = {
  effectId: string;
};

export type ScrollStateParams = {
  /** A number is pixels */
  offset?: number | LengthPercentage;
  direction?: ScrollDirection;
  axis?: ScrollStateAxis;
  scroller?: ScrollStateScroller;
};

export type TriggerParams =
  | ViewEnterParams
  | PointerMoveParams
  | AnimationEndParams
  | ScrollStateParams;
