export type CssAnimationData = ReturnType<
  (typeof import('@wix/motion'))['getCSSAnimation']
>[number];

export type CustomEffectLogEntry = {
  elementId: string | null;
  tagName: string | null;
  progress: number | null;
};

export type RangeTargetId = 'viewport-range-target' | 'percentage-range-target';

export type RangeTargetState = {
  top: number;
  opacity: number;
  animation: 'css' | 'native';
};
