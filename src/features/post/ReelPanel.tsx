import { useEffect, useRef, useState } from 'react';
import { canShareFiles, downloadBlob, shareFiles, slugify } from '../../lib/download.ts';
import { isTouchDevice } from '../../lib/device.ts';
import { keepAwake } from '../../lib/wakeLock.ts';
import { ENERGY_STEP } from '../music/beats.ts';
import { MUSIC_ACCEPT } from '../music/decode.ts';
import { useMusic } from '../music/store.ts';
import { formatTime } from '../music/structure.ts';
import { renderFull } from '../output/outputStore.ts';
import { decodeAudio, mixAudio } from '../story/audio.ts';
import { encodeStory, type EncodeProgress } from '../story/encode.ts';
import type { FrameSource } from '../story/frame.ts';
import { musicClip } from '../story/plan.ts';
import type { Page } from '../../lib/render/recipe.ts';
import { slideshowPlan } from './reel.ts';

interface ReelPanelProps {
  pages: Page[];
  slideWidth: number;
  slideHeight: number;
  title: string;
}

/**
 * For carousels: which part of a song to pick in Instagram's music picker, and
 * the same slides as a 9:16 reel with that music.
 */
export function ReelPanel({ pages, slideWidth, slideHeight, title }: ReelPanelProps) {
  const { file, status, analysis, start, length, load } = useMusic();
  const input = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<EncodeProgress | null>(null);
  const [result, setResult] = useState<{ file: File; url: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const cancelled = useRef(false);
  useEffect(
    () => () => {
      if (result) URL.revokeObjectURL(result.url);
    },
    [result],
  );

  const choice = analysis ? (analysis.clips[length] ?? analysis) : null;

  const make = async () => {
    setError(null);
    cancelled.current = false;
    setProgress({ stage: 'preparing', done: 0, total: pages.length });
    const release = await keepAwake();
    try {
      // Slides at a size that fills the width of a 1080 × 1920 reel.
      const w = 1080;
      const h = Math.round((1080 * slideHeight) / slideWidth);
      const blobs = await renderFull(pages, w, h, (done, total) =>
        setProgress({ stage: 'preparing', done, total }),
      );
      const images = new Map<string, FrameSource>();
      for (const [k, blob] of blobs.entries()) {
        const bmp = await createImageBitmap(blob);
        images.set(`slide-${k}`, { image: bmp, width: bmp.width, height: bmp.height, faces: null });
      }
      const m = useMusic.getState();
      const wanted = Math.min(60, Math.max(6, pages.length * 2.5));
      const clip = m.analysis
        ? musicClip(
            m.analysis,
            m.start,
            Math.min(wanted, m.analysis.duration - m.start),
            ENERGY_STEP,
          )
        : null;
      const plan = slideshowPlan(pages.length, clip, wanted);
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
      for (const img of images.values()) (img.image as ImageBitmap).close?.();
      if (result) URL.revokeObjectURL(result.url);
      const out = new File([blob], `${slugify(title || 'momento-carousel')}-reel.mp4`, {
        type: 'video/mp4',
      });
      setResult({ file: out, url: URL.createObjectURL(out) });
    } catch (err) {
      if ((err as DOMException).name !== 'AbortError') {
        console.error(err);
        setError('Making the reel failed. Try fewer slides, or another browser.');
      }
    } finally {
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
    <div className="song-tip">
      <h4>Music and reel</h4>
      {choice ? (
        <p>
          In Instagram's music picker, start <strong>{file?.name}</strong> at{' '}
          <strong>{formatTime(start)}</strong>. {choice.bestReason}.
        </p>
      ) : (
        <p className="muted">
          Carousels with music reach more people. Choose a song to see the best part to pick in
          Instagram, and to make these slides into a reel too.
        </p>
      )}
      <div className="download-actions">
        <button
          type="button"
          className="btn btn-sm"
          disabled={status === 'reading'}
          onClick={() => input.current?.click()}
        >
          {status === 'reading' ? 'Listening…' : file ? 'Change song' : 'Choose a song'}
        </button>
        {!progress && (
          <button type="button" className="btn btn-sm" onClick={() => void make()}>
            {result ? 'Make the reel again' : 'Make a reel of these slides'}
          </button>
        )}
        <input
          ref={input}
          type="file"
          accept={MUSIC_ACCEPT}
          hidden
          data-testid="post-music-input"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void load(f);
            e.target.value = '';
          }}
        />
      </div>
      {progress && (
        <div className="analysis-progress" aria-live="polite">
          <span>
            {progress.stage === 'waiting'
              ? 'Waiting for the other video to finish…'
              : progress.stage === 'rendering'
                ? `Rendering the reel… ${pct}%`
                : 'Preparing slides…'}
          </span>
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            onClick={() => (cancelled.current = true)}
          >
            Cancel
          </button>
        </div>
      )}
      {result && !progress && (
        <>
          <video className="post-reel" src={result.url} controls playsInline />
          <div className="download-actions">
            <button type="button" className="btn btn-primary btn-sm" onClick={() => void save()}>
              {isTouchDevice() ? 'Save reel to gallery' : 'Download reel MP4'}
            </button>
          </div>
        </>
      )}
      {error && <p className="notice is-warn">{error}</p>}
    </div>
  );
}
