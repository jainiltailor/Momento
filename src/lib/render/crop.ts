import type { FaceBox } from '../../features/analysis/faces.ts';

export interface CropRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

/**
 * The largest crop of a (srcW x srcH) image with the target aspect ratio
 * (w / h), placed so faces stay in frame with some headroom. Without faces,
 * the crop sits slightly above centre, where subjects usually are.
 */
export function faceAwareCrop(
  srcW: number,
  srcH: number,
  aspect: number,
  faces: readonly FaceBox[] | null | undefined,
): CropRect {
  let sw = srcW;
  let sh = srcW / aspect;
  if (sh > srcH) {
    sh = srcH;
    sw = srcH * aspect;
  }

  let cx = srcW / 2;
  let cy = srcH * 0.45;
  if (faces && faces.length) {
    const minX = Math.min(...faces.map((f) => f.x)) * srcW;
    const maxX = Math.max(...faces.map((f) => f.x + f.w)) * srcW;
    const minY = Math.min(...faces.map((f) => f.y)) * srcH;
    const maxY = Math.max(...faces.map((f) => f.y + f.h)) * srcH;
    cx = (minX + maxX) / 2;
    // Put faces in the upper part of the frame, leaving room for bodies.
    const faceH = maxY - minY;
    cy = (minY + maxY) / 2 + Math.min(sh * 0.12, faceH * 0.6);
    // If the faces don't fit, at least keep them all horizontally.
    if (maxX - minX > sw) cx = (minX + maxX) / 2;
  }

  const sx = Math.min(srcW - sw, Math.max(0, cx - sw / 2));
  const sy = Math.min(srcH - sh, Math.max(0, cy - sh / 2));
  return { sx, sy, sw, sh };
}

/** Faces mapped from source coordinates into a crop, still 0..1. */
export function facesInCrop(faces: readonly FaceBox[], srcW: number, srcH: number, crop: CropRect) {
  return faces
    .map((f) => ({
      ...f,
      x: (f.x * srcW - crop.sx) / crop.sw,
      y: (f.y * srcH - crop.sy) / crop.sh,
      w: (f.w * srcW) / crop.sw,
      h: (f.h * srcH) / crop.sh,
    }))
    .filter((f) => f.x + f.w > 0 && f.x < 1 && f.y + f.h > 0 && f.y < 1);
}
