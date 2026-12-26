import { describe, expect, it } from 'vitest';
import { ART_KITS, decoratePage } from './art.ts';
import { buildAlbumRecipes } from './layouts.ts';
import type { Page } from '../../lib/render/recipe.ts';
import type { PhotoInfo } from '../post/layouts.ts';

const page = (o: Partial<Page> = {}): Page => ({
  cells: [
    { itemId: 'a', x: 0, y: 0, w: 1, h: 0.46, frame: 'shadow' },
    { itemId: 'b', x: 0, y: 0.52, w: 1, h: 0.46, frame: 'shadow' },
  ],
  background: '#fff',
  margin: 0.08,
  gap: 0.02,
  look: { mood: 'clean', strength: 0.5, brightness: 0, warmth: 0 },
  ...o,
});

describe('album page art', () => {
  it('adds a pattern, washes, tape, a tag and doodles from the kit', () => {
    const narrow = page({
      cells: [
        { itemId: 'a', x: 0, y: 0, w: 0.6, h: 0.46, frame: 'shadow' },
        { itemId: 'b', x: 0.4, y: 0.52, w: 0.6, h: 0.46, frame: 'shadow' },
      ],
    });
    const p = decoratePage(narrow, ART_KITS.scrapbook, 3, 'content', 0.7, '2 Jul');
    expect(p.art?.pattern?.kind).toBe('gingham');
    expect(p.art?.washes?.length).toBeGreaterThan(0);
    const kinds = new Set(p.art?.mid?.map((m) => m.kind));
    expect(kinds.has('tape')).toBe(true);
    expect(kinds.has('doodle')).toBe(true);
  });

  it('puts a softened photo behind chapter pages, and nothing on two-page spreads', () => {
    const d = decoratePage(page({ cells: [page().cells[0]!] }), ART_KITS.travel, 1, 'divider', 0.7);
    expect(d.art?.photoBg?.itemId).toBe('a');
    const s = decoratePage(page(), ART_KITS.travel, 1, 'spread', 0.7);
    expect(s.art).toBeUndefined();
  });

  it('keeps doodles off the photos', () => {
    for (let seed = 0; seed < 20; seed += 1) {
      const p = decoratePage(page(), ART_KITS.birthday, seed, 'content', 0.7);
      for (const m of p.art?.mid ?? []) {
        if (m.kind !== 'doodle') continue;
        const inA = m.y > 0.08 * 0.7 && m.y < 0.5 && m.x > 0.08 && m.x < 0.92;
        expect(inA).toBe(false);
      }
    }
  });

  it('decorates every album page unless turned off', () => {
    const photos: PhotoInfo[] = Array.from({ length: 12 }, (_, i) => ({
      id: `p${i}`,
      orientation: 'portrait',
      takenAt: 1_700_000_000_000 + i * 3600e3,
      score: 50 + i,
    }));
    const base = {
      style: 'collage',
      size: 'a4',
      orientation: 'portrait',
      pages: 'auto',
      captions: 'none',
      theme: 'white',
      title: 'x',
      subtitle: '',
    } as const;
    const [a] = buildAlbumRecipes(photos, base);
    expect(a!.pages.filter((p) => p.art).length).toBeGreaterThan(a!.pages.length / 2);
    const [plain] = buildAlbumRecipes(photos, { ...base, art: false });
    expect(plain!.pages.some((p) => p.art)).toBe(false);
  });
});
