export type Size = { width: number; height: number };
export type Point = { x: number; y: number };

/** The HTML where its layout puts it: filling the canvas. */
export const IDENTITY: DOMMatrixInit = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };

/** Stretches a box of one size over a box of another. */
export const fillMatrix = (from: Size, to: Size): DOMMatrixInit => ({
  ...IDENTITY,
  a: to.width / from.width,
  d: to.height / from.height,
});

/**
 * The matrix that takes a box to the four corners where a shader drew it, perspective included.
 * Corners are in CSS px of the canvas: top left, top right, bottom right, bottom left.
 */
export const quadMatrix = (
  { width, height }: Size,
  [topLeft, topRight, bottomRight, bottomLeft]: [Point, Point, Point, Point],
): DOMMatrixInit => {
  // Heckbert's unit square to quad, then the box to the unit square.
  const dx1 = topRight.x - bottomRight.x;
  const dy1 = topRight.y - bottomRight.y;
  const dx2 = bottomLeft.x - bottomRight.x;
  const dy2 = bottomLeft.y - bottomRight.y;
  const sx = topLeft.x - topRight.x + bottomRight.x - bottomLeft.x;
  const sy = topLeft.y - topRight.y + bottomRight.y - bottomLeft.y;
  const determinant = dx1 * dy2 - dx2 * dy1;
  const g = (sx * dy2 - dx2 * sy) / determinant;
  const h = (dx1 * sy - sx * dy1) / determinant;
  return {
    is2D: false,
    m11: (topRight.x - topLeft.x + g * topRight.x) / width,
    m12: (topRight.y - topLeft.y + g * topRight.y) / width,
    m14: g / width,
    m21: (bottomLeft.x - topLeft.x + h * bottomLeft.x) / height,
    m22: (bottomLeft.y - topLeft.y + h * bottomLeft.y) / height,
    m24: h / height,
    m41: topLeft.x,
    m42: topLeft.y,
  };
};
