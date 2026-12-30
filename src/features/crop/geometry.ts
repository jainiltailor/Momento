/** Crop maths, in pixels of the picture as it is shown (after turning). */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type Turn = 0 | 90 | 180 | 270;

/** What the user did to a photo. The rectangle is in fractions of the turned picture. */
export interface PhotoEdit {
  rect: Rect;
  turn: Turn;
}

export const WHOLE: PhotoEdit = { rect: { x: 0, y: 0, w: 1, h: 1 }, turn: 0 };

/** Corners and edges, by compass point. */
export type Handle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';
export const HANDLES: Handle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), Math.max(lo, hi));

export const turnedSize = (w: number, h: number, turn: Turn) =>
  turn % 180 ? { w: h, h: w } : { w, h };

export const isWhole = (e: PhotoEdit) => e.turn === 0 && e.rect.w > 0.9995 && e.rect.h > 0.9995;

/** Slide the crop without leaving the picture. */
export function moveRect(r: Rect, dx: number, dy: number, W: number, H: number): Rect {
  return { ...r, x: clamp(r.x + dx, 0, W - r.w), y: clamp(r.y + dy, 0, H - r.h) };
}

/**
 * Drag a handle to (px, py). The opposite side stays where it is. With an
 * aspect (width / height) the shape is kept; `min` is the smallest side.
 */
export function resizeRect(
  r: Rect,
  handle: Handle,
  px: number,
  py: number,
  W: number,
  H: number,
  aspect: number | null,
  min: number,
): Rect {
  const west = handle.includes('w');
  const north = handle.includes('n');
  const across = west || handle.includes('e');
  const down = north || handle.includes('s');
  const right = r.x + r.w;
  const bottom = r.y + r.h;
  if (!aspect) {
    const least = { w: Math.min(min, r.w), h: Math.min(min, r.h) };
    const x0 = west ? clamp(px, 0, right - least.w) : r.x;
    const x1 = across && !west ? clamp(px, r.x + least.w, W) : right;
    const y0 = north ? clamp(py, 0, bottom - least.h) : r.y;
    const y1 = down && !north ? clamp(py, r.y + least.h, H) : bottom;
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }
  // Room to grow from the side or middle that stays.
  const cx = r.x + r.w / 2;
  const cy = r.y + r.h / 2;
  const roomW = across ? (west ? right : W - r.x) : 2 * Math.min(cx, W - cx);
  const roomH = down ? (north ? bottom : H - r.y) : 2 * Math.min(cy, H - cy);
  const most = Math.min(roomW, roomH * aspect);
  const wantW = west ? right - px : px - r.x;
  const wantH = (north ? bottom - py : py - r.y) * aspect;
  const want = across && down ? Math.max(wantW, wantH) : across ? wantW : wantH;
  const least = Math.min(most, Math.max(min, min * aspect));
  const w = clamp(want, least, most);
  const h = w / aspect;
  return {
    x: across ? (west ? right - w : r.x) : cx - w / 2,
    y: down ? (north ? bottom - h : r.y) : cy - h / 2,
    w,
    h,
  };
}

/** The largest crop of a shape, as near as possible to where the crop is now. */
export function fitAspect(r: Rect, aspect: number, W: number, H: number): Rect {
  const w = Math.min(W, H * aspect);
  const h = w / aspect;
  return {
    x: clamp(r.x + r.w / 2 - w / 2, 0, W - w),
    y: clamp(r.y + r.h / 2 - h / 2, 0, H - h),
    w,
    h,
  };
}

/** Turn the picture a quarter clockwise; the crop stays on the same part of it. */
export function turnEdit(e: PhotoEdit): PhotoEdit {
  const { x, y, w, h } = e.rect;
  return {
    turn: ((e.turn + 90) % 360) as Turn,
    rect: { x: 1 - y - h, y: x, w: h, h: w },
  };
}
