import { ALL_FORMATS, BlobSource, CanvasSink, Input } from 'mediabunny';
import { decodeScaled } from '../analysis/decode.ts';
import { useAnalysis } from '../analysis/store.ts';
import { useMedia } from '../media/store.ts';
import type { FrameSource } from './frame.ts';
import { gradeForStory } from './grade.ts';
import type { Shot, ShotItem, StoryPlan } from './plan.ts';
import { itemsInPlan, videoTime } from './frame.ts';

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

  constructor(private readonly longSide: number) {}

  async prepare(plan: StoryPlan, onProgress?: (done: number, total: number) => void) {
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
      if (it.last) this.current.set(key, it.last);
    }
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
  }
}
