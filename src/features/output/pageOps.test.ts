import { describe, expect, it } from 'vitest';
import {
  arrangementsFor,
  currentArrangement,
  nextArrangement,
} from '../../lib/render/arrangements.ts';
import { manualCrop, rectCutsFaces } from '../../lib/render/crop.ts';
import { NEUTRAL_LOOK, type Cell, type Page } from '../../lib/render/recipe.ts';
import {
  addSticker,
  removeSticker,
  updateCell,
  updateSticker,
  addBox,
  changeLayout,
  movePage,
  placeItem,
  removeBox,
  removePage,
  setCrop,
  setText,
  swapCells,
  updateBox,
} from './pageOps.ts';

const cell = (itemId: string, x = 0, w = 1): Cell => ({ itemId, x, y: 0, w, h: 1, frame: 'none' });
const page = (cells: Cell[], extra: Partial<Page> = {}): Page => ({
  cells,
  background: '#fff',
  margin: 0,
  gap: 0,
  look: NEUTRAL_LOOK,
  ...extra,
});
const pages = (): Page[] => [
  page([cell('a')], {
    text: {
      title: 'Goa',
      subtitle: '',
      position: 'bottom',
      font: 'serif',
      size: 1,
      align: 'left',
      color: 'auto',
    },
  }),
  page([cell('b', 0, 0.5), cell('c', 0.5, 0.5)], { pageNumber: 2 }),
  page([cell('d')], { pageNumber: 3 }),
];

describe('hand edits on pages', () => {
  it('swaps photos across pages and clears their hand crops', () => {
    const start = setCrop(pages(), { page: 0, cell: 0 }, { x: 0.3, y: 0.4, zoom: 2 });
    const p = swapCells(start, { page: 0, cell: 0 }, { page: 1, cell: 1 });
    expect(p[0]!.cells[0]!.itemId).toBe('c');
    expect(p[1]!.cells[1]!.itemId).toBe('a');
    expect(p[0]!.cells[0]!.crop).toBeUndefined();
    // The input is not changed.
    expect(start[0]!.cells[0]!.itemId).toBe('a');
  });

  it('moves and removes pages, renumbering album pages', () => {
    const p = movePage(pages(), 2, 1);
    expect(p.map((x) => x.cells[0]!.itemId)).toEqual(['a', 'd', 'b']);
    expect(p[1]!.pageNumber).toBe(2);
    expect(p[2]!.pageNumber).toBe(3);
    const r = removePage(pages(), 1);
    expect(r).toHaveLength(2);
    expect(r[1]!.pageNumber).toBe(2);
    expect(removePage([page([cell('a')])], 0)).toHaveLength(1);
  });

  it('places an unused photo and keeps out-of-range edits harmless', () => {
    const p = placeItem(pages(), { page: 2, cell: 0 }, 'z');
    expect(p[2]!.cells[0]!.itemId).toBe('z');
    const same = pages();
    expect(placeItem(same, { page: 9, cell: 0 }, 'z')).toBe(same);
  });

  it('clamps hand crops', () => {
    const p = setCrop(pages(), { page: 2, cell: 0 }, { x: 1.4, y: -1, zoom: 9 });
    expect(p[2]!.cells[0]!.crop).toEqual({ x: 1, y: 0, zoom: 5 });
    expect(setCrop(p, { page: 2, cell: 0 }, null)[2]!.cells[0]!.crop).toBeUndefined();
  });

  it('moves the title and removes it when emptied', () => {
    const p = setText(pages(), 0, { x: 0.2, y: 1.3 });
    expect(p[0]!.text).toMatchObject({ title: 'Goa', x: 0.2, y: 1 });
    expect(setText(p, 0, { title: '', subtitle: '' })[0]!.text).toBeUndefined();
  });

  it('adds, changes and removes text boxes', () => {
    const { pages: p, id } = addBox(pages(), 1, 'Hello');
    expect(p[1]!.boxes).toHaveLength(1);
    const q = updateBox(p, 1, id, { text: 'Hi\nthere', size: 1, x: -2 });
    expect(q[1]!.boxes![0]).toMatchObject({ text: 'Hi\nthere', size: 0.2, x: 0 });
    expect(removeBox(q, 1, id)[1]!.boxes).toBeUndefined();
  });

  it('changes the layout and cycles through the choices', () => {
    const p = changeLayout(pages(), 1);
    const n = arrangementsFor(2).length;
    expect(currentArrangement(p[1]!)).toBe(1);
    let q = p[1]!;
    for (let i = 0; i < n - 1; i++) q = nextArrangement(q);
    // Back where it started after going round all of them.
    expect(currentArrangement(q)).toBe(0);
    expect(q.cells.map((c) => c.itemId)).toEqual(['b', 'c']);
    for (let k = 1; k <= 9; k++) {
      const list = arrangementsFor(k);
      expect(list.length).toBeGreaterThanOrEqual(2);
      for (const boxes of list) expect(boxes).toHaveLength(k);
    }
  });
});

describe('hand crops', () => {
  it('zooms in around the chosen point and stays inside the photo', () => {
    const c = manualCrop(4000, 3000, 1, { x: 0.5, y: 0.5, zoom: 2 });
    expect(c).toEqual({ sx: 1250, sy: 750, sw: 1500, sh: 1500 });
    const edge = manualCrop(4000, 3000, 1, { x: 0, y: 1, zoom: 1 });
    expect(edge.sx).toBe(0);
    expect(edge.sy + edge.sh).toBe(3000);
  });

  it('notices a crop through a face', () => {
    const faces = [{ x: 0.05, y: 0.3, w: 0.15, h: 0.2, score: 0.9 }];
    const away = manualCrop(4000, 3000, 1, { x: 0.8, y: 0.5, zoom: 2 });
    expect(rectCutsFaces(4000, 3000, away, faces)).toBe(true);
    const on = manualCrop(4000, 3000, 1, { x: 0.3, y: 0.5, zoom: 1 });
    expect(rectCutsFaces(4000, 3000, on, faces)).toBe(false);
  });
});

describe('stickers and photo settings', () => {
  it('adds, moves and removes stickers, and clears photo settings set to undefined', () => {
    const { pages: p, id } = addSticker(pages(), 0, { kind: 'emoji', emoji: '🎉', size: 0.2 });
    expect(p[0]!.stickers![0]).toMatchObject({ kind: 'emoji', emoji: '🎉', size: 0.2 });
    const q = updateSticker(p, 0, id, { x: 2, size: 5 });
    expect(q[0]!.stickers![0]).toMatchObject({ x: 1, size: 0.9 });
    expect(removeSticker(q, 0, id)[0]!.stickers).toBeUndefined();
    const r = updateCell(pages(), { page: 0, cell: 0 }, { subject: { bg: 'blur' }, front: true });
    expect(r[0]!.cells[0]).toMatchObject({ subject: { bg: 'blur' }, front: true });
    const back = updateCell(r, { page: 0, cell: 0 }, { subject: undefined });
    expect(back[0]!.cells[0]!.subject).toBeUndefined();
    expect(back[0]!.cells[0]!.front).toBe(true);
  });
});
