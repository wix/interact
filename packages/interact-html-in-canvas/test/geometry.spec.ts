import { describe, expect, it } from 'vitest';
import { fillMatrix, type Point, quadMatrix } from '../src/geometry';

const apply = (matrix: DOMMatrixInit, { x, y }: Point) => {
  const m = matrix as Required<DOMMatrixInit>;
  const w = m.m14 * x + m.m24 * y + 1;
  return {
    x: (m.m11 * x + m.m21 * y + m.m41) / w,
    y: (m.m12 * x + m.m22 * y + m.m42) / w,
  };
};

describe('geometry', () => {
  it('fills one box with another', () => {
    expect(fillMatrix({ width: 100, height: 50 }, { width: 200, height: 25 })).toMatchObject({
      a: 2,
      d: 0.5,
      e: 0,
      f: 0,
    });
  });

  it.each([
    ['a parallelogram', [10, 10, 110, 30, 130, 90, 30, 70]],
    ['a quad in perspective', [0, 0, 100, 20, 100, 80, 0, 100]],
  ])('takes the corners of a box to %s', (_name, numbers) => {
    const corners = [0, 2, 4, 6].map((index) => ({
      x: numbers[index],
      y: numbers[index + 1],
    })) as [Point, Point, Point, Point];
    const matrix = quadMatrix({ width: 40, height: 20 }, corners);
    const box = [
      { x: 0, y: 0 },
      { x: 40, y: 0 },
      { x: 40, y: 20 },
      { x: 0, y: 20 },
    ];
    box.forEach((corner, index) => {
      const { x, y } = apply(matrix, corner);
      expect(x).toBeCloseTo(corners[index].x);
      expect(y).toBeCloseTo(corners[index].y);
    });
  });
});
