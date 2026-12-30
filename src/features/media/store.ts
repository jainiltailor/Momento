import { create } from 'zustand';
import { mapLimit } from '../../lib/concurrency.ts';
import { newId } from '../../lib/id.ts';
import type { PhotoEdit } from '../crop/geometry.ts';
import { pictureChanged } from './changed.ts';
import type { PickedFile } from './collect.ts';
import { describeRejections, fileKey, MAX_VIDEO_SECONDS, planSelection } from './limits.ts';
import { readImage, readVideo, type ReadResult } from './read.ts';
import { orientationOf, type MediaItem, type MediaSource } from './types.ts';
import { embeddedMp4Start, looksLikeMotionPhoto, pairLivePhotos } from './live.ts';

export interface Notice {
  id: string;
  text: string;
  tone: 'info' | 'warn';
}

/** Reads the actual files. Swappable so the store can be tested without a browser. */
export interface MediaReader {
  image: (file: File) => Promise<ReadResult>;
  video: (file: File) => Promise<ReadResult>;
}

interface MediaState {
  items: MediaItem[];
  notices: Notice[];
  /** Number of files still being read. */
  pending: number;
  addFiles: (picked: readonly PickedFile[], source?: MediaSource) => Promise<void>;
  /** A photo was cropped, or (without `edit`) put back as it was added. */
  setPicture: (
    id: string,
    next: { blob: Blob; width: number; height: number; thumb: Blob; edit?: PhotoEdit },
  ) => void;
  remove: (id: string) => void;
  /**
   * Keep only these photos and videos (with their Live Photo clips). The rest
   * are set aside in memory, so `bringBack` can return them.
   */
  keepOnly: (ids: readonly string[]) => void;
  /** Photos set aside by keepOnly, still in memory. */
  setAside: MediaItem[];
  bringBack: () => void;
  dismissNotice: (id: string) => void;
  /** Forget everything and free memory. */
  clear: () => void;
}

const READ_CONCURRENCY = 3;
let reader: MediaReader = { image: readImage, video: readVideo };
let generation = 0;

export function setMediaReader(next: MediaReader) {
  reader = next;
}

function revoke(item: MediaItem) {
  if (item.thumbUrl) URL.revokeObjectURL(item.thumbUrl);
}

/**
 * Join Live Photos (photo + short clip with the same name) and pull the clip
 * out of Motion Photos. The clips stay hidden from the library.
 */
async function findLive(gen: number) {
  const st = useMedia.getState();
  const ready = st.items.filter((i) => i.status === 'ready');
  const pairs = pairLivePhotos(
    ready.map((i) => ({
      id: i.id,
      kind: i.kind,
      name: i.name,
      folder: i.folder,
      duration: i.duration,
      paired: !!(i.live || i.liveOf),
    })),
  );
  if (pairs.length) {
    const photo = new Map(pairs.map(([p, v]) => [p, v]));
    const clip = new Map(pairs.map(([p, v]) => [v, p]));
    useMedia.setState((s) => ({
      items: s.items.map((i) =>
        photo.has(i.id)
          ? { ...i, live: photo.get(i.id) }
          : clip.has(i.id)
            ? { ...i, liveOf: clip.get(i.id) }
            : i,
      ),
    }));
  }
  // Motion Photos: JPEGs that say so, with an MP4 inside.
  const jpegs = useMedia
    .getState()
    .items.filter(
      (i) => i.kind === 'image' && i.status === 'ready' && !i.live && /\.jpe?g$/i.test(i.name),
    );
  for (const img of jpegs) {
    try {
      const head = new Uint8Array(await img.file.slice(0, 96 * 1024).arrayBuffer());
      if (!looksLikeMotionPhoto(head)) continue;
      const bytes = new Uint8Array(await img.file.arrayBuffer());
      const at = embeddedMp4Start(bytes);
      if (at < 0) continue;
      const file = new File([bytes.slice(at)], `${img.name.replace(/\.[^.]+$/, '')}.motion.mp4`, {
        type: 'video/mp4',
        lastModified: img.takenAt,
      });
      const r = await reader.video(file);
      if (gen !== generation) return;
      const clip: MediaItem = {
        id: newId('m'),
        source: img.source,
        kind: 'video',
        file,
        blob: r.blob,
        name: file.name,
        // The clip is part of the photo's file, so it doesn't count again.
        size: 0,
        folder: img.folder,
        status: 'ready',
        takenAt: img.takenAt,
        dateSource: img.dateSource,
        width: r.width,
        height: r.height,
        orientation: orientationOf(r.width, r.height),
        duration: r.duration,
        thumbUrl: URL.createObjectURL(r.thumb),
        liveOf: img.id,
      };
      useMedia.setState((s) => ({
        items: [...s.items.map((i) => (i.id === img.id ? { ...i, live: clip.id } : i)), clip],
      }));
    } catch {
      // Not a readable Motion Photo: keep the still.
    }
  }
}

/** Items shown in the library and used by posts and albums (Live Photo clips are hidden). */
export const visible = (items: readonly MediaItem[]) => items.filter((i) => !i.liveOf);

export const useMedia = create<MediaState>((set, get) => ({
  items: [],
  notices: [],
  pending: 0,
  setAside: [],

  async addFiles(picked, source = 'device') {
    const gen = generation;
    const { items } = get();
    const plan = planSelection(
      {
        count: items.length,
        bytes: items.reduce((sum, i) => sum + i.size, 0),
        keys: new Set(items.map((i) => fileKey(i.file))),
      },
      picked.map((p) => p.file),
    );

    const folderOf = new Map(picked.map((p) => [p.file, p.folder]));
    const fresh: MediaItem[] = plan.accepted.map(({ file, kind }) => ({
      id: newId('m'),
      source,
      kind,
      file,
      blob: file,
      name: file.name,
      size: file.size,
      folder: folderOf.get(file) ?? '',
      status: 'reading',
      takenAt: file.lastModified || Date.now(),
      dateSource: 'file',
      width: 0,
      height: 0,
      orientation: 'square',
    }));

    const notices = describeRejections(plan.rejected).map<Notice>((text) => ({
      id: newId('n'),
      text,
      tone: 'warn',
    }));
    set((s) => ({
      items: [...s.items, ...fresh],
      notices: [...s.notices, ...notices],
      pending: s.pending + fresh.length,
    }));

    const failed: string[] = [];
    const tooLong: string[] = [];

    await mapLimit(fresh, READ_CONCURRENCY, async (item) => {
      try {
        const result = await (item.kind === 'image'
          ? reader.image(item.file)
          : reader.video(item.file));
        if (gen !== generation) return;
        if (item.kind === 'video' && (result.duration ?? 0) > MAX_VIDEO_SECONDS) {
          tooLong.push(item.name);
          set((s) => ({ items: s.items.filter((i) => i.id !== item.id) }));
          return;
        }
        const thumbUrl = URL.createObjectURL(result.thumb);
        set((s) => ({
          items: s.items.map((i) =>
            i.id === item.id
              ? {
                  ...i,
                  status: 'ready',
                  blob: result.blob,
                  width: result.width,
                  height: result.height,
                  orientation: orientationOf(result.width, result.height),
                  duration: result.duration,
                  takenAt: result.takenAt ?? i.takenAt,
                  dateSource: result.takenAt ? 'metadata' : 'file',
                  thumbUrl,
                  convertedFromHeic: result.convertedFromHeic,
                  ...(result.gps ? { gps: result.gps } : {}),
                }
              : i,
          ),
        }));
      } catch {
        if (gen !== generation) return;
        failed.push(item.name);
        set((s) => ({ items: s.items.filter((i) => i.id !== item.id) }));
      } finally {
        if (gen === generation) set((s) => ({ pending: Math.max(0, s.pending - 1) }));
      }
    });

    if (gen !== generation) return;
    await findLive(gen);
    if (gen !== generation) return;
    const extra: Notice[] = [];
    if (tooLong.length) {
      extra.push({
        id: newId('n'),
        tone: 'warn',
        text: `${tooLong.length === 1 ? '1 video' : `${tooLong.length} videos`} skipped: videos can be up to 10 minutes long.`,
      });
    }
    if (failed.length) {
      extra.push({
        id: newId('n'),
        tone: 'warn',
        text: `${failed.length === 1 ? '1 file' : `${failed.length} files`} could not be opened in this browser: ${failed.slice(0, 3).join(', ')}${failed.length > 3 ? '…' : ''}`,
      });
    }
    if (extra.length) set((s) => ({ notices: [...s.notices, ...extra] }));
  },

  setPicture(id, { blob, width, height, thumb, edit }) {
    const old = get().items.find((i) => i.id === id);
    if (!old) return;
    // First, so that what is worked out again starts from the new picture.
    pictureChanged(id);
    const thumbUrl = URL.createObjectURL(thumb);
    const uncropped = old.uncropped ?? { blob: old.blob, width: old.width, height: old.height };
    set((s) => ({
      items: s.items.map((i) =>
        i.id === id
          ? {
              ...i,
              blob,
              width,
              height,
              orientation: orientationOf(width, height),
              thumbUrl,
              edit,
              uncropped: edit ? uncropped : undefined,
              rev: (i.rev ?? 0) + 1,
            }
          : i,
      ),
    }));
    // Pictures on screen may still be loading the old one.
    if (old.thumbUrl) setTimeout(() => URL.revokeObjectURL(old.thumbUrl!), 5000);
  },

  remove(id) {
    const item = get().items.find((i) => i.id === id);
    if (item) revoke(item);
    // A Live Photo's clip goes with it.
    const clip = item?.live ? get().items.find((i) => i.id === item.live) : undefined;
    if (clip) revoke(clip);
    set((s) => ({ items: s.items.filter((i) => i.id !== id && i.id !== clip?.id) }));
  },

  keepOnly(ids) {
    const keep = new Set(ids);
    for (const i of get().items) if (keep.has(i.id) && i.live) keep.add(i.live);
    const items = get().items;
    const kept = items.filter((i) => keep.has(i.id));
    const aside = items.filter((i) => !keep.has(i.id));
    if (!aside.length) return;
    set((s) => ({ items: kept, setAside: [...s.setAside, ...aside] }));
  },

  bringBack() {
    const back = get().setAside;
    if (!back.length) return;
    set((s) => ({ items: [...s.items, ...back], setAside: [] }));
  },

  dismissNotice(id) {
    set((s) => ({ notices: s.notices.filter((n) => n.id !== id) }));
  },

  clear() {
    generation += 1;
    get().items.forEach(revoke);
    get().setAside.forEach(revoke);
    set({ items: [], notices: [], pending: 0, setAside: [] });
  },
}));

/** Items in capture order, oldest first. */
export function sortByDate(items: readonly MediaItem[]): MediaItem[] {
  return [...items].sort((a, b) => a.takenAt - b.takenAt || a.name.localeCompare(b.name));
}

export function totals(items: readonly MediaItem[]) {
  let photos = 0;
  let videos = 0;
  let bytes = 0;
  for (const i of visible(items)) {
    if (i.kind === 'image') photos += 1;
    else videos += 1;
    bytes += i.size;
  }
  return { photos, videos, bytes, count: items.length };
}
