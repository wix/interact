import type { HtmlCanvasEffect } from '../types';

/** Values: `blur` (CSS px), `brightness`, `saturate`, `hue` (degrees), `opacity`. */
export const filter: HtmlCanvasEffect<'2d'> = {
  type: '2d',
  setup(context, html) {
    return {
      render({ blur = 0, brightness = 1, saturate = 1, hue = 0, opacity = 1 }) {
        context.filter = [
          `blur(${Math.max(0, blur) * html.size().scale}px)`,
          `brightness(${brightness})`,
          `saturate(${saturate})`,
          `hue-rotate(${hue}deg)`,
        ].join(' ');
        context.globalAlpha = Math.min(1, Math.max(0, opacity));
        html.draw();
      },
    };
  },
};
