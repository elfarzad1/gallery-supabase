/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Point2D } from '../types';

/**
 * Computes the 3D CSS transform matrix3d to warp a rectangle of size (width, height)
 * into an arbitrary quadrilateral defined by four points: p0, p1, p2, p3.
 *
 * Points correspond to corners:
 * - p0: Top-Left (0, 0)
 * - p1: Top-Right (width, 0)
 * - p2: Bottom-Right (width, height)
 * - p3: Bottom-Left (0, height)
 *
 * @param width Source rectangle width
 * @param height Source rectangle height
 * @param p0 Target Top-Left point
 * @param p1 Target Top-Right point
 * @param p2 Target Bottom-Right point
 * @param p3 Target Bottom-Left point
 * @returns CSS transform string "matrix3d(...)"
 */
export function getPerspectiveTransformMatrix(
  width: number,
  height: number,
  p0: Point2D,
  p1: Point2D,
  p2: Point2D,
  p3: Point2D
): string {
  const x0 = p0.x;
  const y0 = p0.y;
  const x1 = p1.x;
  const y1 = p1.y;
  const x2 = p2.x;
  const y2 = p2.y;
  const x3 = p3.x;
  const y3 = p3.y;

  const dx1 = x1 - x2;
  const dx2 = x3 - x2;
  const dx3 = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2;
  const dy2 = y3 - y2;
  const dy3 = y0 - y1 + y2 - y3;

  let a, b, c, d, e, f, g, h;

  // Check if it's an affine map (parallelogram)
  if (Math.abs(dx3) < 1e-5 && Math.abs(dy3) < 1e-5) {
    a = x1 - x0;
    b = x3 - x0;
    c = x0;
    d = y1 - y0;
    e = y3 - y0;
    f = y0;
    g = 0;
    h = 0;
  } else {
    const den = dx1 * dy2 - dx2 * dy1;
    if (Math.abs(den) < 1e-5) {
      // Degenerate case fallback
      a = x1 - x0;
      b = x3 - x0;
      c = x0;
      d = y1 - y0;
      e = y3 - y0;
      f = y0;
      g = 0;
      h = 0;
    } else {
      g = (dx3 * dy2 - dx2 * dy3) / den;
      h = (dx1 * dy3 - dx3 * dy1) / den;
      a = x1 - x0 + g * x1;
      b = x3 - x0 + h * x3;
      c = x0;
      d = y1 - y0 + g * y1;
      e = y3 - y0 + h * y3;
      f = y0;
    }
  }

  // Normalize mapping from [0, 1] to [0, width] and [0, height]
  const A = a / width;
  const B = b / height;
  const C = c;
  const D = d / width;
  const E = e / height;
  const F = f;
  const G = g / width;
  const H = h / height;

  // matrix3d elements in column-major order:
  // [ m00, m01, m02, m03, m10, m11, m12, m13, m20, m21, m22, m23, m30, m31, m32, m33 ]
  // Where our mapping maps (x, y) to:
  // X = (A*x + B*y + C) / (G*x + H*y + 1)
  // Y = (D*x + E*y + F) / (G*x + H*y + 1)
  //
  // In homogeneous coordinates:
  // [ A  B  0  C ] [ x ]
  // [ D  E  0  F ] [ y ]
  // [ 0  0  1  0 ] [ 0 ]
  // [ G  H  0  1 ] [ 1 ]
  //
  // Column major array:
  // A, D, 0, G,
  // B, E, 0, H,
  // 0, 0, 1, 0,
  // C, F, 0, 1
  return `matrix3d(${A}, ${D}, 0, ${G}, ${B}, ${E}, 0, ${H}, 0, 0, 1, 0, ${C}, ${F}, 0, 1)`;
}

/**
 * Computes distance between two 2D points
 */
export function getDistance(p1: Point2D, p2: Point2D): number {
  return Math.sqrt((p1.x - p2.x) ** 2 + (p1.y - p2.y) ** 2);
}

/**
 * Checks if a point is inside a polygon (ray casting algorithm)
 */
export function isPointInPolygon(point: Point2D, polygon: Point2D[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x, yi = polygon[i].y;
    const xj = polygon[j].x, yj = polygon[j].y;

    const intersect = ((yi > point.y) !== (yj > point.y))
        && (point.x < (xj - xi) * (point.y - yi) / (yj - yi) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}
