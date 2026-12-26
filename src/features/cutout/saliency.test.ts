import { describe, expect, it } from 'vitest';
import { saliencyMask } from './saliency.ts';

/** A blue sky with a brown tower in the middle, like a temple spire. */
function tower(w = 80, h = 120) {
  const px = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y += 1)
    for (let x = 0; x < w; x += 1) {
      const i = (y * w + x) * 4;
      const inTower = x > 30 && x < 50 && y > 30;
      px[i] = inTower ? 150 : 70;
      px[i + 1] = inTower ? 110 : 140;
      px[i + 2] = inTower ? 70 : 230;
      px[i + 3] = 255;
    }
  return { px, w, h };
}

describe('subject without a model', () => {
  it('finds a tower against the sky', () => {
    const { px, w, h } = tower();
    const m = saliencyMask(px, w, h)!;
    expect(m).not.toBeNull();
    expect(m.alpha[60 * w + 40]).toBeGreaterThan(200);
    expect(m.alpha[10 * w + 10]).toBeLessThan(30);
  });

  it('gives up on a plain picture', () => {
    const px = new Uint8ClampedArray(40 * 40 * 4).fill(128);
    expect(saliencyMask(px, 40, 40)).toBeNull();
  });
});
