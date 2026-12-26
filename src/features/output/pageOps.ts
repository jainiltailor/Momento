/**
 * Hand edits on post slides and album pages. Each takes the pages and
 * returns new ones; nothing is changed in place. Pure, so it can be tested.
 */
import { nextArrangement } from '../../lib/render/arrangements.ts';
import type {
  CellCrop,
  FontId,
  Page,
  Sticker,
  TextBlock,
  TextBox,
} from '../../lib/render/recipe.ts';
import { DEFAULT_TEXT } from '../edit/applyEdit.ts';

export interface CellRef {
  page: number;
  cell: number;
}

const copy = (pages: readonly Page[]): Page[] => structuredClone(pages as Page[]);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const okPage = (pages: readonly Page[], i: number) =>
  Number.isInteger(i) && i >= 0 && i < pages.length;
const okCell = (pages: readonly Page[], r: CellRef) =>
  okPage(pages, r.page) &&
  Number.isInteger(r.cell) &&
  r.cell >= 0 &&
  r.cell < pages[r.page]!.cells.length;

/** Album page numbers follow the new order. */
function renumber(pages: Page[]): Page[] {
  let n = 0;
  for (const p of pages) {
    n++;
    if (p.pageNumber !== undefined) p.pageNumber = n;
  }
  return pages;
}

export function movePage(pages: readonly Page[], from: number, to: number): Page[] {
  if (!okPage(pages, from) || !okPage(pages, to) || from === to) return pages as Page[];
  const next = copy(pages);
  const [p] = next.splice(from, 1);
  next.splice(to, 0, p!);
  return renumber(next);
}

export function removePage(pages: readonly Page[], index: number): Page[] {
  if (!okPage(pages, index) || pages.length <= 1) return pages as Page[];
  const next = copy(pages);
  const [gone] = next.splice(index, 1);
  // Keep the opening text if the first slide went and the new first has none.
  if (index === 0 && gone?.text && next[0] && !next[0].text && next[0].pageNumber === undefined)
    next[0].text = gone.text;
  return renumber(next);
}

/** Swap two photos, on the same page or different ones. Hand crops stay with their place. */
export function swapCells(pages: readonly Page[], a: CellRef, b: CellRef): Page[] {
  if (!okCell(pages, a) || !okCell(pages, b)) return pages as Page[];
  if (a.page === b.page && a.cell === b.cell) return pages as Page[];
  const next = copy(pages);
  const ca = next[a.page]!.cells[a.cell]!;
  const cb = next[b.page]!.cells[b.cell]!;
  [ca.itemId, cb.itemId] = [cb.itemId, ca.itemId];
  [ca.caption, cb.caption] = [cb.caption, ca.caption];
  delete ca.crop;
  delete cb.crop;
  if (ca.caption === undefined) delete ca.caption;
  if (cb.caption === undefined) delete cb.caption;
  return next;
}

/** Put another photo in a place (from the unused photos). */
export function placeItem(pages: readonly Page[], at: CellRef, itemId: string): Page[] {
  if (!okCell(pages, at)) return pages as Page[];
  const next = copy(pages);
  const c = next[at.page]!.cells[at.cell]!;
  c.itemId = itemId;
  delete c.crop;
  delete c.caption;
  return next;
}

export function setCrop(pages: readonly Page[], at: CellRef, crop: CellCrop | null): Page[] {
  if (!okCell(pages, at)) return pages as Page[];
  const next = copy(pages);
  const c = next[at.page]!.cells[at.cell]!;
  if (crop)
    c.crop = {
      x: clamp(crop.x, 0, 1),
      y: clamp(crop.y, 0, 1),
      zoom: clamp(crop.zoom, 1, 5),
    };
  else delete c.crop;
  return next;
}

type CellPatch = Partial<
  Pick<
    Page['cells'][number],
    'shape' | 'frame' | 'subject' | 'front' | 'erase' | 'fit' | 'fill' | 'fillColor'
  >
>;

/** Change a photo's settings; a key set to undefined is removed. */
export function updateCell(pages: readonly Page[], at: CellRef, patch: CellPatch): Page[] {
  if (!okCell(pages, at)) return pages as Page[];
  const next = copy(pages);
  const c = next[at.page]!.cells[at.cell]! as unknown as Record<string, unknown>;
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined) delete c[k];
    else c[k] = v;
  }
  return next;
}

export function addSticker(
  pages: readonly Page[],
  index: number,
  sticker: Omit<Sticker, 'id' | 'x' | 'y'> & { x?: number; y?: number },
): { pages: Page[]; id: string } {
  if (!okPage(pages, index)) return { pages: pages as Page[], id: '' };
  const next = copy(pages);
  const page = next[index]!;
  const n = page.stickers?.length ?? 0;
  const id = `st-${Date.now().toString(36)}-${++boxCount}`;
  page.stickers = [
    ...(page.stickers ?? []),
    { x: clamp(0.65 - n * 0.06, 0.1, 0.9), y: clamp(0.3 + n * 0.08, 0.1, 0.9), ...sticker, id },
  ];
  return { pages: next, id };
}

export function updateSticker(
  pages: readonly Page[],
  index: number,
  id: string,
  patch: Partial<Sticker>,
): Page[] {
  if (!okPage(pages, index)) return pages as Page[];
  const next = copy(pages);
  const st = next[index]!.stickers?.find((x) => x.id === id);
  if (!st) return pages as Page[];
  Object.assign(st, patch);
  st.x = clamp(st.x, 0, 1);
  st.y = clamp(st.y, 0, 1);
  st.size = clamp(st.size, 0.04, 0.9);
  return next;
}

export function removeSticker(pages: readonly Page[], index: number, id: string): Page[] {
  if (!okPage(pages, index)) return pages as Page[];
  const next = copy(pages);
  const page = next[index]!;
  page.stickers = (page.stickers ?? []).filter((x) => x.id !== id);
  if (page.stickers.length === 0) delete page.stickers;
  return next;
}

export function changeLayout(pages: readonly Page[], index: number): Page[] {
  if (!okPage(pages, index)) return pages as Page[];
  const next = copy(pages);
  next[index] = nextArrangement(next[index]!);
  return next;
}

/** Change the page's title block; empty title and subtitle remove it. */
export function setText(pages: readonly Page[], index: number, patch: Partial<TextBlock>): Page[] {
  if (!okPage(pages, index)) return pages as Page[];
  const next = copy(pages);
  const page = next[index]!;
  const text: TextBlock = { ...DEFAULT_TEXT, ...page.text, ...patch };
  if (patch.x !== undefined) text.x = clamp(patch.x, 0, 1);
  if (patch.y !== undefined) text.y = clamp(patch.y, 0, 1);
  if (!text.title && !text.subtitle) delete page.text;
  else page.text = text;
  return next;
}

let boxCount = 0;

export function addBox(
  pages: readonly Page[],
  index: number,
  text = 'Your text',
  font: FontId = 'bold',
): { pages: Page[]; id: string } {
  if (!okPage(pages, index)) return { pages: pages as Page[], id: '' };
  const next = copy(pages);
  const id = `box-${Date.now().toString(36)}-${++boxCount}`;
  const page = next[index]!;
  // New boxes step down a little so they don't stack exactly on each other.
  const n = page.boxes?.length ?? 0;
  page.boxes = [
    ...(page.boxes ?? []),
    { id, text, x: 0.5, y: clamp(0.45 + n * 0.08, 0.1, 0.9), size: 0.07, font, color: '#ffffff' },
  ];
  return { pages: next, id };
}

export function updateBox(
  pages: readonly Page[],
  index: number,
  id: string,
  patch: Partial<TextBox>,
): Page[] {
  if (!okPage(pages, index)) return pages as Page[];
  const next = copy(pages);
  const b = next[index]!.boxes?.find((x) => x.id === id);
  if (!b) return pages as Page[];
  Object.assign(b, patch);
  b.x = clamp(b.x, 0, 1);
  b.y = clamp(b.y, 0, 1);
  b.size = clamp(b.size, 0.02, 0.2);
  return next;
}

export function removeBox(pages: readonly Page[], index: number, id: string): Page[] {
  if (!okPage(pages, index)) return pages as Page[];
  const next = copy(pages);
  const page = next[index]!;
  page.boxes = (page.boxes ?? []).filter((b) => b.id !== id);
  if (page.boxes.length === 0) delete page.boxes;
  return next;
}
