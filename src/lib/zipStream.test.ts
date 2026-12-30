import { unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { ZipBuilder } from './zipStream.ts';

const bytesOf = (b: Blob) =>
  new Promise<Uint8Array>((resolve) => {
    const r = new FileReader();
    r.onload = () => resolve(new Uint8Array(r.result as ArrayBuffer));
    r.readAsArrayBuffer(b);
  });

const file = (data: number[]) =>
  ({ arrayBuffer: async () => new Uint8Array(data).buffer }) as unknown as Blob;

describe('ZipBuilder', () => {
  it('makes a ZIP that opens, with every file intact and names that never clash', async () => {
    const zip = new ZipBuilder();
    await zip.add('a.jpg', file([1, 2, 3]));
    await zip.add('a.jpg', file([4, 5]));
    await zip.add('b.jpg', file([6]));
    expect(zip.count).toBe(3);
    const out = unzipSync(await bytesOf(zip.finish()));
    expect(Object.keys(out)).toEqual(['a.jpg', 'a-2.jpg', 'b.jpg']);
    expect(Array.from(out['a.jpg']!)).toEqual([1, 2, 3]);
    expect(Array.from(out['a-2.jpg']!)).toEqual([4, 5]);
  });
});
