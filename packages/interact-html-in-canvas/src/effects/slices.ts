import { IDENTITY } from '../geometry';
import type { HtmlCanvasEffect } from '../types';

/** Values: `progress` (0: whole, 1: gone), `count` (number of strips, default 8). */
export const slices: HtmlCanvasEffect<'2d'> = {
  type: '2d',
  setup(_context, html) {
    return {
      render({ progress = 0, count = 8 }) {
        const { width, height, scale } = html.size();
        const strips = Math.max(1, Math.round(count));
        // On whole grid pixels, so that the strips meet without seams.
        const edge = (index: number) => Math.round((index / strips) * height);
        for (let index = 0; index < strips; index++) {
          const top = edge(index);
          const size = edge(index + 1) - top;
          if (size > 0) {
            html.draw(
              0,
              top / scale,
              width / scale,
              size / scale,
              progress * width * (index % 2 ? 1 : -1),
              top,
              width,
              size,
            );
          }
        }
      },
      geometry: ({ progress = 0 }) => (progress === 0 ? IDENTITY : null),
    };
  },
};
