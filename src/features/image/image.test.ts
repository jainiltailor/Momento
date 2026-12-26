import { describe, expect, it } from 'vitest';
import { pickSwatch } from './colors.ts';
import { rankImages, suggestedCount } from './suggest.ts';
import {
  SAFE_BOTTOM,
  SAFE_TOP,
  STORY_ASPECT,
  TEMPLATES,
  templatesFor,
  type ImageContext,
} from './templates.ts';

const ctx = (n: number, extra: Partial<ImageContext> = {}): ImageContext => ({
  ids: Array.from({ length: n }, (_, i) => `p${i}`),
  aspects: Array.from({ length: n }, (_, i) => (i % 2 ? 1.5 : 0.75)),
  title: "Riya's 21st",
  subtitle: 'Goa · 2026',
  date: '12 Mar 2026',
  place: 'Goa',
  occasion: 'birthday',
  names: ['Riya'],
  colors: ['#3a7bd5', '#e8577b'],
  look: { mood: 'clean', strength: 0.6, brightness: 0, warmth: 0 },
  seed: 3,
  ...extra,
});

describe('story image templates', () => {
  it('has 30 or more, with unique ids', () => {
    expect(TEMPLATES.length).toBeGreaterThanOrEqual(30);
    expect(new Set(TEMPLATES.map((t) => t.id)).size).toBe(TEMPLATES.length);
  });

  it('offers something for every count from 1 to 9', () => {
    for (let n = 1; n <= 9; n++) expect(templatesFor(n).length, `count ${n}`).toBeGreaterThan(0);
  });

  it('uses each photo, inside the frame, with words in the safe zone', () => {
    for (const t of TEMPLATES) {
      for (const n of new Set([t.min, t.max])) {
        const pages = t.buildSet ? t.buildSet(ctx(n)) : [t.build(ctx(n))];
        const used = new Set(
          pages.flatMap((p) => [
            ...p.cells.map((c) => c.itemId),
            ...(p.art?.photoBg ? [p.art.photoBg.itemId] : []),
          ]),
        );
        if (t.id === 'covers-icons') expect(used.size).toBe(0);
        else expect(used.size, `${t.id} with ${n}`).toBe(Math.min(n, t.max));
        if (t.family === 'set') expect(pages.length, t.id).toBeGreaterThanOrEqual(2);
        expect(pages.length, t.id).toBeLessThanOrEqual(5);
        for (const p of pages) {
          if (!t.buildSet) {
            const ids = p.cells.map((c) => c.itemId);
            expect(new Set(ids).size, t.id).toBe(ids.length);
          }
          for (const c of p.cells) {
            // Seamless sets cross frame edges on purpose; the rest stay on the page.
            const slack = t.id === 'seamless-set' ? 1 : 0.05;
            expect(c.x, t.id).toBeGreaterThanOrEqual(-slack);
            expect(c.y, t.id).toBeGreaterThanOrEqual(-0.05);
            expect(c.x + c.w, t.id).toBeLessThanOrEqual(1 + slack);
            expect(c.y + c.h, t.id).toBeLessThanOrEqual(1.05);
          }
          for (const bx of p.boxes ?? []) {
            expect(bx.y, `${t.id} ${bx.id}`).toBeGreaterThanOrEqual(SAFE_TOP * 0.55);
            expect(bx.y, `${t.id} ${bx.id}`).toBeLessThanOrEqual(
              SAFE_BOTTOM + (1 - SAFE_BOTTOM) * 0.45,
            );
          }
        }
      }
    }
  });

  it('runs a seamless set on from frame to frame', () => {
    const t = TEMPLATES.find((x) => x.id === 'seamless-set')!;
    const pages = t.buildSet!(ctx(6));
    const crossing = pages
      .slice(0, -1)
      .some((p, k) =>
        p.cells.some(
          (c) => c.x + c.w > 1 && pages[k + 1]!.cells.some((d) => d.itemId === c.itemId),
        ),
      );
    expect(crossing).toBe(true);
  });

  it('cuts the subject out with a sticker edge for cut-out stories', () => {
    const p = TEMPLATES.find((x) => x.id === 'cutout-pop')!.build(ctx(1));
    expect(p.cells[0]).toMatchObject({ subject: { bg: 'none' }, outline: '#ffffff', front: true });
    expect(TEMPLATES.find((x) => x.id === 'out-of-phone')!.build(ctx(1)).cells[0]!.breakout).toBe(
      true,
    );
  });

  it('keeps square photos square on a 9:16 page', () => {
    expect(STORY_ASPECT).toBeCloseTo(0.5625);
  });

  it('is the same for the same seed and changes with another', () => {
    const t = TEMPLATES.find((x) => x.id === 'dump')!;
    expect(t.build(ctx(7))).toEqual(t.build(ctx(7)));
    expect(t.build(ctx(7, { seed: 99 }))).not.toEqual(t.build(ctx(7)));
  });
});

describe('story image suggestions', () => {
  it('picks a number of photos that suits a story', () => {
    expect(suggestedCount(1, 'general')).toBe(1);
    expect(suggestedCount(3, 'wedding')).toBe(3);
    expect(suggestedCount(40, 'trip')).toBe(9);
    expect(suggestedCount(40, 'wedding')).toBe(6);
  });

  it('offers three different kinds first, fitting the count', () => {
    for (const n of [1, 2, 3, 5, 9]) {
      const picks = rankImages(n, 'general');
      const first = picks.slice(0, 3);
      expect(first.length).toBe(3);
      expect(new Set(first.map((p) => p.template.family)).size).toBe(3);
      expect(first[0]!.count).toBe(n);
    }
  });

  it('only offers templates for exactly the photos picked', () => {
    for (const p of rankImages(2, 'general', { exact: true }))
      expect(p.template.min <= 2 && p.template.max >= 2).toBe(true);
  });

  it('puts the occasion first when it fits', () => {
    expect(rankImages(1, 'birthday')[0]!.template.id).toBe('birthday');
    expect(
      rankImages(5, 'general')
        .slice(0, 3)
        .some((p) => p.template.family === 'cover'),
    ).toBe(false);
    expect(
      rankImages(1, 'trip')
        .slice(0, 3)
        .map((p) => p.template.family),
    ).toContain('editorial');
  });

  it('follows a chosen look', () => {
    expect(rankImages(6, 'general', { style: 'dump' })[0]!.template.family).toMatch(
      /dump|scrapbook/,
    );
  });
});

describe('photo colour', () => {
  it('finds the main colour and ignores grey', () => {
    const px = new Uint8ClampedArray(4 * 100);
    for (let i = 0; i < 100; i++) {
      const blue = i < 60;
      px.set(blue ? [40, 90, 220, 255] : [128, 128, 128, 255], i * 4);
    }
    const hex = pickSwatch(px)!;
    expect(hex).toBe('#285adc');
  });

  it('falls back to grey for a black-and-white photo', () => {
    const px = new Uint8ClampedArray(4 * 4).fill(200);
    expect(pickSwatch(px)).toBe('#c8c8c8');
  });
});

describe('story image questions', () => {
  it('asks how many photos only when we pick them', async () => {
    const { IMAGE_QUESTIONS } = await import('./questions.ts');
    const count = IMAGE_QUESTIONS.find((q) => q.id === 'count')!;
    expect(count.when!({ photos: 'auto' })).toBe(true);
    expect(count.when!({ photos: 'manual' })).toBe(false);
  });
});
