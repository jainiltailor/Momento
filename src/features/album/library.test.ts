import { describe, expect, it } from 'vitest';
import { LAYOUTS, layoutsFor, type Rect } from './library.ts';
import { buildAlbumRecipes } from './layouts.ts';
import type { PhotoInfo } from '../post/layouts.ts';

const overlap = (a: Rect, b: Rect) =>
  a[0] < b[0] + b[2] - 1e-6 &&
  b[0] < a[0] + a[2] - 1e-6 &&
  a[1] < b[1] + b[3] - 1e-6 &&
  b[1] < a[1] + a[3] - 1e-6;

describe('album layout library', () => {
  it('has over 100 layouts for 1 to 9 photos', () => {
    expect(LAYOUTS.length).toBeGreaterThanOrEqual(100);
    for (let n = 1; n <= 9; n += 1) expect(LAYOUTS.some((l) => l.slots.length === n)).toBe(true);
    expect(new Set(LAYOUTS.map((l) => l.id)).size).toBe(LAYOUTS.length);
  });

  it('keeps every photo on the page, and grids, heroes, strips and mosaics never overlap', () => {
    for (const l of LAYOUTS) {
      if (l.family === 'scrapbook') continue;
      for (const r of l.slots as Rect[]) {
        expect(r[0]).toBeGreaterThanOrEqual(-1e-6);
        expect(r[1]).toBeGreaterThanOrEqual(-1e-6);
        expect(r[0] + r[2]).toBeLessThanOrEqual(1 + 1e-6);
        expect(r[1] + r[3]).toBeLessThanOrEqual(1 + 1e-6);
      }
      if (l.family === 'magazine') continue;
      const rs = l.slots as Rect[];
      for (let i = 0; i < rs.length; i += 1)
        for (let j = i + 1; j < rs.length; j += 1)
          expect(overlap(rs[i]!, rs[j]!), l.id).toBe(false);
    }
  });

  it('gives every style several choices for busy pages', () => {
    expect(layoutsFor('classic', 6).length).toBeGreaterThanOrEqual(6);
    expect(layoutsFor('magazine', 9).length).toBeGreaterThanOrEqual(4);
    expect(layoutsFor('collage', 7).length).toBeGreaterThanOrEqual(2);
  });

  it('builds rich albums with up to 9 photos a page, varied layouts and no layout twice in a row', () => {
    const photos: PhotoInfo[] = Array.from({ length: 60 }, (_, i) => ({
      id: `p${i}`,
      orientation: i % 3 ? 'portrait' : 'landscape',
      takenAt: 1_700_000_000_000 + i * 60_000,
      score: 50 + (i % 17),
    }));
    const [, , rich] = buildAlbumRecipes(photos, {
      style: 'magazine',
      size: 'a4',
      orientation: 'portrait',
      pages: 'auto',
      captions: 'none',
      theme: 'white',
      title: 'Goa',
      subtitle: '',
    });
    const counts = rich!.pages.map((p) => p.cells.length);
    expect(Math.max(...counts)).toBeGreaterThanOrEqual(6);
    const shapes = rich!.pages.map((p) => JSON.stringify(p.cells.map((c) => [c.x, c.y, c.w, c.h])));
    for (let i = 1; i < shapes.length; i += 1)
      if (rich!.pages[i]!.cells.length > 1) expect(shapes[i]).not.toBe(shapes[i - 1]);
  });
});
