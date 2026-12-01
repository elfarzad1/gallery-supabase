/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface Point2D {
  x: number;
  y: number;
}

/**
 * Maps 2D texture coordinates (u, v in 0..1) to a 4-point perspective quad.
 * Uses bilinear / projective quad interpolation.
 */
export function getPerspectivePoint(
  u: number,
  v: number,
  p0: Point2D, // Top-Left
  p1: Point2D, // Top-Right
  p2: Point2D, // Bottom-Right
  p3: Point2D  // Bottom-Left
): Point2D {
  // Linear interpolation along top edge
  const topX = p0.x + u * (p1.x - p0.x);
  const topY = p0.y + u * (p1.y - p0.y);

  // Linear interpolation along bottom edge
  const botX = p3.x + u * (p2.x - p3.x);
  const botY = p3.y + u * (p2.y - p3.y);

  // Vertical interpolation
  return {
    x: topX + v * (botX - topX),
    y: topY + v * (botY - topY),
  };
}

/**
 * Draws an image warped into a 4-point quadrilateral on a 2D canvas context
 * using grid mesh triangle subdivision.
 */
export function drawPerspectiveImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | HTMLCanvasElement,
  p0: Point2D, // Top-Left
  p1: Point2D, // Top-Right
  p2: Point2D, // Bottom-Right
  p3: Point2D, // Bottom-Left
  gridSize: number = 20
) {
  const imgWidth = img.width || 800;
  const imgHeight = img.height || 600;

  const rows = gridSize;
  const cols = gridSize;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const u0 = c / cols;
      const v0 = r / rows;
      const u1 = (c + 1) / cols;
      const v1 = (r + 1) / rows;

      // Source image texture quad
      const sx0 = u0 * imgWidth;
      const sy0 = v0 * imgHeight;
      const sx1 = u1 * imgWidth;
      const sy1 = v1 * imgHeight;

      // Target canvas perspective quad
      const pt00 = getPerspectivePoint(u0, v0, p0, p1, p2, p3);
      const pt10 = getPerspectivePoint(u1, v0, p0, p1, p2, p3);
      const pt11 = getPerspectivePoint(u1, v1, p0, p1, p2, p3);
      const pt01 = getPerspectivePoint(u0, v1, p0, p1, p2, p3);

      // Triangle 1: (pt00, pt10, pt01)
      drawSubTriangle(
        ctx,
        img,
        sx0, sy0, sx1, sy0, sx0, sy1,
        pt00.x, pt00.y, pt10.x, pt10.y, pt01.x, pt01.y
      );

      // Triangle 2: (pt10, pt11, pt01)
      drawSubTriangle(
        ctx,
        img,
        sx1, sy0, sx1, sy1, sx0, sy1,
        pt10.x, pt10.y, pt11.x, pt11.y, pt01.x, pt01.y
      );
    }
  }
}

/**
 * Helper to draw a single textured triangle using affine matrix transformation.
 */
function drawSubTriangle(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | HTMLCanvasElement,
  sx0: number, sy0: number,
  sx1: number, sy1: number,
  sx2: number, sy2: number,
  dx0: number, dy0: number,
  dx1: number, dy1: number,
  dx2: number, dy2: number
) {
  ctx.save();

  // Compute centroid of destination triangle
  const cX = (dx0 + dx1 + dx2) / 3;
  const cY = (dy0 + dy1 + dy2) / 3;

  // Dilate target vertices slightly (0.7px) outward from centroid to seamlessly eliminate anti-aliasing seam artifacts
  const d0x = dx0 - cX;
  const d0y = dy0 - cY;
  const d1x = dx1 - cX;
  const d1y = dy1 - cY;
  const d2x = dx2 - cX;
  const d2y = dy2 - cY;

  const len0 = Math.hypot(d0x, d0y) || 1;
  const len1 = Math.hypot(d1x, d1y) || 1;
  const len2 = Math.hypot(d2x, d2y) || 1;

  const pad = 0.7;
  const ex0 = dx0 + (d0x / len0) * pad;
  const ey0 = dy0 + (d0y / len0) * pad;
  const ex1 = dx1 + (d1x / len1) * pad;
  const ey1 = dy1 + (d1y / len1) * pad;
  const ex2 = dx2 + (d2x / len2) * pad;
  const ey2 = dy2 + (d2y / len2) * pad;

  // Clip to expanded target triangle
  ctx.beginPath();
  ctx.moveTo(ex0, ey0);
  ctx.lineTo(ex1, ey1);
  ctx.lineTo(ex2, ey2);
  ctx.closePath();
  ctx.clip();

  // Compute affine matrix: transforms (sx, sy) to (dx, dy)
  const denom = sx0 * (sy1 - sy2) - sx1 * sy0 + sx1 * sy2 + sx2 * (sy0 - sy1);
  if (Math.abs(denom) < 0.0001) {
    ctx.restore();
    return;
  }

  const m11 = (dx0 * (sy1 - sy2) - dx1 * sy0 + dx1 * sy2 + dx2 * (sy0 - sy1)) / denom;
  const m12 = (dy0 * (sy1 - sy2) - dy1 * sy0 + dy1 * sy2 + dy2 * (sy0 - sy1)) / denom;
  const m21 = (dx0 * (sx2 - sx1) + dx1 * sx0 - dx1 * sx2 + dx2 * (sx1 - sx0)) / denom;
  const m22 = (dy0 * (sx2 - sx1) + dy1 * sx0 - dy1 * sx2 + dy2 * (sx1 - sx0)) / denom;
  const dx = (dx0 * (sx1 * sy2 - sx2 * sy1) - dx1 * (sx0 * sy2 - sx2 * sy0) + dx2 * (sx0 * sy1 - sx1 * sy0)) / denom;
  const dy = (dy0 * (sx1 * sy2 - sx2 * sy1) - dy1 * (sx0 * sy2 - sx2 * sy0) + dy2 * (sx0 * sy1 - sx1 * sy0)) / denom;

  ctx.transform(m11, m12, m21, m22, dx, dy);
  ctx.drawImage(img, 0, 0);

  ctx.restore();
}
