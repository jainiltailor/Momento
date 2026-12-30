import type { Trim } from '../album/layouts.ts';
import {
  bookTotals,
  chaptersByPlace,
  type BookPhoto,
  type Chapter,
  type Totals,
} from '../books/chapters.ts';

export type BookStyleId = 'heritage' | 'collector' | 'traveller' | 'royal' | 'gallery';
export type Density = 'few' | 'auto' | 'many';

export type StampPage =
  | { kind: 'cover' }
  | { kind: 'owner' }
  | { kind: 'chapter'; chapter: Omit<Chapter, 'photos'>; count: number; stamp: BookPhoto }
  | { kind: 'stamps'; heading: string; stamps: BookPhoto[] }
  | { kind: 'totals'; totals: Totals; span: string }
  | { kind: 'notes' }
  | { kind: 'back' };

/** How many stamps go on a full page: more on larger pages, fewer in the Gallery style. */
export function perPage(trim: Trim, style: BookStyleId, density: Density): number {
  const base = { heritage: 78, royal: 78, traveller: 82, collector: 60, gallery: 150 }[style];
  const cell = base * { few: 1.45, auto: 1, many: 0.74 }[density];
  const cols = Math.max(1, Math.round((trim.w - 30) / cell));
  const rows = Math.max(1, Math.round((trim.h - 48) / (cell * 1.12)));
  return Math.min(20, cols * rows);
}

/** Split so no page is left with one lonely stamp when it can be helped. */
export function split<T>(list: readonly T[], size: number): T[][] {
  const pages = Math.ceil(list.length / size);
  const out: T[][] = [];
  let at = 0;
  for (let i = 0; i < pages; i += 1) {
    const take = Math.ceil((list.length - at) / (pages - i));
    out.push(list.slice(at, at + take));
    at += take;
  }
  return out;
}

export function planStampBook(
  photos: readonly BookPhoto[],
  trim: Trim,
  style: BookStyleId,
  density: Density,
): StampPage[] {
  const n = perPage(trim, style, density);
  const pages: StampPage[] = [{ kind: 'cover' }, { kind: 'owner' }];
  for (const c of chaptersByPlace(photos)) {
    const best = c.photos.reduce((a, b) => (b.score > a.score ? b : a));
    const { title, where, when } = c;
    pages.push({
      kind: 'chapter',
      chapter: { title, where, when },
      count: c.photos.length,
      stamp: best,
    });
    const rest = c.photos.filter((p) => p !== best);
    for (const stamps of split(rest, n)) pages.push({ kind: 'stamps', heading: title, stamps });
  }
  const labels = photos.map((p) => p.label);
  pages.push({ kind: 'totals', totals: bookTotals(photos), span: spanOf(labels) });
  // Printed books need an even number of pages.
  if (pages.length % 2 === 0) pages.push({ kind: 'notes' });
  pages.push({ kind: 'back' });
  return pages;
}

function spanOf(labels: ReadonlyArray<BookPhoto['label']>): string {
  const years = labels.flatMap((l) => (l.date ? [l.date.year] : []));
  if (!years.length) return '';
  const a = Math.min(...years);
  const b = Math.max(...years);
  return a === b ? String(a) : `${a} to ${b}`;
}
