import { useEffect, useRef, useState } from 'react';
import { decodeScaled } from '../analysis/decode.ts';
import { useAnalysis } from '../analysis/store.ts';
import { useMedia } from '../media/store.ts';
import {
  coverTime,
  drawFrame,
  itemsInPlan,
  rateAt,
  SAFE_ZONES,
  videoTime,
  type FrameSource,
} from './frame.ts';
import type { Platform, Shot, ShotItem } from './plan.ts';
import { gradeForStory } from './grade.ts';
import type { StoryPlan } from './plan.ts';
import { useStoryClock } from './clock.ts';
import { attachSubject, subjectNeeds } from './subjects.ts';
import { useCutouts } from '../cutout/store.ts';
import { playSfx, sfxCues } from './sfx.ts';

const PREVIEW_W = 360;
const PREVIEW_H = 640;

interface StoryPreviewProps {
  plan: StoryPlan;
  musicUrl: string | null;
  musicStart: number;
  label: string;
  /** Start playing as soon as it's ready (for the selected option). */
  large?: boolean;
  /** Share the play position with the timeline. */
  clock?: boolean;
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
  clock = false,
}: StoryPreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const photos = useRef(new Map<string, FrameSource>());
  const videos = useRef(new Map<string, HTMLVideoElement>());
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [showSafe, setShowSafe] = useState(false);
  const playingRef = useRef(false);
  useEffect(() => {
    playingRef.current = playing;
  }, [playing]);

  // The timeline asked for a jump: go there, and keep playing if it was.
  useEffect(() => {
    if (!clock) return;
    return useStoryClock.subscribe((state, prev) => {
      if (!state.seek || state.seek.seq === prev.seek?.seq) return;
      const was = playingRef.current;
      setPlaying(false);
      setTime(Math.max(0, Math.min(state.seek.time, plan.duration - 0.01)));
      if (was) requestAnimationFrame(() => setPlaying(true));
    });
  }, [clock, plan.duration]);

  useEffect(() => {
    if (clock) useStoryClock.getState().report(time);
  }, [clock, time]);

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
      // Subjects for cut-out effects, made once per photo (memory only).
      for (const [id, need] of subjectNeeds(plan)) {
        if (cancelled) return;
        const src = photos.current.get(id);
        if (!src || (src.subject && (!need.plate || src.plate))) continue;
        const mask = await useCutouts.getState().subject(id);
        if (mask && !cancelled) photos.current.set(id, attachSubject(src, mask, need.plate));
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
    const sourceAt = (item: ShotItem, shot: Shot, local: number): FrameSource | null => {
      if (item.kind === 'image') return photos.current.get(item.id) ?? null;
      const v = videos.current.get(item.id);
      if (!v || v.readyState < 2) return null;
      const want = videoTime(shot, item, local);
      // Slow motion: play at the ramp's speed so the preview matches the video.
      const rate = Math.min(4, Math.max(0.25, rateAt(shot, local)));
      if (Math.abs(v.playbackRate - rate) > 0.05) v.playbackRate = rate;
      const frozen =
        shot.freezeAt !== undefined && local >= shot.freezeAt * (shot.end - shot.start);
      if (frozen) {
        if (!v.paused) v.pause();
        if (Math.abs(v.currentTime - want) > 0.05) v.currentTime = want;
      } else {
        if (!playing || Math.abs(v.currentTime - want) > 0.3)
          v.currentTime = Math.min(want, (v.duration || want) - 0.05);
        if (playing && v.paused) void v.play().catch(() => undefined);
      }
      return { image: v, width: v.videoWidth, height: v.videoHeight, faces: null };
    };
    if (!playing) {
      // At the very start the first shot is still fading in, so show a moment later as the poster.
      const poster = time > 0 ? time : coverTime(plan);
      drawFrame(ctx, plan, Math.min(poster, plan.duration - 0.01), PREVIEW_W, PREVIEW_H, sourceAt);
      return;
    }
    let raf = 0;
    const t0 = performance.now() - time * 1000;
    // Sound effects, scheduled from here on.
    let fx: AudioContext | null = null;
    if (plan.sfx && typeof AudioContext !== 'undefined') {
      fx = new AudioContext();
      const out = fx.createGain();
      out.gain.value = plan.sfx;
      out.connect(fx.destination);
      for (const cue of sfxCues(plan))
        if (cue.t >= time) playSfx(fx, out, cue, fx.currentTime + (cue.t - time));
    }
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
      void fx?.close();
      audio?.pause();
      for (const v of videoMap.values()) v.pause();
    };
    // `time` is read once as the resume point; it must not restart the loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, ready, plan, musicUrl, musicStart]);

  return (
    <div className={`story-preview${large ? ' is-large' : ''}`}>
      <div className="story-canvas-wrap">
        <canvas
          ref={canvasRef}
          width={PREVIEW_W}
          height={PREVIEW_H}
          aria-label={`${label} preview`}
        />
        {showSafe && <SafeZoneOverlay platform={plan.platform ?? 'instagram'} />}
      </div>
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
        {large && (
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            aria-pressed={showSafe}
            onClick={() => setShowSafe((v) => !v)}
            title="Shows where the app's buttons and caption cover the video"
          >
            {showSafe ? 'Hide buttons' : 'Show app buttons'}
          </button>
        )}
      </div>
      {musicUrl && <audio ref={audioRef} src={musicUrl} preload="auto" />}
    </div>
  );
}

/**
 * A rough mock of the buttons and text that Reels and Stories draw over a
 * video, so users can see that nothing important is covered. Generic shapes
 * only; the dashed box is the safe zone.
 */
function SafeZoneOverlay({ platform }: { platform: Platform }) {
  const W = 1080;
  const H = 1920;
  const z = SAFE_ZONES[platform];
  const top = z.top * H;
  const bottom = (1 - z.bottom) * H;
  const left = z.left * W;
  const right = z.right * W;
  const whatsapp = platform === 'whatsapp';
  const shade = 'rgba(0,0,0,0.45)';
  const ui = 'rgba(255,255,255,0.85)';
  return (
    <svg
      className="safe-overlay"
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <rect x={0} y={0} width={W} height={top} fill={shade} />
      <rect x={0} y={bottom} width={W} height={H - bottom} fill={shade} />
      {/* Account row at the top */}
      <circle cx={110} cy={150} r={48} fill={ui} />
      <rect x={180} y={128} width={260} height={22} rx={11} fill={ui} />
      <rect x={180} y={164} width={170} height={18} rx={9} fill={ui} opacity={0.7} />
      {/* Buttons down the right (WhatsApp has a reply bar instead) */}
      {!whatsapp &&
        [0, 1, 2, 3].map((k) => (
          <circle
            key={k}
            cx={W - Math.max(90, right * 0.55)}
            cy={1150 + k * 150}
            r={42}
            fill={ui}
          />
        ))}
      {whatsapp && <rect x={60} y={H - 170} width={W - 120} height={96} rx={48} fill={ui} />}
      {/* Caption and sound at the bottom */}
      {!whatsapp && (
        <>
          <rect x={60} y={bottom + 120} width={620} height={26} rx={13} fill={ui} />
          <rect x={60} y={bottom + 170} width={480} height={22} rx={11} fill={ui} opacity={0.75} />
          <rect x={60} y={bottom + 220} width={360} height={22} rx={11} fill={ui} opacity={0.6} />
        </>
      )}
      <rect
        x={left}
        y={top}
        width={W - left - right}
        height={bottom - top}
        fill="none"
        stroke="#7cf"
        strokeWidth={6}
        strokeDasharray="24 16"
      />
    </svg>
  );
}
