import { describe, expect, it } from 'vitest';
import { readMp4CreationTime } from './mp4Date.ts';

function box(type: string, body: Uint8Array): Uint8Array {
  const out = new Uint8Array(8 + body.length);
  new DataView(out.buffer).setUint32(0, out.length);
  for (let i = 0; i < 4; i += 1) out[4 + i] = type.charCodeAt(i);
  out.set(body, 8);
  return out;
}

function mvhd(seconds1904: number, version = 0): Uint8Array {
  const body = new Uint8Array(version === 1 ? 32 : 20);
  const v = new DataView(body.buffer);
  v.setUint8(0, version);
  if (version === 1) v.setBigUint64(4, BigInt(seconds1904));
  else v.setUint32(4, seconds1904);
  return box('mvhd', body);
}

const concat = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
};

const when = Date.UTC(2024, 5, 15, 12, 0, 0);
const secs = when / 1000 + 2082844800;

describe('readMp4CreationTime', () => {
  it('finds mvhd inside moov after other boxes', async () => {
    const file = concat(
      box('ftyp', new Uint8Array(12)),
      box('mdat', new Uint8Array(64)),
      box('moov', concat(box('udta', new Uint8Array(4)), mvhd(secs))),
    );
    expect(await readMp4CreationTime(new Blob([file]))).toBe(when);
  });

  it('reads version 1 (64-bit) times', async () => {
    const file = concat(box('ftyp', new Uint8Array(4)), box('moov', mvhd(secs, 1)));
    expect(await readMp4CreationTime(new Blob([file]))).toBe(when);
  });

  it('returns null for missing or zero dates and for non-MP4 data', async () => {
    expect(await readMp4CreationTime(new Blob([concat(box('moov', mvhd(0)))]))).toBeNull();
    expect(await readMp4CreationTime(new Blob(['not a video at all']))).toBeNull();
  });
});
