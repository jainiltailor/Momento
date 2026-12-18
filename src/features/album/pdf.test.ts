import { describe, expect, it } from 'vitest';
import { NEUTRAL_LOOK, type Page } from '../../lib/render/recipe.ts';
import { pageMm } from './layouts.ts';
import { MAX_CANVAS_PIXELS, mmToPt, mmToPx, pageDpi, pagePixels, withBleed } from './pdf.ts';

describe('album pdf sizes', () => {
  it('converts millimetres', () => {
    expect(mmToPt(25.4)).toBeCloseTo(72);
    expect(mmToPx(25.4, 300)).toBe(300);
  });

  it('swaps width and height for landscape, except for squares', () => {
    expect(pageMm('a4', 'landscape')).toEqual({ w: 297, h: 210 });
    expect(pageMm('a3')).toEqual({ w: 297, h: 420 });
    expect(pageMm('square', 'landscape')).toEqual({ w: 210, h: 210 });
  });

  it('adds 3 mm bleed on every side for print at 300 DPI', () => {
    expect(pagePixels(pageMm('a4'), 'print')).toEqual({ width: 2551, height: 3579, dpi: 300 });
    expect(pagePixels(pageMm('a4', 'landscape'), 'print')).toMatchObject({
      width: 3579,
      height: 2551,
    });
    expect(pagePixels(pageMm('a4'), 'digital')).toEqual({ width: 1240, height: 1754, dpi: 150 });
  });

  it('lowers the DPI of very large pages to stay within canvas limits', () => {
    const a3 = pagePixels(pageMm('a3'), 'print');
    expect(a3.dpi).toBeLessThan(300);
    expect(a3.dpi).toBeGreaterThanOrEqual(270);
    expect(a3.width * a3.height).toBeLessThanOrEqual(MAX_CANVAS_PIXELS);
    expect(pageDpi(pageMm('a5'), 'print')).toBe(300);
  });

  it('keeps margined content inside the trim and lets full-bleed pages run into the bleed', () => {
    const page: Page = { cells: [], background: '#fff', margin: 0.1, gap: 0, look: NEUTRAL_LOOK };
    // 0.1 of 210 mm = 21 mm, plus 3 mm bleed, over 216 mm.
    expect(withBleed(page, pageMm('a4')).margin).toBeCloseTo(24 / 216);
    expect(withBleed({ ...page, margin: 0 }, pageMm('a4')).margin).toBe(0);
  });
});
