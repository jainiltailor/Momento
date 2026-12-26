import { describe, expect, it } from 'vitest';
import { NEUTRAL_LOOK, type Page } from '../../lib/render/recipe.ts';
import { applyOps } from './applyEdit.ts';

const page = (ids: string[], title = ''): Page => ({
  cells: ids.map((itemId, i) => ({
    itemId,
    x: i / ids.length,
    y: 0,
    w: 1 / ids.length,
    h: 1,
    frame: 'none',
  })),
  background: '#ffffff',
  margin: 0,
  gap: 0,
  look: { ...NEUTRAL_LOOK },
  text: title
    ? {
        title,
        subtitle: '',
        position: 'bottom',
        font: 'serif',
        size: 1,
        align: 'left',
        color: 'auto',
      }
    : undefined,
});

describe('applyOps', () => {
  it('edits text on the page that has it, or the first page', () => {
    const r = applyOps(
      [page(['a'], 'Hello'), page(['b'])],
      [
        { type: 'title', value: 'Goa' },
        { type: 'textSize', factor: 1.2 },
      ],
    );
    expect(r.pages[0]!.text).toMatchObject({ title: 'Goa', size: 1.2 });
    expect(r.pages[1]!.text).toBeUndefined();
    const added = applyOps([page(['a'])], [{ type: 'title', value: 'New' }]);
    expect(added.pages[0]!.text?.title).toBe('New');
  });

  it('targets a page and reports pages that do not exist', () => {
    const r = applyOps(
      [page(['a']), page(['b'])],
      [
        { type: 'mood', mood: 'mono', page: 2 },
        { type: 'brightness', delta: 0.1, page: 5 },
      ],
    );
    expect(r.pages[0]!.look.mood).toBe('clean');
    expect(r.pages[1]!.look.mood).toBe('mono');
    expect(r.notes[0]).toMatch(/no page 5/);
  });

  it('reorders, replaces and removes photos', () => {
    const base = [page(['a'], 'T'), page(['b']), page(['c'])];
    expect(
      applyOps(base, [{ type: 'photoFirst', index: 3 }]).pages.map((p) => p.cells[0]!.itemId),
    ).toEqual(['c', 'b', 'a']);
    expect(
      applyOps(base, [{ type: 'replacePhoto', index: 2 }], ['a', 'z']).pages[1]!.cells[0]!.itemId,
    ).toBe('z');
    const removed = applyOps(base, [{ type: 'removePhoto', index: 1 }]);
    expect(removed.pages).toHaveLength(2);
    expect(removed.pages[0]!.text?.title).toBe('T');
    expect(applyOps([page(['a', 'b'])], [{ type: 'removePhoto', index: 2 }]).notes[0]).toMatch(
      /replace photo 2/,
    );
  });

  it('clamps adjustments and never mutates the input', () => {
    const base = [page(['a'])];
    const r = applyOps(
      base,
      Array.from({ length: 10 }, () => ({ type: 'brightness' as const, delta: 0.1 })),
    );
    expect(r.pages[0]!.look.brightness).toBe(0.3);
    expect(base[0]!.look.brightness).toBe(0);
  });
});

describe('more edits', () => {
  const pg = (id: string, n?: number): Page => ({
    cells: [{ itemId: id, x: 0, y: 0, w: 1, h: 1, frame: 'none' }],
    background: '#fff',
    margin: 0,
    gap: 0,
    look: { mood: 'clean', strength: 0.5, brightness: 0, warmth: 0 },
    ...(n ? { pageNumber: n } : {}),
  });
  it('swaps photos, moves and removes pages, adds text and zooms', () => {
    const start = [pg('a', 1), pg('b', 2), pg('c', 3)];
    expect(
      applyOps(start, [{ type: 'swapPhotos', a: 1, b: 3 }]).pages.map((p) => p.cells[0]!.itemId),
    ).toEqual(['c', 'b', 'a']);
    const moved = applyOps(start, [{ type: 'movePage', to: 'start', page: 3 }]).pages;
    expect(moved.map((p) => p.cells[0]!.itemId)).toEqual(['c', 'a', 'b']);
    expect(moved.map((p) => p.pageNumber)).toEqual([1, 2, 3]);
    expect(applyOps(start, [{ type: 'removePage', page: 2 }]).pages).toHaveLength(2);
    expect(applyOps(start, [{ type: 'removePage' }]).notes[0]).toMatch(/which one/);
    const boxed = applyOps(start, [{ type: 'addText', text: 'Hi', page: 2 }]).pages;
    expect(boxed[1]!.boxes![0]!.text).toBe('Hi');
    const z = applyOps(start, [{ type: 'zoomPhoto', index: 2, factor: 1.3 }]).pages;
    expect(z[1]!.cells[0]!.crop!.zoom).toBeCloseTo(1.3);
    const round = applyOps(start, [{ type: 'shape', shape: 'circle' }]).pages;
    expect(round.every((p) => p.cells[0]!.shape === 'circle')).toBe(true);
  });
});
