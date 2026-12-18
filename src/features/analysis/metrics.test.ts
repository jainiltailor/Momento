import { describe, expect, it } from 'vitest';
import {
  differenceHash,
  flagsOf,
  hammingDistance,
  laplacianVariance,
  measure,
  qualityScore,
  toGray,
  type Pixels,
} from './metrics.ts';

function image(
  width: number,
  height: number,
  fn: (x: number, y: number) => [number, number, number],
): Pixels {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const [r, g, b] = fn(x, y);
      const p = (y * width + x) * 4;
      data[p] = r;
      data[p + 1] = g;
      data[p + 2] = b;
      data[p + 3] = 255;
    }
  }
  return { data, width, height };
}

const checker = image(64, 64, (x, y) =>
  ((x >> 2) + (y >> 2)) % 2 ? [230, 60, 60] : [20, 40, 200],
);
const flat = image(64, 64, () => [128, 128, 128]);
const smooth = image(64, 64, (x) => [x * 4, x * 4, x * 4]);

describe('metrics', () => {
  it('scores sharp detail above flat or smooth images', () => {
    const g = (p: Pixels) => laplacianVariance(toGray(p), p.width, p.height);
    expect(g(checker)).toBeGreaterThan(1000);
    expect(g(flat)).toBe(0);
    expect(g(smooth)).toBeLessThan(1);
  });

  it('flags dark, bright and blurry images', () => {
    expect(flagsOf(measure(image(32, 32, () => [5, 5, 5])))).toMatchObject({
      dark: true,
      blurry: true,
    });
    expect(flagsOf(measure(image(32, 32, () => [250, 250, 250])))).toMatchObject({ bright: true });
    expect(flagsOf(measure(checker))).toEqual({ blurry: false, dark: false, bright: false });
  });

  it('gives similar images close hashes and different images distant ones', () => {
    const scene = (lift: number) =>
      image(64, 64, (x, y) => {
        const v = Math.min(255, (y < 32 ? 255 - x * 3 : 40 + ((x * 7) % 90)) + lift);
        return [v, v, v];
      });
    const a = measure(scene(0)).hash;
    const brighter = measure(scene(12)).hash;
    const other = measure(image(64, 64, (x) => [x * 4, x * 4, x * 4])).hash;
    expect(a).toHaveLength(16);
    expect(hammingDistance(a, brighter)).toBeLessThanOrEqual(4);
    expect(hammingDistance(a, other)).toBeGreaterThan(10);
  });

  it('hashes a gradient predictably', () => {
    // Brightness rises left to right, so no cell is brighter than its right neighbour.
    expect(differenceHash(toGray(smooth), 64, 64)).toBe('0000000000000000');
  });

  it('rewards sharpness and faces in the quality score', () => {
    const sharp = measure(checker);
    const blurred = measure(smooth);
    expect(qualityScore(sharp)).toBeGreaterThan(qualityScore(blurred));
    expect(qualityScore(sharp, 2)).toBeGreaterThan(qualityScore(sharp, 0));
    expect(qualityScore(sharp)).toBeLessThanOrEqual(100);
  });
});
