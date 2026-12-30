import { beforeEach, describe, expect, it } from 'vitest';
import type { MediaItem } from '../media/types.ts';
import { labelOf, type PhotoLabel } from '../notes/store.ts';
import { AIRMAIL_DEFAULT, borderFrom, companion, contrast, photoInks, textInk } from './colors.ts';
import { stampFileName, zipStamps } from './download.ts';
import { edgePoints, hashId, photoCrop, sharpness } from './geometry.ts';
import { pickSpot } from './postmark.ts';
import { toneCurve } from './print.ts';
import { styleOf, useStamps } from './store.ts';
import { canSpace, graphemes } from './text.ts';
import { DEFAULT_STYLE, DESIGNS, isLandscape, LONG_4K, stampSize } from './types.ts';

const pixels = (...colors: Array<[number, number, number]>) =>
  colors.flatMap(([r, g, b]) => [r, g, b, 255]);

describe('stamp size and edge', () => {
  it('is 4K on the long side, 4:5, and under the canvas limit of older iPhones', () => {
    expect(stampSize(LONG_4K, false)).toEqual({ width: 3072, height: 3840 });
    expect(stampSize(LONG_4K, true)).toEqual({ width: 3840, height: 3072 });
    expect(3072 * 3840).toBeLessThan(16_777_216);
  });

  it('keeps every hole and tooth inside the stamp, the same each time', () => {
    const a = edgePoints(3072, 3840, 128, 7);
    expect(a).toEqual(edgePoints(3072, 3840, 128, 7));
    expect(a).not.toEqual(edgePoints(3072, 3840, 128, 8));
    for (const [x, y] of a) {
      expect(x).toBeGreaterThanOrEqual(-0.001);
      expect(x).toBeLessThanOrEqual(3072.001);
      expect(y).toBeGreaterThanOrEqual(-0.001);
      expect(y).toBeLessThanOrEqual(3840.001);
    }
  });

  it('follows the photo unless a direction is chosen', () => {
    expect(isLandscape('auto', 4032, 3024)).toBe(true);
    expect(isLandscape('auto', 3000, 3000)).toBe(false);
    expect(isLandscape('portrait', 4032, 3024)).toBe(false);
  });
});

describe('the photo in its window', () => {
  it('keeps the window shape and stays inside the photo at any position and zoom', () => {
    for (const zoom of [1, 1.7, 3])
      for (const x of [0, 0.5, 1]) {
        const c = photoCrop(4000, 3000, 0.9, null, { x, y: 1 - x }, zoom);
        expect(c.sw / c.sh).toBeCloseTo(0.9, 5);
        expect(c.sx).toBeGreaterThanOrEqual(0);
        expect(c.sy).toBeGreaterThanOrEqual(0);
        expect(c.sx + c.sw).toBeLessThanOrEqual(4000.001);
        expect(c.sy + c.sh).toBeLessThanOrEqual(3000.001);
      }
  });

  it('says when a photo is too small for true 4K', () => {
    expect(sharpness(3000, 3300)).toBe('4k');
    expect(sharpness(1600, 3300)).toBe('enlarged');
    expect(sharpness(700, 3300)).toBe('low');
  });
});

describe('place and date', () => {
  const taken = new Date(2026, 4, 3, 10).getTime();
  it('prints the date only when it comes from the photo itself', () => {
    expect(labelOf({ takenAt: taken, dateSource: 'metadata' }).date).toEqual({
      day: 3,
      month: 'May',
      year: 2026,
    });
    expect(labelOf({ takenAt: taken, dateSource: 'file' }).date).toBeNull();
  });
  it('leaves the place blank until there is one', () => {
    expect(labelOf({ takenAt: taken, dateSource: 'file' }).place).toBe('');
    expect(
      labelOf(
        { takenAt: taken, dateSource: 'file' },
        { place: { name: ' Surat ', region: '', country: '' } },
      ).place,
    ).toBe('Surat');
  });
});

describe('Airmail colours', () => {
  it('takes the two clearest colours from a photo', () => {
    const photo = pixels(...Array<[number, number, number]>(60).fill([30, 90, 200]), [220, 90, 30]);
    const more = pixels(...Array<[number, number, number]>(20).fill([220, 90, 30]));
    const b = borderFrom(photoInks([...photo, ...more]));
    expect(b.main).not.toBe(b.second);
    expect(contrast(b.main, '#f6f1e4')).toBeGreaterThan(3);
  });
  it('falls back to red and blue for black and white photos', () => {
    expect(borderFrom(photoInks(pixels([20, 20, 20], [200, 200, 200])))).toEqual(AIRMAIL_DEFAULT);
  });
  it('keeps text readable when a pale colour is picked', () => {
    expect(contrast(textInk('#ffe066'), '#f6f1e4')).toBeGreaterThanOrEqual(4.5);
    expect(textInk('#1d1d22')).toBe('#1d1d22');
  });
  it('suggests a second stripe that differs', () => {
    expect(companion('#0f6b63')).not.toBe('#0f6b63');
    expect(companion('#1d1d22')).toBe('#8b8a86');
  });
});

describe('postmark place', () => {
  const flat = (w: number, h: number, l: number) =>
    Array.from({ length: w * h }, () => [l, l, l, 255]).flat();
  const spots = [
    { x: 0.75, y: 0.2 },
    { x: 0.25, y: 0.2 },
    { x: 0.75, y: 0.8 },
  ];
  it('uses the usual corner when all are alike', () => {
    expect(pickSpot(flat(40, 50, 220), 40, 50, spots, 0.16, [])).toMatchObject({ x: 0.75, y: 0.2 });
  });
  it('moves away from a face', () => {
    const s = pickSpot(flat(40, 50, 220), 40, 50, spots, 0.16, [
      { x: 0.55, y: 0.05, w: 0.35, h: 0.3 },
    ]);
    expect(s.y).toBe(0.8);
  });
  it('switches to pale ink on dark photos', () => {
    expect(pickSpot(flat(40, 50, 30), 40, 50, spots, 0.16, []).pale).toBe(true);
    expect(pickSpot(flat(40, 50, 220), 40, 50, spots, 0.16, []).pale).toBe(false);
  });
});

describe('engraving tone', () => {
  it('opens up night photos and deepens pale ones', () => {
    const night = toneCurve(Array.from({ length: 100 }, (_, i) => 0.05 + (i / 100) ** 3 * 0.6));
    const fog = toneCurve(Array.from({ length: 100 }, (_, i) => 0.6 + Math.sqrt(i / 100) * 0.35));
    expect(night.gamma).toBeLessThan(1);
    expect(fog.gamma).toBeGreaterThan(night.gamma);
  });
});

describe('text', () => {
  it('spaces Latin letters but never pulls joined scripts apart', () => {
    expect(canSpace('SÃO PAULO')).toBe(true);
    expect(canSpace('સુરત')).toBe(false);
    expect(graphemes('é')).toHaveLength(1);
  });
});

describe('choosing designs', () => {
  beforeEach(() => useStamps.getState().reset());
  const style = (id: string) => styleOf(useStamps.getState(), id);

  it('offers seven designs', () => {
    expect(DESIGNS).toHaveLength(7);
    expect(DESIGNS.filter((d) => d.markOnly)).toHaveLength(2);
  });

  it('changes all stamps, then one on its own', () => {
    const s = useStamps.getState();
    s.change({ design: 'airmail' });
    s.toggle('a');
    s.change({ design: 'engraved' });
    expect(style('a').design).toBe('engraved');
    expect(style('b').design).toBe('airmail');
  });

  it('a change for all replaces earlier single changes, and undo brings them back', () => {
    const s = useStamps.getState();
    s.select(['a']);
    s.change({ design: 'modern', zoom: 2 });
    s.select([]);
    s.change({ design: 'heritage' });
    expect(style('a')).toMatchObject({ design: 'heritage', zoom: 2 });
    s.undo();
    expect(style('a').design).toBe('modern');
    s.undo();
    expect(style('a')).toEqual(DEFAULT_STYLE);
  });

  it('mixes designs without giving two neighbours the same one', () => {
    const ids = Array.from({ length: 30 }, (_, i) => `p${i}`);
    useStamps.getState().shuffle(ids);
    ids.slice(1).forEach((id, i) => expect(style(id).design).not.toBe(style(ids[i]!).design));
  });

  it('gives each photo its own steady seed', () => {
    expect(hashId('m1')).toBe(hashId('m1'));
    expect(hashId('m1')).not.toBe(hashId('m2'));
  });
});

describe('downloading every stamp', () => {
  const item = (id: string) => ({ id, name: `${id}.jpg` }) as MediaItem;
  const label: PhotoLabel = {
    place: 'São Paulo',
    region: '',
    country: 'Brazil',
    date: { day: 3, month: 'May', year: 2026 },
  };
  const blob = (size: number) =>
    ({ size, arrayBuffer: async () => new ArrayBuffer(size) }) as unknown as Blob;

  it('names files in order, by place and date, and copes with blanks', () => {
    expect(stampFileName(11, label, 'jpg')).toBe('012-sao-paulo-2026-05-03.jpg');
    expect(stampFileName(0, { place: '', region: '', country: '', date: null }, 'png')).toBe(
      '001.png',
    );
  });

  it('splits a large set into parts and loses none, even if one stamp fails', async () => {
    const parts: number[] = [];
    let last = false;
    const failed = await zipStamps({
      items: ['a', 'b', 'c', 'd', 'e', 'f'].map(item),
      styleFor: () => DEFAULT_STYLE,
      labelFor: () => label,
      format: 'jpg',
      signal: new AbortController().signal,
      maxBytes: 2600,
      onProgress: () => undefined,
      onPart: async (p) => {
        parts.push(p.stamps);
        last = p.last;
        return true;
      },
      make: async (i) => {
        if (i.id === 'c') throw new Error('broken');
        return blob(1000);
      },
    });
    expect(failed).toBe(1);
    expect(parts.reduce((a, b) => a + b, 0)).toBe(5);
    expect(parts.length).toBeGreaterThan(1);
    expect(last).toBe(true);
  });
});
