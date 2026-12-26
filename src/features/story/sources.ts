import type { CanvasSink, Input } from 'mediabunny';
import { decodeScaled } from '../analysis/decode.ts';
import { useAnalysis } from '../analysis/store.ts';
import { useMedia } from '../media/store.ts';
import type { FrameSource } from './frame.ts';
import { gradeForStory } from './grade.ts';
import type { Shot, ShotItem, StoryPlan } from './plan.ts';
import { itemsInPlan, videoTime } from './frame.ts';
import { context2d, createCanvas, type AnyCanvas } from '../../lib/canvas.ts';
import { subjectLayer, swapBackground } from '../../lib/render/subject.ts';
import { maskOf, useCutouts } from '../cutout/store.ts';
import { attachSubject, subjectNeeds } from './subjects.ts';
import { maskCoverage } from '../cutout/mask.ts';
import type { Mask } from '../cutout/cutout.worker.ts';

const FPS = 30;

/**
 * Pictures for the final render: photos decoded once at output size, and
 * video frames decoded in order with WebCodecs (through Mediabunny), one shot
 * at a time.
 */
export class RenderSources {
  private photos = new Map<string, FrameSource>();
  private inputs = new Map<string, { input: Input; sink: CanvasSink; duration: number }>();
  private iterators = new Map<
    string,
    {
      gen: AsyncGenerator<{ canvas: HTMLCanvasElement | OffscreenCanvas } | null>;
      last: FrameSource | null;
      pos: number;
    }
  >();
  private current = new Map<string, FrameSource>();
  private plan: StoryPlan | null = null;
  /** Background swaps: a canvas per shot and video, and the last mask made. */
  private swaps = new Map<string, { out: AnyCanvas; mask: Mask | null; frames: number }>();

  constructor(private readonly longSide: number) {}

  async prepare(plan: StoryPlan, onProgress?: (done: number, total: number) => void) {
    this.plan = plan;
    const items = useMedia.getState().items;
    const results = useAnalysis.getState().results;
    const used = [...itemsInPlan(plan)];
    let done = 0;
    for (const [id, info] of used) {
      const item = items.find((i) => i.id === id);
      if (!item) continue;
      if (info.kind === 'image') {
        const decoded = await decodeScaled(
          item.blob,
          item.width,
          item.height,
          Math.round(this.longSide * 1.2),
        );
        const bitmap = await gradeForStory(decoded, plan.mood);
        const r = results[id];
        this.photos.set(id, {
          image: bitmap,
          width: bitmap.width,
          height: bitmap.height,
          faces: r?.kind === 'image' ? r.faces : null,
        });
      } else {
        const { ALL_FORMATS, BlobSource, CanvasSink, Input } = await import('mediabunny');
        const input = new Input({ source: new BlobSource(item.blob), formats: ALL_FORMATS });
        const track = await input.getPrimaryVideoTrack();
        if (track) {
          const ratio = track.displayWidth / track.displayHeight;
          const width = Math.round(
            Math.min(
              track.displayWidth,
              ratio >= 1 ? this.longSide * 1.2 : this.longSide * 1.2 * ratio,
            ),
          );
          const sink = new CanvasSink(track, { width, poolSize: 3 });
          this.inputs.set(id, { input, sink, duration: await input.computeDuration() });
        }
      }
      done += 1;
      onProgress?.(done, used.length);
    }
    for (const [id, need] of subjectNeeds(plan)) {
      const src = this.photos.get(id);
      if (!src) continue;
      const mask = await useCutouts.getState().subject(id);
      if (mask) this.photos.set(id, attachSubject(src, mask, need.plate));
    }
  }

  private key(shot: Shot, item: ShotItem) {
    return `${shot.start}:${item.id}:${item.srcIn}`;
  }

  /**
   * Advance every video in this shot to `localTime`. Call once per frame,
   * in order, before drawing.
   */
  async advance(shot: Shot, localTime: number) {
    for (const item of shot.items) {
      if (item.kind !== 'video') continue;
      const v = this.inputs.get(item.id);
      if (!v) continue;
      const key = this.key(shot, item);
      let it = this.iterators.get(key);
      if (!it) {
        const frames = Math.ceil((shot.end - shot.start) * FPS) + 2;
        const times = Array.from({ length: frames }, (_, i) =>
          Math.min(v.duration - 0.04, videoTime(shot, item, i / FPS)),
        );
        it = { gen: v.sink.canvasesAtTimestamps(times), last: null, pos: -1 };
        this.iterators.set(key, it);
      }
      const want = Math.floor(localTime * FPS + 1e-6);
      // Pull frames until we reach the one for this time.
      while (it.pos < want) {
        const next = await it.gen.next();
        it.pos += 1;
        if (next.done) break;
        if (next.value) {
          const c = next.value.canvas;
          it.last = { image: c, width: c.width, height: c.height, faces: null };
        }
      }
      if (!it.last) continue;
      const swap = this.plan?.videoBg?.[item.id];
      this.current.set(key, swap ? await this.swapped(key, it.last, swap) : it.last);
    }
  }

  /** The frame with what's behind people blurred or a colour. A new mask every third frame. */
  private async swapped(
    key: string,
    frame: FrameSource,
    swap: { bg: 'blur' | 'color'; color?: string },
  ): Promise<FrameSource> {
    const w = frame.width;
    const h = frame.height;
    let s = this.swaps.get(key);
    if (!s || s.out.width !== w || s.out.height !== h) {
      s = { out: createCanvas(w, h), mask: null, frames: 0 };
      this.swaps.set(key, s);
    }
    if (!s.mask || s.frames % 3 === 0) {
      const m = await maskOf(frame.image, w, h, 320);
      // No one in the frame: leave it as it is rather than painting it all over.
      s.mask = m && maskCoverage(m.alpha) >= 0.01 ? m : null;
    }
    s.frames += 1;
    const ctx = context2d(s.out);
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(frame.image, 0, 0, w, h);
    if (s.mask) {
      const subject = subjectLayer(
        s.out as CanvasImageSource,
        s.mask,
        w,
        h,
        { sx: 0, sy: 0, sw: w, sh: h },
        w,
        h,
      );
      swapBackground(s.out, subject, swap.bg, swap.color);
    }
    return { image: s.out as CanvasImageSource, width: w, height: h, faces: null };
  }

  /** Close iterators of shots that have finished. */
  async finishShot(shot: Shot) {
    for (const item of shot.items) {
      const key = this.key(shot, item);
      const it = this.iterators.get(key);
      if (it) {
        await it.gen.return(undefined);
        this.iterators.delete(key);
        this.current.delete(key);
        this.swaps.delete(key);
      }
    }
  }

  sourceAt = (item: ShotItem, shot: Shot): FrameSource | null => {
    if (item.kind === 'image') return this.photos.get(item.id) ?? null;
    return this.current.get(this.key(shot, item)) ?? null;
  };

  release() {
    for (const p of this.photos.values()) (p.image as ImageBitmap).close?.();
    this.photos.clear();
    for (const it of this.iterators.values()) void it.gen.return(undefined);
    this.iterators.clear();
    for (const v of this.inputs.values()) v.input.dispose?.();
    this.inputs.clear();
    this.current.clear();
    this.swaps.clear();
  }
}
