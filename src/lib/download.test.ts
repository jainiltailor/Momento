import { unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { slugify, zipFiles } from './download.ts';

describe('download helpers', () => {
  it('slugifies titles', () => {
    expect(slugify("Riya's 21st — Goa!")).toBe('riyas-21st-goa');
    expect(slugify('   ')).toBe('momento');
    expect(slugify('Café Día')).toBe('cafe-dia');
  });

  it('zips files without loss', async () => {
    const zip = await zipFiles([
      { name: 'a.txt', blob: new Blob(['hello']) },
      { name: 'b.txt', blob: new Blob(['world']) },
    ]);
    const files = unzipSync(new Uint8Array(await zip.arrayBuffer()));
    expect(new TextDecoder().decode(files['a.txt'])).toBe('hello');
    expect(Object.keys(files)).toEqual(['a.txt', 'b.txt']);
  });
});
