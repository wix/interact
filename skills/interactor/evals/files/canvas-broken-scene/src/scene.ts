import type { CanvasEffect } from '@wix/interact-canvas';

export const aurora: CanvasEffect<'2d'> = {
  type: '2d',
  setup(context) {
    return {
      render({ warp = 0, fade = 1, shimmer = 0, lookX = 0.5, lookY = 0.5 }) {
        const { width, height } = context.canvas;
        context.globalAlpha = 1;
        context.fillStyle = '#05070d';
        context.fillRect(0, 0, width, height);
        context.globalAlpha = fade;
        for (let band = 0; band < 5; band++) {
          const hue = 140 + band * 18 + Math.sin(shimmer + band) * 20;
          context.strokeStyle = `hsla(${hue}, 80%, 60%, 0.5)`;
          context.lineWidth = height * 0.04;
          context.beginPath();
          for (let x = 0; x <= width; x += 8) {
            const wave = Math.sin(x * 0.004 + band + shimmer) * height * 0.08 * (1 + warp * 3);
            const y = height * (0.2 + band * 0.08) + wave + (lookY - 0.5) * height * 0.1;
            const shifted = x + (lookX - 0.5) * width * 0.1;
            if (x === 0) {
              context.moveTo(shifted, y);
            } else {
              context.lineTo(shifted, y);
            }
          }
          context.stroke();
        }
      },
    };
  },
};
