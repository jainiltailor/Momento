import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { useMedia } from '../media/store.ts';
import type { SectionKind } from '../music/structure.ts';
import { useStoryClock } from './clock.ts';
import { TRANSITION_TIME, type Shot, type Transition } from './plan.ts';
import { useStory, type StoryVariantState } from './store.ts';
import {
  MIN_SHOT,
  snapTime,
  TIMELINE_TRANSITIONS,
  TRANSITION_LABEL,
  transitionTime,
} from './timeline.ts';

const ZOOMS = [24, 40, 60, 90, 140];
const SECTION_LABEL: Record<SectionKind, string> = {
  intro: 'Intro',
  verse: 'Verse',
  build: 'Build',
  chorus: 'Chorus',
  drop: 'Drop',
  bridge: 'Bridge',
  outro: 'Outro',
};

const clock = (t: number) => {
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
};

function shotKind(s: Shot): string {
  if (s.layout === 'card') return s.card ? 'Title card' : 'Card';
  if (s.items.length > 1) return `${s.items.length} photos`;
  return s.items[0]?.kind === 'video' ? 'Video' : 'Photo';
}

function isTyping(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
}

/**
 * The edit by hand: the song's loudness, sections and beats on top, the
 * shots underneath. Drag a cut to move it (it snaps to the nearest beat),
 * drag a shot onto another to move it there, or pick a shot to change how it
 * comes in.
 */
export function Timeline({ variant }: { variant: StoryVariantState }) {
  const { timelineEdit, undo, redo, setOptions } = useStory();
  const plan = variant.plan;
  const items = useMedia((s) => s.items);
  const seekTo = useStoryClock((s) => s.seekTo);
  const [zoom, setZoom] = useState(2);
  const [snap, setSnap] = useState(true);
  const [picked, setPicked] = useState(0);
  const [drag, setDrag] = useState<{ index: number; time: number } | null>(null);
  const [dropAt, setDropAt] = useState<number | null>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const pps = ZOOMS[zoom]!;
  const width = Math.max(1, plan.duration * pps);
  const beats = plan.music?.beats;
  const downbeats = useMemo(() => new Set(plan.music?.downbeats ?? []), [plan.music]);
  const selected = Math.min(picked, Math.max(0, plan.shots.length - 1));
  const shot = plan.shots[selected];
  const id = variant.id;

  // Undo and redo from the keyboard while this video is open.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e.target) || !(e.ctrlKey || e.metaKey)) return;
      const key = e.key.toLowerCase();
      if (key === 'z' && !e.shiftKey) {
        e.preventDefault();
        undo(id);
      } else if ((key === 'z' && e.shiftKey) || key === 'y') {
        e.preventDefault();
        redo(id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [id, undo, redo]);

  if (plan.shots.length === 0) return null;

  const timeAtX = (clientX: number) => {
    const r = trackRef.current?.getBoundingClientRect();
    if (!r) return 0;
    return Math.max(0, Math.min(plan.duration, (clientX - r.left) / pps));
  };
  const snapped = (t: number, free = false) =>
    snap && !free ? snapTime(t, beats, Math.max(0.12, 16 / pps)) : Math.round(t * 1000) / 1000;
  const limits = (index: number) => ({
    lo: plan.shots[index - 1]!.start + MIN_SHOT,
    hi: plan.shots[index]!.end - MIN_SHOT,
  });
  const clampCut = (index: number, t: number) => {
    const { lo, hi } = limits(index);
    return Math.min(hi, Math.max(lo, t));
  };

  const startCutDrag = (index: number, e: ReactPointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({ index, time: plan.shots[index]!.start });
  };
  const moveCutDrag = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!drag) return;
    setDrag({
      index: drag.index,
      time: clampCut(drag.index, snapped(timeAtX(e.clientX), e.shiftKey)),
    });
  };
  const endCutDrag = () => {
    if (!drag) return;
    if (Math.abs(drag.time - plan.shots[drag.index]!.start) > 0.01)
      timelineEdit(id, { type: 'cut', index: drag.index, time: drag.time });
    setDrag(null);
  };
  const nudgeCut = (index: number, dir: -1 | 1, fine: boolean) => {
    const at = plan.shots[index]!.start;
    let t = at + dir * 0.1;
    if (!fine && beats?.length) {
      const next =
        dir > 0
          ? beats.find((b) => b > at + 0.02)
          : [...beats].reverse().find((b) => b < at - 0.02);
      if (next !== undefined) t = next;
    }
    t = clampCut(index, t);
    if (Math.abs(t - at) > 0.005) timelineEdit(id, { type: 'cut', index, time: t });
  };

  const pick = (i: number) => {
    setPicked(i);
    seekTo(plan.shots[i]!.start + Math.min(0.4, (plan.shots[i]!.end - plan.shots[i]!.start) / 2));
  };

  const ticks: number[] = [];
  const step = pps >= 90 ? 1 : pps >= 40 ? 2 : 5;
  for (let t = 0; t <= plan.duration + 0.001; t += step) ticks.push(t);
  const energy = plan.music?.energy ?? [];
  const eStep = plan.music?.energyStep ?? 1;

  return (
    <section className="timeline card" aria-label="Timeline">
      <div className="tl-head">
        <h3>Timeline</h3>
        <div className="tl-tools">
          <label className="tl-snap">
            <input type="checkbox" checked={snap} onChange={(e) => setSnap(e.target.checked)} />
            Snap to beats
          </label>
          <div className="segmented" aria-label="Zoom">
            <button
              type="button"
              className="btn btn-sm"
              disabled={zoom === 0}
              onClick={() => setZoom((z) => z - 1)}
              aria-label="Zoom out"
            >
              −
            </button>
            <button
              type="button"
              className="btn btn-sm"
              disabled={zoom === ZOOMS.length - 1}
              onClick={() => setZoom((z) => z + 1)}
              aria-label="Zoom in"
            >
              +
            </button>
          </div>
          <button
            type="button"
            className="btn btn-sm"
            disabled={!variant.history.length}
            onClick={() => undo(id)}
            title="Ctrl+Z"
          >
            Undo
          </button>
          <button
            type="button"
            className="btn btn-sm"
            disabled={!variant.future.length}
            onClick={() => redo(id)}
            title="Ctrl+Shift+Z"
          >
            Redo
          </button>
        </div>
      </div>
      <p className="muted tl-hint">
        Drag the white lines between shots to move a cut (hold Shift to place it off the beat). Drag
        a shot onto another to move it there. Click a shot to change it.
      </p>

      <div className="tl-scroll">
        <div className="tl-track" ref={trackRef} style={{ width }}>
          <div className="tl-ruler" onClick={(e) => seekTo(timeAtX(e.clientX))} aria-hidden="true">
            {ticks.map((t) => (
              <span key={t} style={{ left: t * pps }}>
                {t}s
              </span>
            ))}
          </div>

          {plan.music && (
            <div
              className="tl-music"
              onClick={(e) => seekTo(timeAtX(e.clientX))}
              aria-label="The song: sections, loudness and beats"
              role="img"
            >
              {plan.music.sections.map((s, k) => (
                <div
                  key={k}
                  className={`tl-section is-${s.kind}`}
                  style={{ left: s.start * pps, width: (s.end - s.start) * pps }}
                >
                  <span>{SECTION_LABEL[s.kind]}</span>
                </div>
              ))}
              <svg className="tl-wave" width={width} height={36} aria-hidden="true">
                {energy.map((v, k) => {
                  const h = Math.max(2, v * 32);
                  return (
                    <rect
                      key={k}
                      x={k * eStep * pps}
                      y={(36 - h) / 2}
                      width={Math.max(1, eStep * pps - 1)}
                      height={h}
                      rx={1}
                    />
                  );
                })}
              </svg>
              {beats?.map((b) => (
                <i
                  key={b}
                  className={`tl-beat${downbeats.has(b) ? ' is-down' : ''}`}
                  style={{ left: b * pps }}
                />
              ))}
            </div>
          )}

          <ol className="tl-shots" aria-label="Shots">
            {plan.shots.map((s, i) => {
              const first = s.items[0] ? items.find((x) => x.id === s.items[0]!.id) : undefined;
              const tt = s.transition === 'cut' ? 0 : transitionTime(s);
              return (
                <li
                  key={i}
                  className={`tl-shot${i === selected ? ' is-picked' : ''}${dropAt === i ? ' is-drop' : ''}`}
                  style={{ left: s.start * pps, width: (s.end - s.start) * pps }}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData('text/x-shot', String(i));
                    e.dataTransfer.effectAllowed = 'move';
                  }}
                  onDragOver={(e) => {
                    if (!e.dataTransfer.types.includes('text/x-shot')) return;
                    e.preventDefault();
                    setDropAt(i);
                  }}
                  onDragLeave={() => setDropAt((d) => (d === i ? null : d))}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDropAt(null);
                    const from = Number(e.dataTransfer.getData('text/x-shot'));
                    if (Number.isInteger(from) && from !== i) {
                      timelineEdit(id, { type: 'move', from, to: i });
                      setPicked(i);
                    }
                  }}
                >
                  <button
                    type="button"
                    className="tl-shot-btn"
                    onClick={() => pick(i)}
                    onKeyDown={(e) => {
                      if (e.key === 'Delete' || e.key === 'Backspace') {
                        e.preventDefault();
                        timelineEdit(id, { type: 'remove', index: i });
                      }
                    }}
                    aria-label={`Shot ${i + 1}: ${shotKind(s)}, ${clock(s.start)} to ${clock(s.end)}, ${TRANSITION_LABEL[s.transition]}`}
                    aria-pressed={i === selected}
                    style={
                      first?.thumbUrl ? { backgroundImage: `url(${first.thumbUrl})` } : undefined
                    }
                  >
                    <span className="tl-num">{i + 1}</span>
                    {s.layout === 'card' && (
                      <span className="tl-card">{s.card?.title ?? 'Card'}</span>
                    )}
                  </button>
                  {tt > 0 && (
                    <span
                      className="tl-trans"
                      style={{ width: Math.max(4, tt * pps) }}
                      title={TRANSITION_LABEL[s.transition]}
                    />
                  )}
                </li>
              );
            })}
          </ol>

          {plan.shots.slice(1).map((s, k) => {
            const index = k + 1;
            const at = drag?.index === index ? drag.time : s.start;
            return (
              <div
                key={index}
                className={`tl-cut${drag?.index === index ? ' is-dragging' : ''}`}
                style={{ left: at * pps }}
                role="slider"
                tabIndex={0}
                aria-label={`Cut before shot ${index + 1}`}
                aria-valuemin={Math.round(limits(index).lo * 10) / 10}
                aria-valuemax={Math.round(limits(index).hi * 10) / 10}
                aria-valuenow={Math.round(at * 10) / 10}
                aria-valuetext={clock(at)}
                onPointerDown={(e) => startCutDrag(index, e)}
                onPointerMove={moveCutDrag}
                onPointerUp={endCutDrag}
                onPointerCancel={() => setDrag(null)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
                    e.preventDefault();
                    nudgeCut(index, e.key === 'ArrowLeft' ? -1 : 1, e.shiftKey);
                  }
                }}
              >
                {drag?.index === index && <span className="tl-cut-time">{clock(at)}</span>}
              </div>
            );
          })}

          <Playhead pps={pps} />
        </div>
      </div>

      {shot && (
        <ShotInspector
          key={`${selected}-${shot.start}-${shot.transition}-${shot.transitionTime ?? ''}`}
          shot={shot}
          index={selected}
          count={plan.shots.length}
          onTransition={(transition, t) =>
            timelineEdit(id, { type: 'transition', index: selected, transition, time: t })
          }
          onMove={(to) => {
            timelineEdit(id, { type: 'move', from: selected, to });
            setPicked(to);
          }}
          onSwap={() => timelineEdit(id, { type: 'swap', a: selected, b: selected + 1 })}
          onRemove={() => timelineEdit(id, { type: 'remove', index: selected })}
          videoLength={
            shot.items.length === 1 && shot.items[0]!.kind === 'video'
              ? items.find((x) => x.id === shot.items[0]!.id)?.duration
              : undefined
          }
          onTrim={(start) =>
            setOptions(id, { trims: { ...variant.options.trims, [shot.items[0]!.id]: start } })
          }
        />
      )}
    </section>
  );
}

function ShotInspector({
  shot,
  index,
  count,
  onTransition,
  onMove,
  onSwap,
  onRemove,
  videoLength,
  onTrim,
}: {
  shot: Shot;
  index: number;
  count: number;
  onTransition: (t: Transition, time?: number) => void;
  onMove: (to: number) => void;
  onSwap: () => void;
  onRemove: () => void;
  videoLength?: number;
  onTrim: (start: number) => void;
}) {
  const len = shot.end - shot.start;
  const [tt, setTt] = useState(shot.transition === 'cut' ? 0 : transitionTime(shot));
  const item = shot.items[0];
  const [trim, setTrim] = useState(item?.srcIn ?? 0);
  const maxTt = Math.max(0.1, Math.min(1.5, len * 0.7));
  const trimMax = videoLength ? Math.max(0, videoLength - len) : 0;

  return (
    <div className="tl-inspector" aria-label={`Shot ${index + 1}`}>
      <p className="tl-info">
        <strong>Shot {index + 1}</strong> of {count} · {shotKind(shot)} · {clock(shot.start)}–
        {clock(shot.end)} ({len.toFixed(1)} s)
      </p>
      <div className="tl-controls">
        <label className="edit-field">
          <span>Comes in with</span>
          <select
            value={shot.transition}
            onChange={(e) => {
              const t = e.target.value as Transition;
              onTransition(t, t === 'cut' ? undefined : Math.min(maxTt, TRANSITION_TIME[t]));
            }}
          >
            {TIMELINE_TRANSITIONS.map((t) => (
              <option key={t} value={t}>
                {TRANSITION_LABEL[t]}
              </option>
            ))}
            {!TIMELINE_TRANSITIONS.includes(shot.transition) && (
              <option value={shot.transition}>{TRANSITION_LABEL[shot.transition]}</option>
            )}
          </select>
        </label>
        <label className="edit-field">
          <span>Transition length · {shot.transition === 'cut' ? '—' : `${tt.toFixed(2)} s`}</span>
          <input
            type="range"
            min={0.1}
            max={maxTt}
            step={0.05}
            value={Math.min(maxTt, Math.max(0.1, tt))}
            disabled={shot.transition === 'cut'}
            onChange={(e) => setTt(Number(e.target.value))}
            onPointerUp={() => onTransition(shot.transition, tt)}
            onKeyUp={() => onTransition(shot.transition, tt)}
          />
        </label>
        {videoLength !== undefined && trimMax > 0.1 && (
          <label className="edit-field">
            <span>
              Video plays from {clock(trim)} to {clock(trim + len)} of {clock(videoLength)}
            </span>
            <input
              type="range"
              min={0}
              max={trimMax}
              step={0.1}
              value={Math.min(trimMax, trim)}
              onChange={(e) => setTrim(Number(e.target.value))}
              onPointerUp={() => onTrim(trim)}
              onKeyUp={() => onTrim(trim)}
            />
          </label>
        )}
      </div>
      <div className="tl-actions">
        <button
          type="button"
          className="btn btn-sm"
          disabled={index === 0}
          onClick={() => onMove(index - 1)}
        >
          ← Earlier
        </button>
        <button
          type="button"
          className="btn btn-sm"
          disabled={index >= count - 1}
          onClick={() => onMove(index + 1)}
        >
          Later →
        </button>
        <button type="button" className="btn btn-sm" disabled={index >= count - 1} onClick={onSwap}>
          Swap with next
        </button>
        <button
          type="button"
          className="btn btn-sm btn-ghost"
          disabled={count <= 2}
          onClick={onRemove}
        >
          Remove shot
        </button>
      </div>
    </div>
  );
}

/** Follows the preview; its own component so the timeline doesn't redraw every frame. */
function Playhead({ pps }: { pps: number }) {
  const time = useStoryClock((s) => s.time);
  return <div className="tl-playhead" style={{ left: time * pps }} aria-hidden="true" />;
}
