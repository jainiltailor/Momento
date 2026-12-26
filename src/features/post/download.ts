import { slugify } from '../../lib/download.ts';
import { ensureFonts } from '../../lib/render/fonts.ts';
import { renderFull, type Variant } from '../output/outputStore.ts';
import { chooseQuality } from '../output/quality.ts';
import { useProject } from '../project/store.ts';
import { currentRatio, postSizes } from './store.ts';
import type { PostRatio } from './questions.ts';
import { renderVideoSlide, videoOf } from './videoSlide.ts';

/** Size, name and quality notice for a post variant's download. */
export function postDownloadInfo(variant: Variant) {
  const ids = variant.pages.flatMap((p) => p.cells.map((c) => c.itemId));
  const quality = chooseQuality(ids, postSizes(currentRatio()));
  const title = useProject.getState().hints.title;
  return { ids, quality, base: slugify(title || 'momento-post'), multi: variant.pages.length > 1 };
}

/** Every slide as a file: photo slides as JPEG, video slides as short MP4s. */
export async function postFiles(
  variant: Variant,
  onProgress: (text: string) => void = () => undefined,
  size?: { width: number; height: number },
  folder = '',
): Promise<File[]> {
  const { quality, base, multi } = postDownloadInfo(variant);
  const { width, height } = size ?? quality.size;
  await ensureFonts();
  const isVideo = variant.pages.map((p) => videoOf(p));
  const stills = variant.pages.filter((_, i) => !isVideo[i]);
  const blobs = await renderFull(stills, width, height, (d, t) =>
    onProgress(`Rendering ${d} of ${t}…`),
  );
  const files: File[] = [];
  let k = 0;
  for (const [i, vid] of isVideo.entries()) {
    const num = multi ? `-${String(i + 1).padStart(2, '0')}` : '';
    if (vid) {
      onProgress(`Making video slide ${i + 1}…`);
      const blob = await renderVideoSlide(vid, width, height);
      files.push(new File([blob], `${folder}${base}${num}.mp4`, { type: 'video/mp4' }));
    } else {
      files.push(new File([blobs[k]!], `${folder}${base}${num}.jpg`, { type: 'image/jpeg' }));
      k += 1;
    }
  }
  return files;
}

/** Every Instagram post shape the app makes, folder by folder. */
export const ALL_SHAPES: PostRatio[] = ['3:4', '4:5', '1:1', '1.91:1'];

/**
 * The same post in every shape: layouts are proportional and crops are
 * worked out again for each shape (faces kept), so nothing needs redoing.
 */
export async function postFilesAllShapes(
  variant: Variant,
  onProgress: (text: string) => void = () => undefined,
): Promise<File[]> {
  const { ids } = postDownloadInfo(variant);
  const out: File[] = [];
  for (const r of ALL_SHAPES) {
    const size = chooseQuality(ids, postSizes(r)).size;
    const label = r.replace(':', 'x');
    out.push(...(await postFiles(variant, (t) => onProgress(`${r}: ${t}`), size, `${label}/`)));
  }
  return out;
}
