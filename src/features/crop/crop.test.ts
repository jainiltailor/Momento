import { describe, expect, it } from 'vitest';
import { useMedia } from '../media/store.ts';
import { pictureKey } from '../media/changed.ts';
import type { MediaItem } from '../media/types.ts';
import { croppedSize } from './apply.ts';
import {
  fitAspect,
  HANDLES,
  isWhole,
  moveRect,
  resizeRect,
  turnEdit,
  WHOLE,
  type PhotoEdit,
  type Rect,
} from './geometry.ts';

const W = 4000;
const H = 3000;
const inside = (r: Rect) => {
  expect(r.x).toBeGreaterThanOrEqual(-1e-6);
  expect(r.y).toBeGreaterThanOrEqual(-1e-6);
  expect(r.x + r.w).toBeLessThanOrEqual(W + 1e-6);
  expect(r.y + r.h).toBeLessThanOrEqual(H + 1e-6);
};

describe('crop box', () => {
  const start = { x: 1000, y: 800, w: 1200, h: 900 };
  it('drags one corner and leaves the opposite one', () => {
    const r = resizeRect(start, 'nw', 500, 400, W, H, null, 200);
    expect(r).toEqual({ x: 500, y: 400, w: 1700, h: 1300 });
    expect(resizeRect(start, 'e', 9999, 0, W, H, null, 200)).toEqual({ ...start, w: 3000 });
  });
  it('stays in the picture, over its smallest size and in shape, however it is dragged', () => {
    for (const aspect of [null, 1, 0.5625, 16 / 9])
      for (const handle of HANDLES)
        for (const [px, py] of [
          [-900, -900],
          [9999, 9999],
          [1600, 1250],
          [0, 3000],
        ] as const) {
          const from = aspect ? fitAspect(start, aspect, W, H) : start;
          const small = { ...from, w: from.w / 2, h: from.h / 2 };
          const r = resizeRect(small, handle, px, py, W, H, aspect, 240);
          inside(r);
          expect(Math.min(r.w, r.h)).toBeGreaterThanOrEqual(239.9);
          if (aspect) expect(r.w / r.h).toBeCloseTo(aspect, 5);
        }
  });
  it('moves up to the edge', () => {
    expect(moveRect(start, -5000, 5000, W, H)).toEqual({ ...start, x: 0, y: 2100 });
  });
  it('comes back to the start after four turns', () => {
    const e: PhotoEdit = { turn: 0, rect: { x: 0.1, y: 0.2, w: 0.5, h: 0.25 } };
    const once = turnEdit(e);
    expect(once.turn).toBe(90);
    expect(once.rect.x).toBeCloseTo(0.55);
    expect(once.rect.y).toBeCloseTo(0.1);
    const back = turnEdit(turnEdit(turnEdit(once)));
    expect(back.turn).toBe(0);
    expect(back.rect.x).toBeCloseTo(0.1);
    expect(back.rect.y).toBeCloseTo(0.2);
    expect(isWhole(WHOLE)).toBe(true);
    expect(isWhole(e)).toBe(false);
  });
  it('says the real size, within what an iPhone can draw', () => {
    const half = { turn: 90 as const, rect: { x: 0, y: 0, w: 1, h: 0.5 } };
    expect(croppedSize(4000, 3000, half)).toMatchObject({ w: 3000, h: 2000 });
    const big = croppedSize(8064, 6048, WHOLE);
    expect(big.w * big.h).toBeLessThanOrEqual(16_700_000);
  });
});

describe('a cropped photo in the library', () => {
  it('changes shape and key, and goes back', () => {
    const blob = new Blob(['a']);
    const item = { id: 'x', kind: 'image', status: 'ready', blob, width: 400, height: 300 };
    useMedia.setState({ items: [item as MediaItem] });
    const get = () => useMedia.getState().items[0]!;
    URL.createObjectURL ??= () => 'blob:x';
    const thumb = new Blob(['t']);
    const small = { blob: new Blob(['b']), width: 100, height: 200, thumb };
    const edit = { turn: 0 as const, rect: { x: 0, y: 0, w: 0.25, h: 0.67 } };
    useMedia.getState().setPicture('x', { ...small, edit });
    expect(get()).toMatchObject({ width: 100, orientation: 'portrait', uncropped: { width: 400 } });
    expect(pictureKey(get())).toBe('x~1');
    useMedia.getState().setPicture('x', { ...small, edit });
    expect(get().uncropped!.blob).toBe(blob);
    useMedia.getState().setPicture('x', { ...get().uncropped!, thumb });
    expect(get()).toMatchObject({ width: 400, orientation: 'landscape', blob });
    expect(get().uncropped).toBeUndefined();
    expect(get().edit).toBeUndefined();
    expect(pictureKey(get())).toBe('x~3');
    useMedia.setState({ items: [] });
  });
});
