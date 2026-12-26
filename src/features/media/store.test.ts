import { beforeEach, describe, expect, it } from 'vitest';
import { setMediaReader, sortByDate, totals, useMedia } from './store.ts';

const thumb = new Blob(['t'], { type: 'image/jpeg' });

beforeEach(() => {
  useMedia.getState().clear();
  setMediaReader({
    image: async (file) => {
      if (file.name.startsWith('bad')) throw new Error('nope');
      return {
        blob: file,
        width: 400,
        height: 300,
        takenAt: Date.UTC(2024, 0, Number(file.name[1])),
        thumb,
      };
    },
    video: async (file) => ({
      blob: file,
      width: 1080,
      height: 1920,
      duration: file.name.startsWith('long') ? 700 : 12,
      takenAt: null,
      thumb,
    }),
  });
});

const picked = (name: string, lastModified = 5) => ({
  file: new File(['abc'], name, { lastModified }),
  folder: '',
});

describe('media store', () => {
  it('reads files, removes unreadable and too-long videos, and reports them', async () => {
    await useMedia
      .getState()
      .addFiles([
        picked('p3.jpg'),
        picked('p1.jpg'),
        picked('bad.jpg'),
        picked('long.mp4'),
        picked('v.mp4'),
      ]);
    const { items, notices, pending } = useMedia.getState();
    expect(pending).toBe(0);
    expect(items.map((i) => i.name).sort()).toEqual(['p1.jpg', 'p3.jpg', 'v.mp4']);
    expect(items.every((i) => i.status === 'ready' && i.thumbUrl)).toBe(true);
    expect(items.find((i) => i.name === 'p1.jpg')?.orientation).toBe('landscape');
    expect(items.find((i) => i.name === 'v.mp4')?.dateSource).toBe('file');
    expect(notices.map((n) => n.text).join(' ')).toMatch(/up to 10 minutes/);
    expect(notices.map((n) => n.text).join(' ')).toMatch(/could not be opened/);
  });

  it('sorts by capture date and totals the library', async () => {
    await useMedia.getState().addFiles([picked('p3.jpg'), picked('p1.jpg'), picked('p2.jpg')]);
    const sorted = sortByDate(useMedia.getState().items);
    expect(sorted.map((i) => i.name)).toEqual(['p1.jpg', 'p2.jpg', 'p3.jpg']);
    expect(totals(sorted)).toMatchObject({ photos: 3, videos: 0, count: 3, bytes: 9 });
  });

  it('skips files already added', async () => {
    await useMedia.getState().addFiles([picked('p1.jpg')]);
    await useMedia.getState().addFiles([picked('p1.jpg')]);
    expect(useMedia.getState().items).toHaveLength(1);
    expect(useMedia.getState().notices.at(-1)?.text).toBe('1 file already added.');
  });

  it('clears everything, including reads still in flight', async () => {
    const run = useMedia.getState().addFiles([picked('p1.jpg'), picked('p2.jpg')]);
    useMedia.getState().clear();
    await run;
    expect(useMedia.getState().items).toEqual([]);
    expect(useMedia.getState().pending).toBe(0);
  });
});

describe('keep only some photos', () => {
  it('sets the rest aside and brings them back', async () => {
    await useMedia
      .getState()
      .addFiles([picked('p1.jpg', 1), picked('p2.jpg', 2), picked('p3.jpg', 3)]);
    const [a, b, c] = sortByDate(useMedia.getState().items);
    useMedia.getState().keepOnly([a!.id, c!.id]);
    expect(useMedia.getState().items.map((i) => i.id)).toEqual([a!.id, c!.id]);
    expect(useMedia.getState().setAside.map((i) => i.id)).toEqual([b!.id]);
    useMedia.getState().bringBack();
    expect(useMedia.getState().items).toHaveLength(3);
    expect(useMedia.getState().setAside).toHaveLength(0);
  });
});
