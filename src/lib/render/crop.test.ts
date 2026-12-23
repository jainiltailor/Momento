import { describe, expect, it } from 'vitest';
import { cropCutsFaces, faceAwareCrop } from './crop.ts';

const face = (x: number, y: number, w = 0.1, h = 0.12) => ({ x, y, w, h, score: 0.9 });

describe('face-aware crops', () => {
  it('keeps the top of the head and room below the face', () => {
    // A landscape photo cropped to a square, face near the left.
    const c = faceAwareCrop(4000, 3000, 1, [face(0.1, 0.3)]);
    expect(c.sx).toBe(0);
    const faceTop = 0.3 * 3000;
    const faceH = 0.12 * 3000;
    expect(c.sy).toBeLessThanOrEqual(faceTop - faceH * 0.5);
  });

  it('keeps a whole group in a wide crop', () => {
    const faces = [face(0.1, 0.4), face(0.45, 0.42), face(0.8, 0.38)];
    const c = faceAwareCrop(4000, 3000, 16 / 9, faces);
    expect(c.sx).toBeLessThanOrEqual(0.1 * 4000);
    expect(c.sx + c.sw).toBeGreaterThanOrEqual(0.9 * 4000);
  });

  it('says when a crop would cut someone, so the whole photo is shown', () => {
    // A wide group squeezed into a tall slot cannot keep everyone.
    const faces = [face(0.05, 0.4), face(0.85, 0.4)];
    expect(cropCutsFaces(4000, 3000, 9 / 16, faces)).toBe(true);
    expect(cropCutsFaces(4000, 3000, 9 / 16, [face(0.45, 0.4)])).toBe(false);
    expect(cropCutsFaces(4000, 3000, 9 / 16, null)).toBe(false);
  });

  it('without faces, crops portraits from higher up', () => {
    const c = faceAwareCrop(3000, 4000, 1, null);
    expect(c.sy).toBeCloseTo((4000 - 3000) * 0.3);
  });
});
