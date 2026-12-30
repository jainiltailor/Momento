/**
 * One upload, four outputs: make every module's options at once, and download
 * everything made so far in one ZIP. The modules are imported on demand so the
 * first page load stays small.
 */
import { downloadBlob, slugify, zipFiles } from '../../lib/download.ts';
import { lowMemoryDevice } from '../../lib/device.ts';
import { ensureFonts } from '../../lib/render/fonts.ts';
import { useUnsaved } from '../output/unsaved.ts';
import { useProject } from '../project/store.ts';
import type { PageOrientation, PageSize } from '../album/layouts.ts';

export type ModuleId = 'post' | 'album' | 'story' | 'image' | 'stamps' | 'journal';
export type ModuleStatus = 'new' | 'ready' | 'saved';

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
export function breathe(ms = lowMemoryDevice() ? 600 : 0): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => {
    const idle = (globalThis as { requestIdleCallback?: (cb: () => void, o?: object) => void })
      .requestIdleCallback;
    setTimeout(() => (idle ? idle(() => resolve(), { timeout: 1000 }) : resolve()), ms);
  });
}

/**
 * Make the post and album options with default answers (modules already
 * started are left alone), and the story too when its music is decided.
 * Returns 'needs-music' when the story still waits for a song.
 */
export async function makeAll(): Promise<'done' | 'needs-music'> {
  await ensureFonts();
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
  if (pending.story !== undefined) return 'done';
  const { useMusic } = await import('../music/store.ts');
  const m = useMusic.getState();
  if (m.status === 'ready' || m.skipped) {
    const { generateStories } = await import('../story/store.ts');
    generateStories();
    return 'done';
  }
  return 'needs-music';
}

export interface EverythingResult {
  included: string[];
  skipped: string[];
}

/** One ZIP with the chosen post (slides), story image, the album as a digital PDF and the story MP4, if made. */
export async function downloadEverything(
  onProgress: (text: string) => void,
): Promise<EverythingResult> {
  const pending = useUnsaved.getState().pending;
  const files: Array<{ name: string; blob: Blob }> = [];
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
        files.push({ name: `post/${f.name}`, blob: f });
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
      if (blob) files.push({ name: `${slugify(title || 'momento')}-story-image.jpg`, blob });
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
      files.push({ name: `${slugify(title || 'momento')}-album.pdf`, blob: pdf });
      included.push('album');
      s.markSaved();
    }
  }
  if (pending.story !== undefined) {
    const { useStory } = await import('../story/store.ts');
    const made = useStory.getState().made;
    if (made) {
      files.push({ name: made.name, blob: made });
      included.push('story');
      useUnsaved.getState().mark('story', false);
    } else skipped.push('story');
  }
  if (files.length) {
    onProgress('Zipping…');
    downloadBlob(await zipFiles(files), `${slugify(title || 'momento')}-everything.zip`);
  }
  return { included, skipped };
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
};
