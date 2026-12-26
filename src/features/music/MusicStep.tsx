import { useEffect, useRef, useState } from 'react';
import { formatDuration } from '../../lib/format.ts';
import { CLIP_LENGTHS, ENERGY_STEP, type MusicAnalysis } from './beats.ts';
import { MUSIC_ACCEPT } from './decode.ts';
import { clipBeats, useMusic } from './store.ts';
import { sectionName } from './structure.ts';
import { FreeMusic } from './FreeMusic.tsx';
import { TapBeat } from './TapBeat.tsx';
import { formatClock } from './tapFormat.ts';
import './music.css';

const PACE_LABEL = { fast: 'Fast pace', medium: 'Medium pace', slow: 'Slow pace' } as const;
const PACE_HINT = {
  fast: 'Photos will change every 1–2 beats, with punchy cuts.',
  medium: 'Photos will change every 2–4 beats.',
  slow: 'Photos will change every 4–8 beats, with slow pans and fades.',
} as const;

/** Choose the story length, upload a song, see its beats and parts, and pick the clip to use. */
export function MusicStep() {
  const {
    status,
    error,
    analysis,
    file,
    url,
    start,
    length,
    load,
    setStart,
    setLength,
    skip,
    clear,
    tapped,
  } = useMusic();
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <section className="music-step card" aria-label="Music">
      <h2>Add your music</h2>
      <p className="muted">
        The video is cut to the beat of your song, so it's built after you choose it. Your song
        stays on this device.
      </p>

      <div className="length-choice" role="group" aria-label="Video length">
        <span>Length</span>
        {CLIP_LENGTHS.map((l) => (
          <button
            key={l}
            type="button"
            className={`chip${length === l ? ' is-on' : ''}`}
            aria-pressed={length === l}
            onClick={() => setLength(l)}
          >
            {l} s
          </button>
        ))}
        <span className="muted length-hint">
          {length <= 15
            ? 'Quick and punchy'
            : length <= 30
              ? 'The usual story length'
              : 'Room for more photos'}
        </span>
      </div>

      {status !== 'ready' && (
        <div className="music-actions">
          <button
            type="button"
            className="btn btn-primary"
            disabled={status === 'reading'}
            onClick={() => inputRef.current?.click()}
          >
            {status === 'reading' ? 'Listening for the beat…' : 'Choose a song'}
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={skip}
            disabled={status === 'reading'}
          >
            No music
          </button>
          <input
            ref={inputRef}
            type="file"
            accept={MUSIC_ACCEPT}
            hidden
            data-testid="music-input"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void load(f);
              e.target.value = '';
            }}
          />
        </div>
      )}
      {status !== 'ready' && (
        <>
          <FreeMusic />
          <TapBeat />
        </>
      )}
      {error && <p className="notice is-warn">{error}</p>}

      {status === 'ready' && tapped && analysis && (
        <div className="music-head">
          <div>
            <p className="music-name">{tapped.song || 'Your song'} · tapped beat</p>
            <p className="muted music-facts">
              {tapped.bpm} BPM · {PACE_LABEL[analysis.pace]}
              {tapped.drop !== null ? ` · big moment at ${formatClock(tapped.drop)}` : ''} · start
              it in Instagram at {formatClock(tapped.igStart)}
            </p>
            <p className="music-hint">
              The video is cut to this beat and made without sound. Add the song in Instagram:
              you'll see how when it's ready.
            </p>
          </div>
          <button type="button" className="btn btn-sm" onClick={clear}>
            Change
          </button>
        </div>
      )}

      {status === 'ready' && analysis && url && (
        <>
          <div className="music-head">
            <div>
              <p className="music-name">{file?.name}</p>
              <p className="muted music-facts">
                {formatDuration(analysis.duration)}
                {analysis.hasClearBeat ? (
                  <>
                    {' '}
                    · {Math.round(analysis.bpm)} BPM · {PACE_LABEL[analysis.pace]}
                  </>
                ) : (
                  ' · no steady beat'
                )}
              </p>
            </div>
            <button type="button" className="btn btn-sm" onClick={clear}>
              Change song
            </button>
          </div>
          <p className="music-hint">
            {analysis.hasClearBeat
              ? PACE_HINT[analysis.pace]
              : "We couldn't find a steady beat, so the video will use slow, cinematic pacing."}
          </p>
          <ClipPicker
            analysis={analysis}
            url={url}
            start={start}
            clipLength={length}
            onStart={setStart}
          />
        </>
      )}
    </section>
  );
}

interface ClipPickerProps {
  analysis: MusicAnalysis;
  url: string;
  start: number;
  clipLength: number;
  onStart: (t: number) => void;
}

function ClipPicker({ analysis, url, start, clipLength, onStart }: ClipPickerProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [playhead, setPlayhead] = useState<number | null>(null);
  const [pulse, setPulse] = useState(0);
  const length = Math.min(clipLength, analysis.duration);
  const end = start + length;
  const maxStart = Math.max(0, analysis.duration - clipLength);

  // Draw energy bars, beat ticks and the chosen window.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth || 600;
    const h = canvas.clientHeight || 96;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    const css = getComputedStyle(canvas);
    const ink = css.getPropertyValue('--ink').trim() || '#222';
    const accent = css.getPropertyValue('--accent').trim() || '#f68';
    const x = (t: number) => (t / analysis.duration) * w;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = accent;
    ctx.globalAlpha = 0.14;
    ctx.fillRect(x(start), 0, x(end) - x(start), h);
    ctx.globalAlpha = 1;
    const barW = Math.max(1, x(ENERGY_STEP) - 1);
    analysis.energy.forEach((e, i) => {
      const t = i * ENERGY_STEP;
      const bh = Math.max(2, e * (h - 18));
      ctx.fillStyle = t >= start && t < end ? accent : ink;
      ctx.globalAlpha = t >= start && t < end ? 0.9 : 0.25;
      ctx.fillRect(x(t), h - 6 - bh, barW, bh);
    });
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = ink;
    for (const b of analysis.downbeats) ctx.fillRect(x(b), 0, 1, 6);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.strokeRect(x(start) + 1, 1, x(end) - x(start) - 2, h - 2);
    if (playhead !== null) {
      ctx.fillStyle = ink;
      ctx.fillRect(x(playhead), 0, 2, h);
    }
  }, [analysis, start, end, playhead]);

  // Play the chosen clip, flashing on each beat so the sync can be checked by ear and eye.
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !playing) return;
    const beats = clipBeats(analysis, start, length).map((b) => b + start);
    let raf = 0;
    let lastBeat = -1;
    audio.currentTime = start;
    void audio.play().catch(() => setPlaying(false));
    const tick = () => {
      const t = audio.currentTime;
      if (t >= end || audio.paused) {
        audio.pause();
        setPlaying(false);
        setPlayhead(null);
        return;
      }
      setPlayhead(t);
      let idx = -1;
      for (let i = 0; i < beats.length && beats[i]! <= t; i += 1) idx = i;
      if (idx !== lastBeat && idx >= 0 && t - beats[idx]! < 0.12) {
        lastBeat = idx;
        setPulse((p) => p + 1);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      audio.pause();
    };
  }, [playing, analysis, start, end, length]);

  const beatCount = clipBeats(analysis, start, length).length;

  return (
    <div className="clip-picker">
      <canvas
        ref={canvasRef}
        className="music-timeline"
        role="img"
        aria-label={`Song energy over time, chosen clip from ${formatDuration(start)} to ${formatDuration(end)}`}
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          onStart(((e.clientX - r.left) / r.width) * analysis.duration - length / 2);
        }}
      />
      <SectionStrip analysis={analysis} onStart={onStart} />
      {maxStart > 0 && (
        <label className="clip-slider">
          <span className="visually-hidden">Clip start</span>
          <input
            type="range"
            min={0}
            max={maxStart}
            step={0.1}
            value={start}
            onChange={(e) => onStart(Number(e.target.value))}
          />
        </label>
      )}
      <div className="clip-row">
        <p className="clip-range">
          <strong>
            {formatDuration(start)} – {formatDuration(end)}
          </strong>{' '}
          <span className="muted">· {beatCount} beats</span>
        </p>
        <div className="clip-controls">
          {start !== (analysis.clips[clipLength]?.bestStart ?? analysis.bestStart) && (
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              onClick={() => onStart(analysis.clips[clipLength]?.bestStart ?? analysis.bestStart)}
            >
              Use suggestion
            </button>
          )}
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setPlaying((p) => !p)}
            aria-pressed={playing}
          >
            {playing ? 'Stop' : 'Play clip'}
          </button>
          <span key={pulse} className={`beat-dot${playing ? ' is-on' : ''}`} aria-hidden="true" />
        </div>
      </div>
      <ClipReason analysis={analysis} start={start} clipLength={clipLength} onStart={onStart} />
      <audio ref={audioRef} src={url} preload="auto" />
    </div>
  );
}

/** The song's parts under the timeline; tap one to start the clip there. */
function SectionStrip({
  analysis,
  onStart,
}: {
  analysis: MusicAnalysis;
  onStart: (t: number) => void;
}) {
  if (analysis.sections.length < 2) return null;
  return (
    <ol className="section-strip" aria-label="Parts of the song">
      {analysis.sections.map((s) => (
        <li
          key={s.start}
          className={`section-chip kind-${s.kind}`}
          style={{ flexGrow: Math.max(0.01, s.end - s.start) }}
        >
          <button
            type="button"
            onClick={() => onStart(s.start)}
            title={`${sectionName(s.kind)} ${formatDuration(s.start)} – ${formatDuration(s.end)}`}
          >
            <span className="section-name">{sectionName(s.kind)}</span>
          </button>
        </li>
      ))}
    </ol>
  );
}

/** Why the suggested part was chosen, plus other good parts to try. */
function ClipReason({
  analysis,
  start,
  clipLength,
  onStart,
}: {
  analysis: MusicAnalysis;
  start: number;
  clipLength: number;
  onStart: (t: number) => void;
}) {
  const choice = analysis.clips[clipLength] ?? analysis;
  const current = choice.suggestions.find((s) => Math.abs(s.start - start) < 0.05);
  const isBest = Math.abs(start - choice.bestStart) < 0.05;
  return (
    <div className="clip-reason">
      <p>
        {isBest ? (
          <>
            <strong>Suggested:</strong> {choice.bestReason}.
          </>
        ) : current ? (
          <>{current.reason}.</>
        ) : (
          <span className="muted">Your own choice.</span>
        )}
      </p>
      {choice.suggestions.length > 1 && (
        <div className="clip-suggestions" role="group" aria-label="Good parts to try">
          {choice.suggestions.map((s, i) => (
            <button
              key={s.start}
              type="button"
              className={`chip${Math.abs(s.start - start) < 0.05 ? ' is-on' : ''}`}
              aria-pressed={Math.abs(s.start - start) < 0.05}
              onClick={() => onStart(s.start)}
              title={s.reason}
            >
              {i === 0 ? '★ ' : ''}
              {s.label} · {formatDuration(s.start)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
