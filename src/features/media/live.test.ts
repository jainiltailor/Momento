import { describe, expect, it } from 'vitest';
import { embeddedMp4Start, looksLikeMotionPhoto, pairLivePhotos } from './live.ts';

describe('Live Photos', () => {
  it('pairs a photo with a short clip of the same name in the same folder', () => {
    const pairs = pairLivePhotos([
      { id: 'p1', kind: 'image', name: 'IMG_0001.HEIC', folder: 'Trip' },
      { id: 'v1', kind: 'video', name: 'IMG_0001.MOV', folder: 'Trip', duration: 2.9 },
      { id: 'p2', kind: 'image', name: 'IMG_0002.JPG', folder: 'Trip' },
      { id: 'v2', kind: 'video', name: 'IMG_0002.MOV', folder: 'Trip', duration: 30 },
      { id: 'v3', kind: 'video', name: 'IMG_0001.MOV', folder: 'Other', duration: 3 },
    ]);
    expect(pairs).toEqual([['p1', 'v1']]);
  });
});

describe('Motion Photos', () => {
  it('finds the MP4 inside a JPEG', () => {
    const jpeg = new Uint8Array(1000).fill(0xff);
    const mp4 = new Uint8Array([
      0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x6d, 0x70, 0x34, 0x32, 0, 0, 0, 0,
    ]);
    const all = new Uint8Array(jpeg.length + mp4.length + 100);
    all.set(jpeg, 0);
    all.set(mp4, jpeg.length);
    expect(embeddedMp4Start(all)).toBe(1000);
    expect(embeddedMp4Start(jpeg)).toBe(-1);
    const head = new TextEncoder().encode('<x:xmpmeta GCamera:MotionPhoto="1">');
    expect(looksLikeMotionPhoto(head)).toBe(true);
    expect(looksLikeMotionPhoto(new TextEncoder().encode('plain jpeg'))).toBe(false);
  });
});
