/**
 * One upload, six outputs: make every module's options at once, and download
 * everything made so far in one ZIP. The modules are imported on demand so the
 * first page load stays small.
 */
import { downloadBlob, slugify } from '../../lib/download.ts';
import { lowMemoryDevice } from '../../lib/device.ts';
import { ensureFonts } from '../../lib/render/fonts.ts';
import { shedMemory } from '../../lib/memory.ts';
import { ZipBuilder } from '../../lib/zipStream.ts';
import { useMedia } from '../media/store.ts';
import { useUnsaved } from '../output/unsaved.ts';
import { useProject } from '../project/store.ts';
import { bringUpToDate, usePhotoChange, type Maker } from './upToDate.ts';
import type { PageOrientation, PageSize } from '../album/layouts.ts';

export type ModuleId = 'post' | 'album' | 'story' | 'image' | 'stamps' | 'journal';
export type ModuleStatus = 'new' | 'ready' | 'saved' | 'stale';

/** A module is new until it has options, ready while they are not downloaded, then saved. */
export function statusOf(pending: Record<string, boolean>, id: ModuleId): ModuleStatus {
  if (pending[id] === undefined) return 'new';
  return pending[id] ? 'ready' : 'saved';
}

/**
 * On phones, a short pause between modules lets the browser free the last
 * module's canvases and photos before the next starts. Without it, making
 * three modules back to back can pass a phone's memory limit, and the
 * browser reloads the tab (everything is lost, as nothing is stored).
 */
export async function breathe(ms = lowMemoryDevice() ? 600 : 0): Promise<void> {
  if (ms <= 0) return;
  // Decoded photos and models of the part that is done.
  await shedMemory();
  await new Promise<void>((resolve) => {
    const idle = (globalThis as { requestIdleCallback?: (cb: () => void, o?: object) => void })
      .requestIdleCallback;
    setTimeout(() => (idle ? idle(() => resolve(), { timeout: 1000 }) : resolve()), ms);
  });
}

/** What only the user can decide before the rest can be made. */
export interface StillNeeds {
  /** The story waits for a song, or "No music". */
  music: boolean;
  /** The journal waits for a page size and direction. */
  page: boolean;
  /** Changed by hand, so not made again with photos added since. */
  kept: Maker[];
}

/**
 * Make everything that isn't started yet with default answers: posts, album,
 * story image and stamps, the journal once its page is chosen, and the story
 * once its music is decided.
 */
export async function makeAll(): Promise<StillNeeds> {
  await ensureFonts();
  if (lowMemoryDevice()) {
    // Phones do one thing at a time: finish looking at the photos, let those models go, then draw.
    const { whenChecked } = await import('../analysis/store.ts');
    const ids = useMedia.getState().items.filter((i) => i.status === 'ready' && i.kind === 'image');
    await whenChecked(
      ids.map((i) => i.id),
      90_000,
    );
    await shedMemory();
  }
  // Photos added since: what was made before gets them too.
  const kept = await bringUpToDate();
  const pending = useUnsaved.getState().pending;
  if (pending.post === undefined) {
    const { generatePosts } = await import('../post/store.ts');
    await generatePosts();
    await breathe();
  }
  if (pending.album === undefined) {
    const { generateAlbums } = await import('../album/store.ts');
    await generateAlbums();
    await breathe();
  }
  if (pending.image === undefined) {
    const { generateImages } = await import('../image/store.ts');
    await generateImages();
    await breathe();
  }
  if (pending.stamps === undefined) useUnsaved.getState().mark('stamps', true);
  let page = false;
  if (pending.journal === undefined) {
    const { useJournal } = await import('../journal/store.ts');
    const { trimOf } = await import('../books/size.ts');
    page = !trimOf(useJournal.getState().size);
    if (!page) {
      useJournal.getState().set({ step: 'preview', page: 0 });
      useUnsaved.getState().mark('journal', true);
    }
  }
  if (pending.story !== undefined) return { music: false, page, kept };
  const { useMusic } = await import('../music/store.ts');
  const m = useMusic.getState();
  if (m.status === 'ready' || m.skipped) {
    const { generateStories } = await import('../story/store.ts');
    generateStories();
    return { music: false, page, kept };
  }
  return { music: true, page, kept };
}

export interface EverythingResult {
  included: string[];
  skipped: string[];
  /** Changed by hand, so without photos added since. */
  kept: Maker[];
}

/** More 4K stamps than this don't fit in one ZIP with everything else. */
export const stampsFit = (count: number, limit: number, each: number) => count * each <= limit;

/**
 * One ZIP with what has been made: post slides, story image, album, stamps in
 * 4K, stamp book and journal (as digital PDFs) and the story MP4. Files go in
 * one at a time, so phones don't have to hold them all.
 */
export async function downloadEverything(
  onProgress: (text: string) => void,
): Promise<EverythingResult> {
  const kept = await bringUpToDate((m) => onProgress(`Adding your new photos: ${m}…`));
  const pending = useUnsaved.getState().pending;
  const zip = new ZipBuilder();
  const included: string[] = [];
  const skipped: string[] = [];
  const title = useProject.getState().hints.title;

  if (pending.post !== undefined) {
    const { usePostOutput } = await import('../post/store.ts');
    const { postFiles } = await import('../post/download.ts');
    const s = usePostOutput.getState();
    const v = s.variants.find((x) => x.id === s.selected) ?? s.variants[0];
    if (v) {
      onProgress('Post: rendering slides…');
      for (const f of await postFiles(v, (t) => onProgress(`Post: ${t}`)))
        await zip.add(`post/${f.name}`, f);
      included.push('post');
      s.markSaved();
    }
  }
  if (pending.image !== undefined) {
    const { useImageOutput } = await import('../image/store.ts');
    const { renderFull } = await import('../output/outputStore.ts');
    const s = useImageOutput.getState();
    const v = s.variants.find((x) => x.id === s.selected) ?? s.variants[0];
    if (v) {
      onProgress('Story image: rendering…');
      const [blob] = await renderFull(v.pages, 1440, 2560);
      if (blob) await zip.add(`${slugify(title || 'momento')}-story-image.jpg`, blob);
      included.push('image');
      s.markSaved();
    }
  }
  if (pending.album !== undefined) {
    const { useAlbumOutput, currentAlbumAnswers } = await import('../album/store.ts');
    const { buildAlbumPdf } = await import('../album/pdf.ts');
    const { pageMm } = await import('../album/layouts.ts');
    const s = useAlbumOutput.getState();
    const v = s.variants.find((x) => x.id === s.selected) ?? s.variants[0];
    if (v) {
      const a = currentAlbumAnswers();
      const trim = pageMm(a.size as PageSize, a.orientation as PageOrientation);
      const pdf = await buildAlbumPdf(v.pages, trim, 'digital', title, (d, t) =>
        onProgress(`Album: page ${d} of ${t}…`),
      );
      await zip.add(`${slugify(title || 'momento')}-album.pdf`, pdf);
      included.push('album');
      s.markSaved();
    }
  }
  if (pending.stamps !== undefined || pending.journal !== undefined) {
    const { addKeepsakes } = await import('./keepsakes.ts');
    await addKeepsakes(zip, pending, onProgress, included, skipped);
  }
  if (pending.story !== undefined) {
    const { useStory } = await import('../story/store.ts');
    const made = useStory.getState().made;
    if (made) {
      await zip.add(made.name, made);
      included.push('story');
      useUnsaved.getState().mark('story', false);
    } else skipped.push('story');
  }
  if (zip.count) {
    onProgress('Zipping…');
    downloadBlob(zip.finish(), `${slugify(title || 'momento')}-everything.zip`);
  }
  return { included, skipped, kept };
}

interface ModuleCard {
  id: ModuleId;
  title: string;
  text: string;
}

export const MODULES: ModuleCard[] = [
  {
    id: 'story',
    title: 'Story video',
    text: 'A 15 to 90-second reel cut to your music, in the format you like.',
  },
  {
    id: 'image',
    title: 'Story image',
    text: 'Up to 9 photos on one 9:16 story: grids, photo dumps, polaroids and more.',
  },
  {
    id: 'album',
    title: 'E-album',
    text: 'A classic, collage or magazine-style album, ready to print.',
  },
  {
    id: 'post',
    title: 'Insta post',
    text: 'A single photo, a carousel of up to 20, a seamless carousel or a collage.',
  },
  {
    id: 'stamps',
    title: 'Stamps',
    text: 'Every photo as a realistic postage stamp, with its place and date.',
  },
  {
    id: 'journal',
    title: 'Momento Journal',
    text: 'All your photos in one book to print and keep, each with its place and date.',
  },
];

export const STATUS_LABEL: Record<ModuleStatus, string> = {
  new: 'Not started',
  ready: 'Ready to download',
  saved: 'Downloaded',
  stale: 'New photos to add',
};

/** Each module's status, with "new photos to add" for options made before some were uploaded. */
export function useStatuses(): Record<ModuleId, ModuleStatus> {
  const pending = useUnsaved((s) => s.pending);
  const stale: Partial<Record<ModuleId, boolean>> = {
    post: !!usePhotoChange('post'),
    album: !!usePhotoChange('album'),
    image: !!usePhotoChange('image'),
    story: !!usePhotoChange('story'),
  };
  return Object.fromEntries(
    MODULES.map((m) => [m.id, stale[m.id] ? 'stale' : statusOf(pending, m.id)]),
  ) as Record<ModuleId, ModuleStatus>;
}
