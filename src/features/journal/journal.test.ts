import { describe, expect, it } from 'vitest';
import type { BookPhoto } from '../books/chapters.ts';
import { labelOf, MONTHS, useNotes } from '../notes/store.ts';
import { layoutPage, type Caption } from './layout.ts';
import type { MediaItem } from '../media/types.ts';
import { NO_COVER } from '../books/cover.ts';
import { buildJournal, captionFrom, missing, softPages } from './model.ts';
import { pageSizes, placePhotos, planJournal, type JournalStyleId, type PerPage } from './plan.ts';

const photo = (i: number, place = 'Surat'): BookPhoto => ({
  id: `p${i}`,
  label: {
    place,
    region: '',
    country: place ? 'India' : '',
    date: { day: (i % 28) + 1, month: MONTHS[Math.floor(i / 28) % 12]!, year: 2026 },
  },
  aspect: [1.5, 0.75, 1, 1.78, 0.56, 3][i % 6]!,
  score: 50,
});
const TRIMS = [
  { w: 210, h: 297 },
  { w: 297, h: 210 },
  { w: 210, h: 210 },
  { w: 148, h: 210 },
  { w: 100, h: 420 },
  { w: 420, h: 100 },
];
const STYLES: JournalStyleId[] = ['travel', 'editorial', 'field', 'midnight', 'instant'];
const caption: Caption = { line: 'A day out', place: 'Surat', date: '1 Jan 2026', hidden: false };

describe('journal pages', () => {
  const photos = Array.from({ length: 41 }, (_, i) =>
    photo(i, i < 15 ? 'Surat' : i < 30 ? 'London' : ''),
  );
  it('holds every photo once, in date order, on an even number of pages', () => {
    for (const trim of TRIMS)
      for (const per of ['mix', 1, 2, 3, 4, 6] as PerPage[]) {
        const pages = planJournal(photos, trim, per);
        const ids = pages.flatMap((p) => (p.kind === 'photos' ? p.photos.map((x) => x.id) : []));
        expect(ids).toEqual(photos.map((p) => p.id));
        expect(pages.length % 2).toBe(0);
      }
  });
  it('lists each chapter with the page it starts on', () => {
    const pages = planJournal(photos, TRIMS[0]!, 'mix');
    const opening = pages[1]!;
    if (opening.kind !== 'opening') throw new Error('no opening');
    expect(opening.chapters.map((c) => c.title)).toEqual(['Surat', 'London', 'February 2026']);
    for (const c of opening.chapters) {
      const page = pages[c.page - 1]!;
      expect(page.kind === 'photos' && page.heading?.title).toBe(c.title);
    }
  });
  it('gives a page the number asked for, and larger pages more in a mix', () => {
    expect(pageSizes(12, TRIMS[0]!, 4)).toEqual([4, 4, 4]);
    expect(Math.max(...pageSizes(40, { w: 297, h: 420 }, 'mix'))).toBe(5);
    expect(Math.max(...pageSizes(40, { w: 148, h: 210 }, 'mix'))).toBe(2);
    expect(pageSizes(7, TRIMS[0]!, 'mix').reduce((a, b) => a + b)).toBe(7);
  });
});

describe('placing photos', () => {
  it('shows whole photos inside the area, in reading order', () => {
    const area = { x: 10, y: 10, w: 190, h: 270 };
    const aspects = [1.5, 0.75, 1, 1.78];
    const boxes = placePhotos(aspects, area, 8, 12);
    boxes.forEach((b, i) => {
      expect(b.w / b.h).toBeCloseTo(aspects[i]!, 5);
      expect(b.x).toBeGreaterThanOrEqual(9.999);
      expect(b.x + b.w).toBeLessThanOrEqual(200.001);
      expect(b.y + b.h + 12).toBeLessThanOrEqual(280.001);
      const next = boxes[i + 1];
      if (next) expect(next.y > b.y + b.h || next.x >= b.x + b.w).toBe(true);
    });
  });
  it('keeps photos and captions on the page in every style, size and count', () => {
    for (const style of STYLES)
      for (const trim of TRIMS)
        for (const n of [1, 2, 3, 4, 5, 6])
          for (const heading of [null, { number: 1, title: 'Surat', where: '', when: '' }]) {
            const photos = Array.from({ length: n }, (_, i) => photo(i));
            const cells = layoutPage(
              { kind: 'photos', heading, photos },
              trim,
              style,
              () => caption,
            );
            expect(cells.map((c) => c.id)).toEqual(photos.map((p) => p.id));
            for (const c of cells)
              for (const b of [c.photo, c.caption]) {
                expect(b.w).toBeGreaterThan(3);
                expect(b.x).toBeGreaterThanOrEqual(-0.001);
                expect(b.y).toBeGreaterThanOrEqual(-0.001);
                expect(b.x + b.w).toBeLessThanOrEqual(trim.w + 0.001);
                expect(b.y + b.h).toBeLessThanOrEqual(trim.h + 0.001);
              }
          }
  });
  it('leaves no gap for captions that are all hidden', () => {
    const page = { kind: 'photos' as const, heading: null, photos: [photo(1)] };
    const [cell] = layoutPage(page, TRIMS[0]!, 'travel', () => ({ ...caption, hidden: true }));
    expect(cell!.caption.h).toBe(0);
  });
});

describe('captions', () => {
  it('print the user’s words with the place and date, and say what is missing', () => {
    const item = { takenAt: 0, dateSource: 'file' as const };
    expect(missing(captionFrom(labelOf(item)))).toBe('place and date');
    const note = { line: ' Home ', place: { name: 'Surat', region: '', country: 'India' } };
    const c = captionFrom(labelOf(item, note), note);
    expect([c.line, c.place, c.date, missing(c)]).toEqual(['Home', 'Surat', '', 'date']);
    expect(missing(captionFrom(labelOf(item), { hidden: true }))).toBeNull();
  });
  it('undoes typing in one go, and other changes one by one', () => {
    const s = () => useNotes.getState();
    s().reset();
    s().change(['a'], { date: '2026-05-01' });
    for (const line of ['H', 'Ho', 'Home']) s().change(['a'], { line }, 'line|a');
    s().change(['a'], { hidden: true });
    s().undo();
    expect(s().byId.a).toEqual({ date: '2026-05-01', line: 'Home' });
    s().undo();
    expect(s().byId.a).toEqual({ date: '2026-05-01' });
    s().undo();
    expect(s().byId.a).toBeUndefined();
    s().undo();
    expect(s().past).toEqual([]);
  });
});

describe('print quality', () => {
  it('names the pages where a photo is too small', () => {
    const item = (id: string, width: number) =>
      ({ id, name: id, width, height: width, takenAt: 0, dateSource: 'file' }) as MediaItem;
    const j = buildJournal(
      [item('a', 4000), item('b', 500)],
      (i) => labelOf(i),
      {},
      {
        style: 'travel',
        trim: { w: 210, h: 297 },
        perPage: 1,
        cover: NO_COVER,
      },
    );
    expect(softPages(j)).toEqual({ photos: 1, pages: [4] });
  });
});
