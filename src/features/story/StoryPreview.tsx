import { useEffect, useRef, useState } from 'react';
import { decodeScaled } from '../analysis/decode.ts';
import { useAnalysis } from '../analysis/store.ts';
import { useMedia } from '../media/store.ts';
import { drawFrame, itemsInPlan, type FrameSource } from './frame.ts';
import { gradeForStory } from './grade.ts';
import type { StoryPlan } from './plan.ts';

const PREVIEW_W = 360;
const PREVIEW_H = 640;

interface StoryPreviewProps {
  plan: StoryPlan;
  musicUrl: string | null;
  musicStart: number;
  label: string;
  /** Start playing as soon as it's ready (for the selected option). */
  large?: boolean;
}

/**
 * Plays a plan live on a canvas, in time with the music. Nothing is encoded:
 * photos are drawn from small decodes and videos from hidden <video> elements.
 */
export function StoryPreview({
  plan,
  musicUrl,
  musicStart,
  label,
  large = false,
}: StoryPreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const photos = useRef(new Map<string, FrameSource>());
  const videos = useRef(new Map<string, HTMLVideoElement>());
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);

  // Load what this plan shows.
  useEffect(() => {
    let cancelled = false;
    const items = useMedia.getState().items;
    const results = useAnalysis.getState().results;
    const urls: string[] = [];
    (async () => {
      for (const [id, info] of itemsInPlan(plan)) {
        if (cancelled) return;
        const item = items.find((i) => i.id === id);
        if (!item) continue;
        if (info.kind === 'image' && !photos.current.has(id)) {
          const bitmap = await gradeForStory(
            await decodeScaled(item.blob, item.width, item.height, 800),
            plan.mood,
          );
          const r = results[id];
          photos.current.set(id, {
            image: bitmap,
            width: bitmap.width,
            height: bitmap.height,
            faces: r?.kind === 'image' ? r.faces : null,
          });
        } else if (info.kind === 'video' && !videos.current.has(id)) {
          const url = URL.createObjectURL(item.blob);
          urls.push(url);
          const v = document.createElement('video');
          v.muted = true;
          v.playsInline = true;
          v.preload = 'auto';
          v.src = url;
          videos.current.set(id, v);
        }
      }
      if (!cancelled) setReady(true);
    })();
    const photoMap = photos.current;
    const videoMap = videos.current;
    return () => {
      cancelled = true;
      for (const p of photoMap.values()) (p.image as ImageBitmap).close?.();
      photoMap.clear();
      for (const v of videoMap.values()) {
        v.pause();
        v.removeAttribute('src');
        v.load();
      }
      videoMap.clear();
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [plan]);

  // Draw a frame; when playing, follow the music clock.
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || !ready) return;
    const audio = audioRef.current;
    const sourceAt = (
      item: { id: string; kind: string; srcIn: number },
      _shot: unknown,
      local: number,
    ): FrameSource | null => {
      if (item.kind === 'image') return photos.current.get(item.id) ?? null;
      const v = videos.current.get(item.id);
      if (!v || v.readyState < 2) return null;
      const want = item.srcIn + local;
      if (!playing || Math.abs(v.currentTime - want) > 0.3)
        v.currentTime = Math.min(want, (v.duration || want) - 0.05);
      if (playing && v.paused) void v.play().catch(() => undefined);
      return { image: v, width: v.videoWidth, height: v.videoHeight, faces: null };
    };
    if (!playing) {
      // At the very start the first shot is still fading in, so show a moment later as the poster.
      const poster = time > 0 ? time : Math.min(1.2, plan.duration / 2);
      drawFrame(ctx, plan, Math.min(poster, plan.duration - 0.01), PREVIEW_W, PREVIEW_H, sourceAt);
      return;
    }
    let raf = 0;
    const t0 = performance.now() - time * 1000;
    if (audio && musicUrl) {
      audio.currentTime = musicStart + time;
      void audio.play().catch(() => undefined);
    }
    const tick = () => {
      const t =
        audio && musicUrl && !audio.paused
          ? audio.currentTime - musicStart
          : (performance.now() - t0) / 1000;
      if (t >= plan.duration) {
        setPlaying(false);
        setTime(0);
        return;
      }
      drawFrame(ctx, plan, t, PREVIEW_W, PREVIEW_H, sourceAt);
      setTime(t);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const videoMap = videos.current;
    return () => {
      cancelAnimationFrame(raf);
      audio?.pause();
      for (const v of videoMap.values()) v.pause();
    };
    // `time` is read once as the resume point; it must not restart the loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, ready, plan, musicUrl, musicStart]);

  return (
    <div className={`story-preview${large ? ' is-large' : ''}`}>
      <canvas
        ref={canvasRef}
        width={PREVIEW_W}
        height={PREVIEW_H}
        aria-label={`${label} preview`}
      />
      <div className="story-preview-bar">
        <button
          type="button"
          className="btn btn-sm"
          disabled={!ready}
          onClick={() => setPlaying((p) => !p)}
          aria-pressed={playing}
        >
          {playing ? 'Pause' : ready ? 'Play' : 'Loading…'}
        </button>
        <div className="story-progress" aria-hidden="true">
          <div style={{ width: `${(time / plan.duration) * 100}%` }} />
        </div>
        <span className="muted story-time">
          {time.toFixed(0)}s / {plan.duration.toFixed(0)}s
        </span>
      </div>
      {musicUrl && <audio ref={audioRef} src={musicUrl} preload="auto" />}
    </div>
  );
}
