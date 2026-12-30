import { newId } from '../../lib/id.ts';
import { readImage } from '../media/read.ts';
import { orientationOf, type MediaItem } from '../media/types.ts';

/** What the user chose for the front of a book. */
export interface CoverChoice {
  /** A photo from the library, by id. */
  photoId: string | null;
  /** Or one uploaded only for the cover. */
  upload: MediaItem | null;
  title: string;
  subtitle: string;
}

export const NO_COVER: CoverChoice = { photoId: null, upload: null, title: '', subtitle: '' };

/** Read a photo that is only for the cover: it doesn't join the library. */
export async function readCoverPhoto(file: File): Promise<MediaItem> {
  const r = await readImage(file);
  return {
    id: newId('cover'),
    source: 'device',
    kind: 'image',
    file,
    blob: r.blob,
    name: file.name,
    size: file.size,
    folder: '',
    status: 'ready',
    takenAt: r.takenAt ?? file.lastModified,
    dateSource: r.takenAt ? 'metadata' : 'file',
    width: r.width,
    height: r.height,
    orientation: orientationOf(r.width, r.height),
    thumbUrl: URL.createObjectURL(r.thumb),
  };
}

/** The photo on the front: the user's, or the first one until they choose. */
export function coverItem(c: CoverChoice, items: readonly MediaItem[]): MediaItem | null {
  return c.upload ?? items.find((i) => i.id === c.photoId) ?? items[0] ?? null;
}
