import type { FaceBox } from '../../features/analysis/faces.ts';
import type { CellCrop } from './recipe.ts';

export interface CropRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

/** The faces' bounding box in source pixels, padded for hair above and chin below. */
export function faceBox(srcW: number, srcH: number, faces: readonly FaceBox[]) {
  const minX = Math.min(...faces.map((f) => f.x)) * srcW;
  const maxX = Math.max(...faces.map((f) => f.x + f.w)) * srcW;
  const minY = Math.min(...faces.map((f) => f.y)) * srcH;
  const maxY = Math.max(...faces.map((f) => f.y + f.h)) * srcH;
  const fh = (faces.reduce((a, f) => a + f.h, 0) / faces.length) * srcH;
  const fw = (faces.reduce((a, f) => a + f.w, 0) / faces.length) * srcW;
  return {
    x0: Math.max(0, minX - fw * 0.25),
    x1: Math.min(srcW, maxX + fw * 0.25),
    // Face boxes stop at the eyebrows and chin: keep the top of the head and the neck.
    y0: Math.max(0, minY - fh * 0.5),
    y1: Math.min(srcH, maxY + fh * 0.35),
  };
}

/**
 * The largest crop of a (srcW x srcH) image with the target aspect ratio
 * (w / h), placed so faces stay in frame with headroom and room for bodies
 * below. Without faces, the crop sits a little above centre (higher for
 * portrait photos), where people's heads usually are.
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
  let sx = (srcW - sw) / 2;
  let sy = (srcH - sh) * (srcH > srcW ? 0.3 : 0.42);
  if (faces && faces.length) {
    const b = faceBox(srcW, srcH, faces);
    const bw = b.x1 - b.x0;
    const bh = b.y1 - b.y0;
    sx = b.x0 + bw / 2 - sw / 2;
    // Spare height goes mostly below the faces (shoulders and bodies), a little above.
    sy = bh <= sh ? b.y0 - (sh - bh) * 0.28 : b.y0;
  }
  sx = Math.min(srcW - sw, Math.max(0, sx));
  sy = Math.min(srcH - sh, Math.max(0, sy));
  return { sx, sy, sw, sh };
}

/**
 * True when even the best crop would cut through a face. Callers then show
 * the whole photo (on a soft background) instead of cropping someone out.
 */
export function cropCutsFaces(
  srcW: number,
  srcH: number,
  aspect: number,
  faces: readonly FaceBox[] | null | undefined,
): boolean {
  if (!faces || faces.length === 0) return false;
  const c = faceAwareCrop(srcW, srcH, aspect, faces);
  const tol = 0.15;
  return faces.some((f) => {
    const x0 = (f.x + f.w * tol) * srcW;
    const x1 = (f.x + f.w * (1 - tol)) * srcW;
    const y0 = (f.y + f.h * tol) * srcH;
    const y1 = (f.y + f.h * (1 - tol)) * srcH;
    return x0 < c.sx || x1 > c.sx + c.sw || y0 < c.sy || y1 > c.sy + c.sh;
  });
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

/** A crop chosen by hand: the largest crop of the aspect, zoomed and centred on `crop`, kept inside the photo. */
export function manualCrop(srcW: number, srcH: number, aspect: number, crop: CellCrop): CropRect {
  let sw = srcW;
  let sh = srcW / aspect;
  if (sh > srcH) {
    sh = srcH;
    sw = srcH * aspect;
  }
  const z = Math.min(5, Math.max(1, crop.zoom));
  sw /= z;
  sh /= z;
  const sx = Math.min(srcW - sw, Math.max(0, crop.x * srcW - sw / 2));
  const sy = Math.min(srcH - sh, Math.max(0, crop.y * srcH - sh / 2));
  return { sx, sy, sw, sh };
}

/** The hand crop that matches what the automatic crop shows, as a starting point. */
export function cropToCellCrop(srcW: number, srcH: number, c: CropRect, zoom = 1): CellCrop {
  return { x: (c.sx + c.sw / 2) / srcW, y: (c.sy + c.sh / 2) / srcH, zoom };
}

/** True when a crop cuts through a face (more than 15% of it is outside). */
export function rectCutsFaces(
  srcW: number,
  srcH: number,
  c: CropRect,
  faces: readonly FaceBox[] | null | undefined,
): boolean {
  if (!faces || faces.length === 0) return false;
  const tol = 0.15;
  return faces.some((f) => {
    const x0 = (f.x + f.w * tol) * srcW;
    const x1 = (f.x + f.w * (1 - tol)) * srcW;
    const y0 = (f.y + f.h * tol) * srcH;
    const y1 = (f.y + f.h * (1 - tol)) * srcH;
    return x0 < c.sx || x1 > c.sx + c.sw || y0 < c.sy || y1 > c.sy + c.sh;
  });
}
