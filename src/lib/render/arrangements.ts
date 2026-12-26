/**
 * Layouts that work on any page with a given number of photos, for the hand
 * editor's "Change layout". Each is a list of boxes (0..1) on the page's
 * inner area; the photos keep their order and style.
 */
import type { Cell, Page } from './recipe.ts';

type Box = Pick<Cell, 'x' | 'y' | 'w' | 'h'>;

const cols = (n: number, y = 0, h = 1): Box[] =>
  Array.from({ length: n }, (_, i) => ({ x: i / n, y, w: 1 / n, h }));
const rows = (n: number, x = 0, w = 1): Box[] =>
  Array.from({ length: n }, (_, i) => ({ x, y: i / n, w, h: 1 / n }));

/** Rows of photos, filled evenly (7 = 3 + 2 + 2). */
function grid(n: number, perRow: number): Box[] {
  const rowCount = Math.ceil(n / perRow);
  const base = Math.floor(n / rowCount);
  let extra = n % rowCount;
  const out: Box[] = [];
  for (let r = 0; r < rowCount; r++) {
    const k = base + (extra-- > 0 ? 1 : 0);
    out.push(...cols(k, r / rowCount, 1 / rowCount));
  }
  return out;
}

/** The layouts offered for n photos; always at least two. */
export function arrangementsFor(n: number): Box[][] {
  switch (n) {
    case 0:
      return [];
    case 1:
      return [
        [{ x: 0, y: 0, w: 1, h: 1 }],
        [{ x: 0.08, y: 0.08, w: 0.84, h: 0.84 }],
        [{ x: 0.12, y: 0.05, w: 0.76, h: 0.7 }],
      ];
    case 2:
      return [
        cols(2),
        rows(2),
        [
          { x: 0, y: 0, w: 0.62, h: 1 },
          { x: 0.62, y: 0.3, w: 0.38, h: 0.45 },
        ],
      ];
    case 3:
      return [
        [{ x: 0, y: 0, w: 0.6, h: 1 }, ...rows(2, 0.6, 0.4)],
        cols(3),
        rows(3),
        [{ x: 0, y: 0, w: 1, h: 0.6 }, ...cols(2, 0.6, 0.4)],
      ];
    case 4:
      return [
        grid(4, 2),
        [{ x: 0, y: 0, w: 1, h: 0.6 }, ...cols(3, 0.6, 0.4)],
        [{ x: 0, y: 0, w: 0.62, h: 1 }, ...rows(3, 0.62, 0.38)],
        cols(4),
      ];
    default:
      return [
        grid(n, n <= 6 ? 3 : n <= 8 ? 4 : 3),
        grid(n, 2),
        [
          { x: 0, y: 0, w: 1, h: 0.5 },
          ...grid(n - 1, 4).map((b) => ({ ...b, y: 0.5 + b.y / 2, h: b.h / 2 })),
        ],
      ];
  }
}

/** Which of `arrangementsFor` the page uses now, or -1 for a layout of its own. */
export function currentArrangement(page: Page): number {
  const list = arrangementsFor(page.cells.length);
  const near = (a: number, b: number) => Math.abs(a - b) < 0.01;
  return list.findIndex((boxes) =>
    boxes.every((b, i) => {
      const c = page.cells[i]!;
      return near(b.x, c.x) && near(b.y, c.y) && near(b.w, c.w) && near(b.h, c.h);
    }),
  );
}

/** The page with its photos in the next layout. Hand crops are cleared, as the shapes change. */
export function nextArrangement(page: Page): Page {
  const list = arrangementsFor(page.cells.length);
  if (list.length === 0) return page;
  const boxes = list[(currentArrangement(page) + 1) % list.length]!;
  return {
    ...page,
    cells: page.cells.map((c, i) => {
      const next: Cell = { ...c, ...boxes[i]! };
      delete next.crop;
      delete next.rotate;
      return next;
    }),
  };
}
