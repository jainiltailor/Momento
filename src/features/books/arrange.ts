export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The largest box of an aspect inside another, centred. */
export function fitBox(box: Box, aspect: number, maxSide = Infinity): Box {
  let w = Math.min(box.w, box.h * aspect);
  let h = w / aspect;
  const over = Math.max(w, h) / maxSide;
  if (over > 1) {
    w /= over;
    h /= over;
  }
  return { x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h };
}

/**
 * Rows for a few things of different shapes: tries every number of columns
 * and keeps the one that shows them largest. Short last rows are centred.
 */
export function arrange(
  aspects: readonly number[],
  area: Box,
  gap: number,
  maxSide = Infinity,
): Box[] {
  let best: { score: number; boxes: Box[] } = { score: -1, boxes: [] };
  const n = aspects.length;
  for (let cols = 1; cols <= n; cols += 1) {
    const rows = Math.ceil(n / cols);
    const cw = (area.w - gap * (cols - 1)) / cols;
    const ch = (area.h - gap * (rows - 1)) / rows;
    if (cw <= 0 || ch <= 0) continue;
    const boxes = aspects.map((a, i) => {
      const row = Math.floor(i / cols);
      const inRow = row === rows - 1 ? n - row * cols : cols;
      const left = area.x + (area.w - (inRow * cw + (inRow - 1) * gap)) / 2;
      return fitBox(
        { x: left + (i % cols) * (cw + gap), y: area.y + row * (ch + gap), w: cw, h: ch },
        a,
        maxSide,
      );
    });
    const score = Math.min(...boxes.map((b) => b.w * b.h));
    if (score > best.score * 1.001) best = { score, boxes };
  }
  return best.boxes;
}
