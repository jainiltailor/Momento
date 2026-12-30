import type { Trim } from '../album/layouts.ts';
import type { Box } from '../books/arrange.ts';
import type { BookPhoto } from '../books/chapters.ts';
import { chaptersInOrder } from '../books/chapters.ts';
import { split } from '../stampbook/plan.ts';

export type JournalStyleId = 'travel' | 'editorial' | 'field' | 'midnight' | 'instant';
/** Photos on a page: a changing mix, or always this many. */
export type PerPage = 'mix' | 1 | 2 | 3 | 4 | 6;

export interface Heading {
  number: number;
  title: string;
  where: string;
  when: string;
}

export type JournalPage =
  | { kind: 'cover' }
  | { kind: 'opening'; chapters: Array<Heading & { page: number }> }
  | { kind: 'photos'; heading: Heading | null; photos: BookPhoto[] }
  | { kind: 'notes' }
  | { kind: 'back' };

/** The most photos that still look good on one page of this size. */
export const roomFor = (trim: Trim) =>
  Math.max(1, Math.min(5, Math.round((trim.w * trim.h) / 17000)));

const RHYTHM: Record<number, number[]> = {
  1: [1],
  2: [2, 1, 2],
  3: [2, 1, 3],
  4: [3, 1, 4, 2],
  5: [4, 1, 5, 2, 3],
};

/** How many photos each page of a chapter gets: full pages between quiet ones. */
export function pageSizes(count: number, trim: Trim, perPage: PerPage, start = 0): number[] {
  if (perPage !== 'mix')
    return split(Array.from({ length: count }), perPage).map((chunk) => chunk.length);
  const most = roomFor(trim);
  const beat = RHYTHM[most]!;
  const out: number[] = [];
  let left = count;
  for (let i = start; left > 0; i += 1) {
    let n = Math.min(left, beat[i % beat.length]!);
    // Rather one more here than a page with a single leftover.
    if (left - n === 1 && n > 1 && n < most) n += 1;
    out.push(n);
    left -= n;
  }
  return out;
}

export function planJournal(
  photos: readonly BookPhoto[],
  trim: Trim,
  perPage: PerPage,
): JournalPage[] {
  const contents: Array<Heading & { page: number }> = [];
  const pages: JournalPage[] = [{ kind: 'cover' }, { kind: 'opening', chapters: contents }];
  chaptersInOrder(photos).forEach((c, i) => {
    const heading = { number: i + 1, title: c.title, where: c.where, when: c.when };
    contents.push({ ...heading, page: pages.length + 1 });
    let at = 0;
    for (const n of pageSizes(c.photos.length, trim, perPage, i)) {
      pages.push({
        kind: 'photos',
        heading: at === 0 ? heading : null,
        photos: c.photos.slice(at, at + n),
      });
      at += n;
    }
  });
  if (pages.length % 2 === 0) pages.push({ kind: 'notes' });
  pages.push({ kind: 'back' });
  return pages;
}

/** Every way to put `n` photos in rows, in order: 3 → [3] [2,1] [1,2] [1,1,1]. */
function rowings(n: number): number[][] {
  if (n === 0) return [[]];
  const out: number[][] = [];
  for (let first = 1; first <= Math.min(n, 4); first += 1)
    for (const rest of rowings(n - first)) out.push([first, ...rest]);
  return out;
}

/**
 * Whole photos in rows of equal height, with room for a caption under each:
 * the arrangement that shows them largest without making one tiny. The boxes
 * are the photos; captions go right below.
 */
export function placePhotos(
  aspects: readonly number[],
  area: Box,
  gap: number,
  caption: number,
  leastWidth = 0,
): Box[] {
  let best: { score: number; boxes: Box[] } = { score: -1, boxes: [] };
  for (const rows of rowings(aspects.length)) {
    const free = area.h - rows.length * caption - (rows.length - 1) * gap;
    if (free <= 0) continue;
    let at = 0;
    const lines = rows.map((n) => {
      const a = aspects.slice(at, at + n);
      at += n;
      return { a, gaps: (n - 1) * gap, h: (area.w - (n - 1) * gap) / a.reduce((x, y) => x + y, 0) };
    });
    const total = lines.reduce((s, l) => s + l.h, 0);
    const k = Math.min(1, free / total);
    // Keep the block together, a little above the middle.
    const used = total * k + rows.length * caption + (rows.length - 1) * gap;
    let y = area.y + (area.h - used) * 0.4;
    const boxes: Box[] = [];
    for (const l of lines) {
      const h = l.h * k;
      const width = l.a.reduce((s, a) => s + a * h, 0) + l.gaps;
      let x = area.x + (area.w - width) / 2;
      for (const a of l.a) {
        boxes.push({ x, y, w: a * h, h });
        x += a * h + gap;
      }
      y += h + caption + gap;
    }
    const sizes = boxes.map((b) => b.w * b.h);
    const sum = sizes.reduce((s, v) => s + v, 0);
    const even = (Math.min(...sizes) * sizes.length) / sum;
    const tight = boxes.some((b) => b.w < leastWidth) ? 0.6 : 1;
    const score = sum * (0.55 + 0.45 * even) * tight;
    if (score > best.score) best = { score, boxes };
  }
  return best.boxes;
}
