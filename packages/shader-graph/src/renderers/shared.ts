import { toVector } from '../refs';
import type { UniformBinding } from '../types';

export type RenderValues = Record<string, number | number[]>;

export type ImageSource = TexImageSource;

export type RendererOptions = {
  segments?: number;
};

export type ShaderRenderer = {
  setImage(param: string, source: ImageSource): void;
  render(values?: RenderValues, time?: number): void;
  destroy(): void;
};

export const FULL_SCREEN = new Float32Array([-1, -1, 3, -1, -1, 3]);

export const grid = (segments: number): Float32Array => {
  const n = Math.max(1, Math.round(segments));
  const points: number[] = [];
  const at = (i: number) => (i / n) * 2 - 1;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const [x0, x1, y0, y1] = [at(x), at(x + 1), at(y), at(y + 1)];
      points.push(x0, y0, x1, y0, x0, y1, x1, y0, x1, y1, x0, y1);
    }
  }
  return new Float32Array(points);
};

export const uniformValue = (uniform: UniformBinding, values: RenderValues): number[] => {
  const value = values[uniform.param];
  return value === undefined ? uniform.default : toVector(value, uniform.default.length);
};

export const sourceSize = (source: ImageSource): [number, number] => {
  const s = source as {
    videoWidth?: number;
    videoHeight?: number;
    naturalWidth?: number;
    naturalHeight?: number;
    displayWidth?: number;
    displayHeight?: number;
    width?: number;
    height?: number;
  };
  if (s.videoWidth) {
    return [s.videoWidth, s.videoHeight ?? 0];
  }
  if (s.naturalWidth) {
    return [s.naturalWidth, s.naturalHeight ?? 0];
  }
  if (s.displayWidth) {
    return [s.displayWidth, s.displayHeight ?? 0];
  }
  return [s.width ?? 0, s.height ?? 0];
};

export const clock = () => {
  const start = typeof performance === 'undefined' ? Date.now() : performance.now();
  return () =>
    ((typeof performance === 'undefined' ? Date.now() : performance.now()) - start) / 1000;
};
