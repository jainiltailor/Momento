import { describe, expect, it } from 'vitest';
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
