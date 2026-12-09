import type { LengthPercentage, RangeOffset } from '@wix/motion';

export type { LengthPercentage, RangeOffset };

export type PointerMoveAxis = 'x' | 'y';

export type ScrollDirection = 'end' | 'start';
export type ScrollStateAxis = 'y' | 'x';
export type ScrollStateScroller = 'root' | 'self' | 'nearest';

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
  /** A touch tap on an already-entered source leaves it, and a tap on a left source enters it again */
  toggleOnTouchTap?: boolean;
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
