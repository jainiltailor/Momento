import { describe, expect, it } from 'vitest';
import { inpaint, maskBounds, maskCoverage, strokesToHole } from './mask.ts';

describe('subject masks', () => {
  it('finds the box around the subject', () => {
    const w = 10;
    const h = 8;
    const a = new Uint8Array(w * h);
    for (let y = 2; y <= 5; y++) for (let x = 3; x <= 6; x++) a[y * w + x] = 255;
    expect(maskBounds(a, w, h)).toEqual({ x: 3, y: 2, w: 4, h: 4 });
    expect(maskCoverage(a)).toBeCloseTo(16 / 80);
    expect(maskBounds(new Uint8Array(4), 2, 2)).toBeNull();
  });
});

describe('removing things from photos', () => {
  it('fills a hole from its surroundings', () => {
    const w = 32;
    const h = 32;
    const px = new Uint8ClampedArray(w * h * 4);
    // A left-to-right gradient with a black blob in the middle.
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        px[i] = x * 8;
        px[i + 1] = 100;
        px[i + 2] = 200;
        px[i + 3] = 255;
      }
    const hole = strokesToHole([{ x: 0.5, y: 0.5, r: 0.12 }], w, h);
    for (let i = 0; i < w * h; i++) if (hole[i]) px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = 0;
    inpaint(px, w, h, hole);
    const c = (16 * w + 16) * 4;
    expect(px[c + 1]).toBeGreaterThan(90);
    expect(px[c + 2]).toBeGreaterThan(180);
    // The gradient carries on roughly through the filled part.
    expect(Math.abs(px[c]! - 16 * 8)).toBeLessThan(40);
    // Pixels outside the hole are untouched.
    expect(px[0]).toBe(0);
    expect(px[(5 * w + 30) * 4]).toBe(240);
  });
});
