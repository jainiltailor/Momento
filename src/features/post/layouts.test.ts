import { describe, expect, it } from 'vitest';
import { postSizes } from './questions.ts';
import { buildPostRecipes, photosIn, type PhotoInfo, type PostOptions } from './layouts.ts';

const photos: PhotoInfo[] = [
  { id: 'a', orientation: 'landscape', takenAt: 3, score: 60 },
  { id: 'b', orientation: 'portrait', takenAt: 1, score: 90 },
  { id: 'c', orientation: 'landscape', takenAt: 2, score: 70 },
  { id: 'd', orientation: 'landscape', takenAt: 4, score: 50 },
  { id: 'e', orientation: 'square', takenAt: 5, score: 40 },
];

const opts = (o: Partial<PostOptions> = {}): PostOptions => ({
  format: 'single',
  mood: 'vibrant',
  text: 'titleDate',
  strength: 'light',
  title: "Riya's 21st",
  subtitle: 'Goa · 2026',
  ...o,
});

describe('buildPostRecipes', () => {
  it('always offers three variations', () => {
    for (const format of ['single', 'carousel', 'collage'] as const) {
      expect(buildPostRecipes(photos, opts({ format }))).toHaveLength(3);
    }
    expect(buildPostRecipes([], opts())).toEqual([]);
  });

  it('puts the best photo first in a single post and uses the next best as an alternative', () => {
    const [bleed, framed, alt] = buildPostRecipes(photos, opts());
    expect(photosIn(bleed!)).toEqual(['b']);
    expect(framed!.pages[0]!.margin).toBeGreaterThan(0);
    expect(photosIn(alt!)).toEqual(['c']);
    expect(bleed!.pages[0]!.text).toMatchObject({
      title: "Riya's 21st",
      subtitle: 'Goa · 2026',
      font: 'bold',
    });
  });

  it('falls back to black and white when there is only one photo', () => {
    const [, , mono] = buildPostRecipes(photos.slice(0, 1), opts());
    expect(mono!.pages[0]!.look.mood).toBe('mono');
  });

  it('orders a carousel best first, then by date, with text only on slide 1', () => {
    const [bleed, , editorial] = buildPostRecipes(photos, opts({ format: 'carousel' }));
    expect(photosIn(bleed!)).toEqual(['b', 'c', 'a', 'd', 'e']);
    expect(bleed!.pages.slice(1).every((p) => !p.text)).toBe(true);
    // c, a and d are landscapes: c+a share a slide.
    expect(editorial!.pages.map((p) => p.cells.length)).toEqual([1, 2, 1, 1]);
  });

  it('fills collage cells with every chosen photo once, best photo in the hero cell', () => {
    const [grid, mosaic, polaroid] = buildPostRecipes(
      photos,
      opts({ format: 'collage', text: 'none' }),
    );
    const ids = photosIn(grid!);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toHaveLength(5);
    const hero = mosaic!.pages[0]!.cells.reduce((m, c) => (c.w * c.h > m.w * m.h ? c : m));
    expect(hero.itemId).toBe('b');
    expect(polaroid!.pages[0]!.cells.every((c) => c.frame === 'polaroid')).toBe(true);
    expect(grid!.pages[0]!.text).toBeUndefined();
  });
});

describe('post shapes and long carousels', () => {
  const many = Array.from({ length: 24 }, (_, i) => ({
    id: `p${i}`,
    orientation: (i % 3 === 0 ? 'landscape' : 'portrait') as PhotoInfo['orientation'],
    takenAt: i * 1000,
    score: 50 + i,
  }));

  it('takes up to 20 slides', () => {
    const recipes = buildPostRecipes(many, opts({ format: 'carousel' }));
    expect(recipes[0]!.pages.length).toBe(20);
  });

  it('keeps polaroids on a wide landscape post', () => {
    const recipes = buildPostRecipes(
      many.slice(0, 5),
      opts({ format: 'collage', ratio: '1.91:1' }),
    );
    const scrap = recipes.find((r) => r.pages[0]!.cells.some((c) => c.frame === 'polaroid'))!;
    for (const c of scrap.pages[0]!.cells) {
      expect(c.y).toBeGreaterThanOrEqual(-0.05);
      expect(c.y + c.h).toBeLessThanOrEqual(1.05);
    }
  });

  it('gives exact pixel sizes for each shape', () => {
    expect(postSizes('3:4')['1080p']).toEqual({ width: 1080, height: 1440 });
    expect(postSizes('4:5')['4k']).toEqual({ width: 2160, height: 2700 });
    expect(postSizes('1.91:1')['1080p']).toEqual({ width: 1080, height: 565 });
  });
});

describe('bigger collages', () => {
  const nine = Array.from({ length: 9 }, (_, i) => ({
    id: `q${i}`,
    orientation: 'portrait' as const,
    takenAt: i,
    score: 50 + i,
  }));
  it('lays out up to 9 photos with every cell on the page', () => {
    for (const n of [7, 8, 9]) {
      for (const ratio of ['3:4', '1.91:1'] as const) {
        const recipes = buildPostRecipes(nine.slice(0, n), opts({ format: 'collage', ratio }));
        expect(recipes).toHaveLength(3);
        for (const r of recipes) {
          const cells = r.pages[0]!.cells;
          expect(cells).toHaveLength(n);
          for (const c of cells) {
            expect(c.x).toBeGreaterThanOrEqual(-0.05);
            expect(c.x + c.w).toBeLessThanOrEqual(1.05);
            expect(c.y).toBeGreaterThanOrEqual(-0.05);
            expect(c.y + c.h).toBeLessThanOrEqual(1.05);
          }
        }
      }
    }
  });
});

describe('seamless carousels', () => {
  const pics = [
    { id: 'wide', orientation: 'landscape' as const, takenAt: 1, score: 60, aspect: 3 },
    ...Array.from({ length: 6 }, (_, i) => ({
      id: `s${i}`,
      orientation: (i % 2 ? 'portrait' : 'landscape') as PhotoInfo['orientation'],
      takenAt: 2 + i,
      score: 50 + i,
    })),
  ];
  it('spreads the widest photo across slides so the halves line up', () => {
    const [pan] = buildPostRecipes(pics, opts({ format: 'panorama', ratio: '3:4' }));
    expect(pan!.pages).toHaveLength(4); // 3 / 0.75
    pan!.pages.forEach((p, k) => {
      expect(p.cells).toHaveLength(1);
      expect(p.cells[0]!.itemId).toBe('wide');
      expect(p.cells[0]!.x).toBeCloseTo(-k);
      expect(p.cells[0]!.w).toBe(4);
    });
  });

  it('lets prints straddle the slide edges, on the same strip', () => {
    const [, strip, panels] = buildPostRecipes(pics, opts({ format: 'panorama' }));
    const crossing = strip!.pages[0]!.cells.filter((c) => c.x + c.w > 1);
    expect(crossing.length).toBeGreaterThan(0);
    // The part on the next slide is the same cell, one slide to the left.
    const next = strip!.pages[1]!.cells.find((c) => c.itemId === crossing[0]!.itemId)!;
    expect(next.x).toBeCloseTo(crossing[0]!.x - 1);
    const ids = new Set(panels!.pages.flatMap((p) => p.cells.map((c) => c.itemId)));
    expect(ids.size).toBe(7);
  });
});

describe('video slides', () => {
  it('puts clips into the Full bleed carousel only, never as the cover', () => {
    const items: PhotoInfo[] = [
      ...photos,
      { id: 'clip1', orientation: 'portrait', takenAt: 0, score: 99, kind: 'video' },
      { id: 'clip2', orientation: 'portrait', takenAt: 9, score: 10, kind: 'video' },
    ];
    const [bleed, framed, editorial] = buildPostRecipes(items, opts({ format: 'carousel' }));
    const ids = (r: typeof bleed) => r!.pages.flatMap((p) => p.cells.map((c) => c.itemId));
    expect(ids(bleed)).toEqual(expect.arrayContaining(['clip1', 'clip2']));
    expect(bleed!.pages[0]!.cells[0]!.itemId).not.toMatch(/clip/);
    expect(ids(framed).some((i) => i.startsWith('clip'))).toBe(false);
    expect(ids(editorial).some((i) => i.startsWith('clip'))).toBe(false);
    // Single posts and collages ignore clips.
    const single = buildPostRecipes(items, opts({ format: 'single' }));
    expect(ids(single[0]).some((i) => i.startsWith('clip'))).toBe(false);
  });
});
