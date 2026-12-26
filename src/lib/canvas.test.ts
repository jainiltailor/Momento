import { describe, expect, it } from 'vitest';
import { createCanvas, releaseCanvas } from './canvas';

describe('releaseCanvas', () => {
  it('frees the pixels at once', () => {
    const c = createCanvas(1080, 1920);
    releaseCanvas(c);
    expect(c.width * c.height).toBeLessThanOrEqual(1);
  });
  it('ignores nothing', () => {
    expect(() => releaseCanvas(null)).not.toThrow();
  });
});
