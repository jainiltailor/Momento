import { describe, expect, it } from 'vitest';
import type { PhotoLabel } from '../notes/store.ts';
import { planStampBook, split } from '../stampbook/plan.ts';
import { arrange } from './arrange.ts';
import { spreadOf } from './BookPreview.tsx';
import {
  bookTotals,
  chaptersByPlace,
  chaptersInOrder,
  dateSpan,
  suggestTitles,
  type BookPhoto,
} from './chapters.ts';
import { pageScale } from './export.ts';
import { NO_SIZE, trimOf } from './size.ts';

const label = (place: string, day?: string, country = 'United Kingdom'): PhotoLabel => {
  const [d, m, y] = (day ?? '').split(' ');
  return {
    place,
    region: '',
    country: place ? country : '',
    date: d && m && y ? { day: Number(d), month: m, year: Number(y) } : null,
  };
};
const photo = (id: number, l: PhotoLabel, score = 50): BookPhoto => ({
  id: `p${id}`,
  label: l,
  aspect: id % 3 ? 0.75 : 1.33,
  score,
});

describe('page size', () => {
  it('waits for the user to choose size and direction', () => {
    expect(trimOf(NO_SIZE)).toBeNull();
    expect(trimOf({ ...NO_SIZE, size: 'a4' })).toBeNull();
    expect(trimOf({ ...NO_SIZE, size: 'a4', orientation: 'landscape' })).toEqual({
      w: 297,
      h: 210,
    });
    expect(trimOf({ ...NO_SIZE, size: 'square' })).toEqual({ w: 210, h: 210 });
  });
  it('keeps an own size within what can be made', () => {
    expect(trimOf({ ...NO_SIZE, size: 'custom', custom: { w: 20, h: 9000 } })).toEqual({
      w: 100,
      h: 420,
    });
  });
  it('prints at 300 DPI, less only when an iPhone could not draw the page', () => {
    expect(pageScale({ w: 210, h: 297 }, 'print') * 25.4).toBeCloseTo(300);
    const a3 = pageScale({ w: 297, h: 420 }, 'print');
    expect((297 + 6) * (420 + 6) * a3 * a3).toBeLessThanOrEqual(16_000_001);
  });
});

describe('chapters', () => {
  it('gathers a city’s photos, and files blanks under their month', () => {
    const c = chaptersByPlace([
      photo(1, label('Surat', '1 May 2026', 'India')),
      photo(2, label('Nottingham', '2 May 2026')),
      photo(3, label('Surat', '9 Jun 2026', 'India')),
      photo(4, label('', '10 Jun 2026')),
      photo(5, label('')),
    ]);
    expect(c.map((x) => [x.title, x.photos.length])).toEqual([
      ['Surat', 2],
      ['Nottingham', 1],
      ['June 2026', 1],
      ['More memories', 1],
    ]);
    expect(c[0]!.when).toBe('1 May to 9 Jun 2026');
  });
  it('follows the trip in order for a journal', () => {
    const c = chaptersInOrder([
      photo(1, label('Surat')),
      photo(2, label('Nottingham')),
      photo(3, label('Surat')),
    ]);
    expect(c.map((x) => x.title)).toEqual(['Surat', 'Nottingham', 'Surat']);
  });
  it('uses countries when there are too many cities', () => {
    const many = Array.from({ length: 60 }, (_, i) =>
      photo(i, label(`Town ${i}`, undefined, i % 2 ? 'India' : 'United Kingdom')),
    );
    expect(chaptersByPlace(many).map((c) => c.title)).toEqual(['United Kingdom', 'India']);
  });
  it('says dates as briefly as it can', () => {
    expect(dateSpan([label('', '3 May 2026'), label('', '28 May 2026')])).toBe('3 to 28 May 2026');
    expect(dateSpan([label('', '3 Dec 2025'), label('', '1 Jan 2026')])).toBe(
      '3 Dec 2025 to 1 Jan 2026',
    );
    expect(dateSpan([label('')])).toBe('');
  });
  it('counts what is known, and suggests a title', () => {
    const p = [photo(1, label('Surat', '1 May 2026', 'India')), photo(2, label(''))];
    expect(bookTotals(p)).toEqual({ photos: 2, cities: 1, countries: 1, days: 1 });
    expect(suggestTitles(p, 'Stamps')).toEqual({
      title: 'Our Year in Stamps',
      subtitle: 'Surat, 2026',
    });
  });
});

describe('stamp book', () => {
  const photos = Array.from({ length: 37 }, (_, i) =>
    photo(i, label(i < 20 ? 'Surat' : 'Nottingham', `${(i % 28) + 1} May 2026`), i),
  );
  it.each([
    [210, 297],
    [297, 210],
    [210, 210],
    [148, 210],
    [100, 420],
  ])('puts every stamp in once, on an even number of pages (%d × %d)', (w, h) => {
    for (const style of ['heritage', 'collector', 'traveller', 'royal', 'gallery'] as const)
      for (const density of ['few', 'auto', 'many'] as const) {
        const pages = planStampBook(photos, { w, h }, style, density);
        const ids = pages.flatMap((p) =>
          p.kind === 'chapter'
            ? [p.stamp.id]
            : p.kind === 'stamps'
              ? p.stamps.map((s) => s.id)
              : [],
        );
        expect(ids).toHaveLength(37);
        expect(new Set(ids).size).toBe(37);
        expect(pages.length % 2).toBe(0);
        expect(pages[0]!.kind).toBe('cover');
        expect(pages.at(-1)!.kind).toBe('back');
      }
  });
  it('splits evenly instead of leaving one alone', () => {
    expect(split([1, 2, 3, 4, 5], 4).map((x) => x.length)).toEqual([3, 2]);
    expect(split([], 4)).toEqual([]);
  });
});

describe('arranging', () => {
  it('keeps everything inside and nothing overlapping', () => {
    for (let n = 1; n <= 12; n += 1) {
      const area = { x: 10, y: 20, w: 180, h: 240 };
      const boxes = arrange(
        Array.from({ length: n }, (_, i) => (i % 2 ? 0.8 : 1.25)),
        area,
        8,
      );
      expect(boxes).toHaveLength(n);
      boxes.forEach((a, i) => {
        expect(a.x).toBeGreaterThanOrEqual(9.99);
        expect(a.y + a.h).toBeLessThanOrEqual(260.01);
        for (const b of boxes.slice(i + 1))
          expect(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y).toBe(
            true,
          );
      });
    }
  });
  it('opens like a real book', () => {
    expect(spreadOf(0, 10)).toEqual([null, 0]);
    expect(spreadOf(2, 10)).toEqual([1, 2]);
    expect(spreadOf(3, 10)).toEqual([3, 4]);
    expect(spreadOf(9, 10)).toEqual([9, null]);
  });
});
