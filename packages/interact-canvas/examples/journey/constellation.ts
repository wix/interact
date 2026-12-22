import type { CanvasEffect } from '../../src';

type Star = { x: number; y: number; depth: number; phase: number };

export const constellation: CanvasEffect<'2d'> = {
  type: '2d',
  setup(context) {
    const stars: Star[] = Array.from({ length: 110 }, (_, index) => ({
      x: Math.abs(Math.sin(index * 12.9898) * 43758.5453) % 1,
      y: Math.abs(Math.sin(index * 78.233) * 12345.6789) % 1,
      depth: 0.2 + (Math.abs(Math.sin(index * 3.7)) % 1) * 0.8,
      phase: index * 1.618,
    }));

    return {
      render({ time = 0, pointerX = 0.5, pointerY = 0.5 }) {
        const { width, height } = context.canvas;
        const unit = Math.min(width, height);
        const sky = context.createLinearGradient(0, 0, 0, height);
        sky.addColorStop(0, '#060818');
        sky.addColorStop(1, '#17213f');
        context.fillStyle = sky;
        context.fillRect(0, 0, width, height);

        const points = stars.map((star) => ({
          x: (star.x + (pointerX - 0.5) * star.depth * 0.12) * width,
          y: (star.y + (pointerY - 0.5) * star.depth * 0.12) * height,
          size: star.depth * unit * 0.008,
          alpha: 0.45 + 0.55 * Math.abs(Math.sin(time * 1.6 + star.phase)),
        }));
        const pointer = { x: pointerX * width, y: pointerY * height };
        const reach = unit * 0.2;

        context.lineWidth = Math.max(1, unit * 0.002);
        points.forEach((a, index) => {
          points.slice(index + 1).forEach((b) => {
            const distance = Math.hypot(a.x - b.x, a.y - b.y);
            const near = Math.hypot((a.x + b.x) / 2 - pointer.x, (a.y + b.y) / 2 - pointer.y);
            if (distance < reach && near < reach * 1.6) {
              context.strokeStyle = `rgba(255, 210, 122, ${(1 - distance / reach) * (1 - near / (reach * 1.6)) * 0.9})`;
              context.beginPath();
              context.moveTo(a.x, a.y);
              context.lineTo(b.x, b.y);
              context.stroke();
            }
          });
        });

        points.forEach((star) => {
          context.fillStyle = `rgba(235, 240, 255, ${star.alpha})`;
          context.beginPath();
          context.arc(star.x, star.y, star.size, 0, Math.PI * 2);
          context.fill();
        });
      },
    };
  },
};
