import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { decodeScaled, inTurn, keepCopy } from './decode.ts';

/** Stand-ins that count how many pictures are being opened at the same time, and which. */
const seen = { now: 0, most: 0, sizes: [] as number[] };
const copySize = 7;

class FakeCanvas {
  constructor(
    public width: number,
    public height: number,
  ) {}
  getContext() {
    return { drawImage: () => undefined };
  }
  convertToBlob() {
    return Promise.resolve(new Blob(['x'.repeat(copySize)], { type: 'image/jpeg' }));
  }
}

const phone = (on: boolean) =>
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: on && q.includes('coarse') }));

beforeEach(() => {
  Object.assign(seen, { now: 0, most: 0, sizes: [] });
  vi.stubGlobal('OffscreenCanvas', FakeCanvas);
  vi.stubGlobal('createImageBitmap', async (from: Blob) => {
    seen.now += 1;
    seen.most = Math.max(seen.most, seen.now);
    seen.sizes.push(from.size);
    await new Promise((r) => setTimeout(r, 2));
    seen.now -= 1;
    return { width: 4000, height: 3000, close: () => undefined };
  });
});
afterEach(() => vi.unstubAllGlobals());

const photo = () => new Blob(['p'.repeat(1000)], { type: 'image/jpeg' });

describe('opening photos on phones', () => {
  it('opens one at a time, and the original only once', async () => {
    phone(true);
    const blob = photo();
    await Promise.all([300, 600, 900, 1200].map((s) => decodeScaled(blob, 4000, 3000, s)));
    expect(seen.most).toBe(1);
    expect(seen.sizes.filter((s) => s === 1000)).toHaveLength(1);
    expect(seen.sizes.filter((s) => s === copySize)).toHaveLength(4);
  });
  it('never opens the original for a preview when it was copied while reading', async () => {
    phone(true);
    const blob = photo();
    await keepCopy(blob, {} as ImageBitmap, 4000, 3000);
    await decodeScaled(blob, 4000, 3000, 1000);
    expect(seen.sizes).toEqual([copySize]);
  });
  it('uses the original for 4K and print', async () => {
    phone(true);
    const blob = photo();
    await keepCopy(blob, {} as ImageBitmap, 4000, 3000);
    await decodeScaled(blob, 4000, 3000, 3840);
    expect(seen.sizes).toEqual([1000]);
  });
  it('carries on after a photo that cannot be opened', async () => {
    phone(true);
    const bad = inTurn(() => Promise.reject(new Error('broken')));
    const good = inTurn(() => Promise.resolve('ok'));
    await expect(bad).rejects.toThrow('broken');
    await expect(good).resolves.toBe('ok');
  });
  it('changes nothing on computers', async () => {
    phone(false);
    const blob = photo();
    await Promise.all([300, 600, 900].map((s) => decodeScaled(blob, 4000, 3000, s)));
    expect(seen.most).toBe(3);
    expect(seen.sizes).toEqual([1000, 1000, 1000]);
  });
});
