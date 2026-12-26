import { useEffect, useRef, useState } from 'react';
import { canShareFiles, downloadBlob, shareFiles, slugify, zipFiles } from '../../lib/download.ts';
import { isTouchDevice } from '../../lib/device.ts';
import { keepAwake } from '../../lib/wakeLock.ts';
import { ENERGY_STEP } from '../music/beats.ts';
import { MUSIC_ACCEPT } from '../music/decode.ts';
import { useMusic } from '../music/store.ts';
import { renderFull, type Variant } from '../output/outputStore.ts';
import { decodeAudio, mixAudio } from '../story/audio.ts';
import { encodeStory, type EncodeProgress } from '../story/encode.ts';
import type { FrameSource } from '../story/frame.ts';
import { musicClip } from '../story/plan.ts';
import { MOVE_LABEL, moveLength, movePlan, type MoveKind } from './move.ts';
import { useImageOutput } from './store.ts';

/** "Make it move": a short MP4 of the story image with a camera move and your song. */
export function MovePanel({ variant, title }: { variant: Variant; title: string }) {
  const { file, status, load } = useMusic();
  const input = useRef<HTMLInputElement>(null);
  const [kind, setKind] = useState<MoveKind>('in');
  const [seconds, setSeconds] = useState(6);
  const [withSong, setWithSong] = useState(true);
  const [progress, setProgress] = useState<EncodeProgress | null>(null);
  const [result, setResult] = useState<{ file: File; url: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const cancelled = useRef(false);
  const frames = variant.pages.length;
  const poster = useImageOutput((st) => st.previews[variant.id]?.[0]);
  const base = slugify(`${title || 'momento'}-story`);

  useEffect(
    () => () => {
      if (result) URL.revokeObjectURL(result.url);
    },
    [result],
  );

  const make = async () => {
    setError(null);
    cancelled.current = false;
    setProgress({ stage: 'preparing', done: 0, total: frames });
    const release = await keepAwake();
    const images = new Map<string, FrameSource>();
    try {
      // A little larger than the video, so the push-in stays sharp.
      const blobs = await renderFull(variant.pages, 1296, 2304, (done, total) =>
        setProgress({ stage: 'preparing', done, total }),
      );
      for (const [k, blob] of blobs.entries()) {
        const bmp = await createImageBitmap(blob);
        images.set(`frame-${k}`, { image: bmp, width: bmp.width, height: bmp.height, faces: null });
      }
      const m = useMusic.getState();
      const length = moveLength(frames, seconds);
      const song = withSong && m.analysis && m.file;
      const clip = song
        ? musicClip(
            m.analysis!,
            m.start,
            Math.min(length, m.analysis!.duration - m.start),
            ENERGY_STEP,
          )
        : null;
      const plan = movePlan(frames, kind, seconds, clip);
      const buffer = song ? await decodeAudio(m.file!) : null;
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
      const out = new File([blob], `${base}.mp4`, { type: 'video/mp4' });
      setResult((r) => {
        if (r) URL.revokeObjectURL(r.url);
        return { file: out, url: URL.createObjectURL(out) };
      });
    } catch (err) {
      if ((err as DOMException).name !== 'AbortError') {
        console.error(err);
        setError('Making the video failed. Try again, or another browser.');
      }
    } finally {
      for (const img of images.values()) (img.image as ImageBitmap).close?.();
      release();
      setProgress(null);
    }
  };

  const saveVideo = async () => {
    if (!result) return;
    if (isTouchDevice() && canShareFiles([result.file]) && (await shareFiles([result.file], title)))
      return useImageOutput.getState().markSaved();
    downloadBlob(result.file, result.file.name);
    useImageOutput.getState().markSaved();
  };

  const saveBoth = async () => {
    if (!result) return;
    const stills = await renderFull(variant.pages, 1440, 2560);
    const files = [
      ...stills.map((b, i) => ({ name: `${base}${frames > 1 ? `-${i + 1}` : ''}.jpg`, blob: b })),
      { name: result.file.name, blob: result.file as Blob },
    ];
    downloadBlob(await zipFiles(files), `${base}-image-and-video.zip`);
    useImageOutput.getState().markSaved();
  };

  const pct = progress ? Math.round((progress.done / Math.max(1, progress.total)) * 100) : 0;
  return (
    <section className="move-panel card" aria-label="Make it move">
      <h3>Make it move</h3>
      <p className="muted">
        A {frames > 1 ? `${moveLength(frames, seconds)}-second` : '5 to 7 second'} 9:16 video of
        this story, with a slow camera move{file ? ' and your song' : ''}. Stories with motion and
        music tend to hold people longer.
      </p>
      <div className="move-options">
        <div className="edit-field">
          <span>Move</span>
          <div className="segmented">
            {(Object.keys(MOVE_LABEL) as MoveKind[]).map((k) => (
              <button
                key={k}
                type="button"
                className={kind === k ? 'is-on' : ''}
                aria-pressed={kind === k}
                onClick={() => setKind(k)}
              >
                {MOVE_LABEL[k]}
              </button>
            ))}
          </div>
        </div>
        {frames === 1 && (
          <div className="edit-field">
            <span>Length</span>
            <div className="segmented">
              {[5, 6, 7].map((s) => (
                <button
                  key={s}
                  type="button"
                  className={seconds === s ? 'is-on' : ''}
                  aria-pressed={seconds === s}
                  onClick={() => setSeconds(s)}
                >
                  {s} s
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="edit-field">
          <span>Song</span>
          <div className="move-song">
            <button
              type="button"
              className="btn btn-sm"
              disabled={status === 'reading'}
              onClick={() => input.current?.click()}
            >
              {status === 'reading' ? 'Listening…' : file ? 'Change song' : 'Choose a song'}
            </button>
            {file && (
              <label className="pe-check">
                <input
                  type="checkbox"
                  checked={withSong}
                  onChange={(e) => setWithSong(e.target.checked)}
                />
                Use {file.name}
              </label>
            )}
            <input
              ref={input}
              type="file"
              accept={MUSIC_ACCEPT}
              hidden
              data-testid="image-music-input"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void load(f);
                e.target.value = '';
              }}
            />
          </div>
        </div>
      </div>
      {!progress && (
        <div className="download-actions">
          <button
            type="button"
            className="btn"
            disabled={status === 'reading'}
            onClick={() => void make()}
          >
            {result ? 'Make the video again' : 'Make the video'}
          </button>
        </div>
      )}
      {progress && (
        <div className="analysis-progress" aria-live="polite">
          <span>
            {progress.stage === 'waiting'
              ? 'Waiting for the other video to finish…'
              : progress.stage === 'rendering'
                ? `Making the video… ${pct}%`
                : 'Preparing…'}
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
          <video
            className="move-video"
            src={result.url}
            poster={poster}
            controls
            playsInline
            loop
          />
          <div className="download-actions">
            <button type="button" className="btn btn-primary" onClick={() => void saveVideo()}>
              {isTouchDevice() ? 'Save video' : 'Download video (MP4)'}
            </button>
            <button type="button" className="btn" onClick={() => void saveBoth()}>
              Image and video (ZIP)
            </button>
          </div>
        </>
      )}
      {error && <p className="notice is-warn">{error}</p>}
    </section>
  );
}
