import { useEffect, useRef, useState } from 'react';
import { canShareFiles, downloadBlob, shareFiles, slugify } from '../../lib/download.ts';
import { isTouchDevice } from '../../lib/device.ts';
import type { Page } from '../../lib/render/recipe.ts';
import { keepAwake } from '../../lib/wakeLock.ts';
import { ENERGY_STEP } from '../music/beats.ts';
import { useMusic } from '../music/store.ts';
import { renderFull } from '../output/outputStore.ts';
import { decodeAudio, mixAudio } from '../story/audio.ts';
import { encodeStory, type EncodeProgress } from '../story/encode.ts';
import type { FrameSource } from '../story/frame.ts';
import { musicClip } from '../story/plan.ts';
import { flipbookPlan } from './flipbook.ts';

/** The album as a short 9:16 page-turning video, with the story's song if one is chosen. */
export function FlipbookPanel({
  pages,
  aspect,
  title,
}: {
  pages: Page[];
  aspect: number;
  title: string;
}) {
  const [progress, setProgress] = useState<EncodeProgress | null>(null);
  const [result, setResult] = useState<{ file: File; url: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const cancelled = useRef(false);
  const song = useMusic((s) => s.file?.name ?? null);
  useEffect(
    () => () => {
      if (result) URL.revokeObjectURL(result.url);
    },
    [result],
  );

  const make = async () => {
    setError(null);
    cancelled.current = false;
    setProgress({ stage: 'preparing', done: 0, total: pages.length });
    const release = await keepAwake();
    const images = new Map<string, FrameSource>();
    try {
      const w = 1080;
      const h = Math.round(w / aspect);
      const blobs = await renderFull(pages, w, h, (done, total) =>
        setProgress({ stage: 'preparing', done, total }),
      );
      for (const [k, blob] of blobs.entries()) {
        const bmp = await createImageBitmap(blob);
        images.set(`page-${k}`, { image: bmp, width: bmp.width, height: bmp.height, faces: null });
      }
      const m = useMusic.getState();
      const wanted = Math.min(90, pages.length * 1.8);
      const clip = m.analysis
        ? musicClip(
            m.analysis,
            m.start,
            Math.min(wanted, m.analysis.duration - m.start),
            ENERGY_STEP,
          )
        : null;
      const plan = flipbookPlan(pages.length, clip);
      const buffer = m.file ? await decodeAudio(m.file) : null;
      const audio = await mixAudio({ plan, music: buffer, musicStart: m.start, clips: new Map() });
      const blob = await encodeStory({
        plan,
        width: 1080,
        height: 1920,
        audio,
        images,
        onProgress: setProgress,
        isCancelled: () => cancelled.current,
      });
      if (result) URL.revokeObjectURL(result.url);
      const file = new File([blob], `${slugify(title || 'momento-album')}-flipbook.mp4`, {
        type: 'video/mp4',
      });
      setResult({ file, url: URL.createObjectURL(file) });
    } catch (err) {
      if ((err as DOMException).name !== 'AbortError') {
        console.error(err);
        setError('Making the flipbook failed. Try fewer pages or another browser.');
      }
    } finally {
      for (const img of images.values()) (img.image as ImageBitmap).close?.();
      release();
      setProgress(null);
    }
  };

  const save = async () => {
    if (!result) return;
    if (isTouchDevice() && canShareFiles([result.file]) && (await shareFiles([result.file], title)))
      return;
    downloadBlob(result.file, result.file.name);
  };

  const pct = progress ? Math.round((progress.done / Math.max(1, progress.total)) * 100) : 0;
  return (
    <div className="flipbook-panel">
      <h4>Flipbook video</h4>
      <p className="muted">
        The pages turning like a book, as a 9:16 video for a reel or story
        {song ? `, with ${song}` : '. Choose a song in the Story tab to add music'}.
      </p>
      <div className="download-actions">
        {!progress && (
          <button type="button" className="btn btn-sm" onClick={() => void make()}>
            {result ? 'Make it again' : 'Make flipbook video'}
          </button>
        )}
        {progress && (
          <>
            <span className="download-progress">
              {progress.stage === 'waiting'
                ? 'Waiting for the other video to finish…'
                : progress.stage === 'rendering'
                  ? `Rendering… ${pct}%`
                  : 'Preparing pages…'}
            </span>
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              onClick={() => (cancelled.current = true)}
            >
              Cancel
            </button>
          </>
        )}
      </div>
      {result && !progress && (
        <>
          <video className="flipbook-video" src={result.url} controls playsInline />
          <div className="download-actions">
            <button type="button" className="btn btn-primary btn-sm" onClick={() => void save()}>
              {isTouchDevice() ? 'Save to gallery' : 'Download MP4'}
            </button>
          </div>
        </>
      )}
      {error && <p className="notice is-warn">{error}</p>}
    </div>
  );
}
