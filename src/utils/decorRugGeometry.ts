import { Point2D } from './perspectiveWarp';

export type DecorQuad = { p0: Point2D; p1: Point2D; p2: Point2D; p3: Point2D };

export function getDecorRugPlacement(
  quad: DecorQuad,
  imageWidth: number,
  imageHeight: number,
): { quad: DecorQuad; imageRotation: number } {
  const width = imageWidth > 0 ? imageWidth : 1;
  const height = imageHeight > 0 ? imageHeight : 1;
  const imageRotation = width > height ? 90 : 0;
  return { imageRotation, quad };
}
