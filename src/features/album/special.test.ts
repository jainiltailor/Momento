import { describe, expect, it } from 'vitest';
import { buildAlbumRecipes, type AlbumOptions } from './layouts.ts';
import { routePoints } from './special.ts';
import type { PhotoInfo } from '../post/layouts.ts';

const day = 864e5;
const photos = (n: number, gps = true): PhotoInfo[] =>
  Array.from({ length: n }, (_, i) => ({
    id: `p${i}`,
    orientation: i % 2 ? 'portrait' : 'landscape',
    takenAt: 1_700_000_000_000 + Math.floor(i / 4) * day + (i % 4) * 3600e3,
    score: 50 + (i % 9),
    faces: i % 3 === 0 ? 1 : 0,
    // Along the coast of Goa, a little further each day.
    ...(gps
      ? { gps: { lat: 15.3 + Math.floor(i / 4) * 0.05, lon: 73.9 + Math.floor(i / 4) * 0.04 } }
      : {}),
  }));

const opts = (o: Partial<AlbumOptions> = {}): AlbumOptions => ({
  style: 'classic',
  size: 'a4',
  orientation: 'portrait',
  pages: 'auto',
  captions: 'dates',
  theme: 'white',
  title: 'Goa',
  subtitle: '2026',
  chapters: true,
  occasion: 'trip',
  ...o,
});

describe('special album pages', () => {
  it('maps the route between stops in time order, inside the box', () => {
    const r = routePoints(photos(16), 1.2)!;
    expect(r.stops).toBe(4);
    for (const [x, y] of r.points) {
      expect(x).toBeGreaterThanOrEqual(0.05);
      expect(x).toBeLessThanOrEqual(0.95);
      expect(y).toBeGreaterThanOrEqual(0.05);
      expect(y).toBeLessThanOrEqual(0.95);
    }
    // Heading north-east: each stop is to the right of and above the last.
    expect(r.points[1]![0]).toBeGreaterThan(r.points[0]![0]);
    expect(r.points[1]![1]).toBeLessThan(r.points[0]![1]);
    expect(routePoints(photos(16, false), 1)).toBeNull();
  });

  it('adds by the numbers, a map and full-bleed chapter openers', () => {
    const [a] = buildAlbumRecipes(photos(36), opts());
    const titles = a!.pages.map((p) => p.text?.title);
    expect(titles[1]).toBe('By the numbers');
    expect(a!.pages[2]!.map?.stops).toBe(9);
    expect(
      a!.pages.some(
        (p) => p.cells.length === 1 && p.cells[0]!.w === 1 && p.text?.title?.startsWith('Day'),
      ),
    ).toBe(true);
    const nums = a!.pages[1]!.boxes!.map((b) => b.text);
    expect(nums).toContain('36');
    expect(nums).toContain('9');
  });

  it('adds quote pages in long albums and a notes page for weddings', () => {
    const [a] = buildAlbumRecipes(photos(60), opts({ occasion: 'wedding', chapters: false }));
    const quote = a!.pages.filter((p) => p.cells.length === 0 && p.text?.position === 'center');
    expect(quote.length).toBeGreaterThan(0);
    expect(a!.pages.at(-2)!.lines?.count).toBe(12);
    const [none] = buildAlbumRecipes(photos(60), opts({ occasion: 'wedding', extras: false }));
    expect(none!.pages.some((p) => p.lines || p.map)).toBe(false);
  });
});
