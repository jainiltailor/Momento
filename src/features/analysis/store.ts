import { wrap, transfer, type Remote } from 'comlink';
import { create } from 'zustand';
import { onStartOver } from '../../app/session.ts';
import { context2d, createCanvas } from '../../lib/canvas.ts';
import { lowMemoryDevice } from '../../lib/device.ts';
import { onPictureChanged } from '../media/changed.ts';
import { useMedia } from '../media/store.ts';
import type { MediaItem } from '../media/types.ts';
import type { AnalysisWorkerApi } from './analysis.worker.ts';
import { detectCapabilities, deviceTier, type Capabilities, type Tier } from './capability.ts';
import { classify, type Label } from './classifier.ts';
import { decodeScaled } from './decode.ts';
import { findDuplicates } from './duplicates.ts';
import { detectFaces, type FaceBox } from './faces.ts';
import { flagsOf, measure, qualityScore, type ImageMetrics, type QualityFlags } from './metrics.ts';
import type { Moment } from './moments.ts';
import { analyseVideo } from './video.ts';
import { onShed } from '../../lib/memory.ts';
import { unloadClassifier } from './classifier.ts';
import { unloadFaceDetector } from './faces.ts';

export interface PhotoAnalysis {
  kind: 'image';
  metrics: ImageMetrics;
  flags: QualityFlags;
  /** null when face detection is unavailable. */
  faces: FaceBox[] | null;
  /** What's in the photo (ImageNet labels), or null without the classifier. */
  labels: Label[] | null;
  score: number;
  /** Set when this photo is a near-duplicate of a better one. */
  duplicateOf?: string;
}

export interface VideoAnalysisResult {
  kind: 'video';
  moments: Moment[];
  faceRatio: number | null;
  hasAudio: boolean;
  score: number;
}

export type ItemAnalysis = PhotoAnalysis | VideoAnalysisResult;

interface AnalysisState {
  results: Record<string, ItemAnalysis>;
  /** Ids that could not be analysed (still usable, just unscored). */
  failed: string[];
  running: boolean;
  done: number;
  total: number;
  /** null until the first photo was checked. */
  facesAvailable: boolean | null;
  capabilities: Capabilities | null;
  tier: Tier | null;
  reset: () => void;
}

const ANALYSIS_SIZE = 512;
const PHOTO_CONCURRENCY = lowMemoryDevice() ? 1 : 2;

export const useAnalysis = create<AnalysisState>((set) => ({
  results: {},
  failed: [],
  running: false,
  done: 0,
  total: 0,
  facesAvailable: null,
  capabilities: null,
  tier: null,
  reset: () => {
    generation += 1;
    queue.length = 0;
    queued.clear();
    set({ results: {}, failed: [], running: false, done: 0, total: 0 });
  },
}));

let generation = 0;
const queue: MediaItem[] = [];
const queued = new Set<string>();
let worker: Remote<AnalysisWorkerApi> | null | undefined;
let rawWorker: Worker | null = null;

// In the background, with nothing left to read: free the detectors and the worker.
onShed(async () => {
  if (useAnalysis.getState().running || queue.length) return;
  await Promise.all([unloadFaceDetector(), unloadClassifier()]);
  rawWorker?.terminate();
  rawWorker = null;
  worker = undefined;
});

function getWorker(): Remote<AnalysisWorkerApi> | null {
  if (worker !== undefined) return worker;
  try {
    if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined') throw new Error();
    rawWorker = new Worker(new URL('./analysis.worker.ts', import.meta.url), { type: 'module' });
    worker = wrap<AnalysisWorkerApi>(rawWorker);
  } catch {
    worker = null;
  }
  return worker;
}

async function measureBitmap(bitmap: ImageBitmap): Promise<ImageMetrics> {
  const w = getWorker();
  if (w) {
    try {
      const copy = await createImageBitmap(bitmap);
      return await w.measureBitmap(transfer(copy, [copy]));
    } catch {
      worker = null; // fall back to the main thread from now on
    }
  }
  const canvas = createCanvas(bitmap.width, bitmap.height);
  const ctx = context2d(canvas);
  ctx.drawImage(bitmap, 0, 0);
  const { data, width, height } = ctx.getImageData(0, 0, bitmap.width, bitmap.height);
  return measure({ data, width, height });
}

async function analysePhoto(item: MediaItem): Promise<PhotoAnalysis> {
  const bitmap = await decodeScaled(item.blob, item.width, item.height, ANALYSIS_SIZE);
  try {
    const faces = await detectFaces(bitmap, bitmap.width, bitmap.height);
    const labels = await classify(bitmap);
    const metrics = await measureBitmap(bitmap);
    return {
      kind: 'image',
      metrics,
      flags: flagsOf(metrics),
      faces,
      labels,
      score: qualityScore(metrics, faces?.length ?? 0),
    };
  } finally {
    bitmap.close();
  }
}

function applyDuplicates(results: Record<string, ItemAnalysis>) {
  const items = useMedia.getState().items;
  const hashed = items.flatMap((item) => {
    const r = results[item.id];
    return r?.kind === 'image'
      ? [{ id: item.id, hash: r.metrics.hash, takenAt: item.takenAt, score: r.score }]
      : [];
  });
  const dupes = findDuplicates(hashed);
  const next: Record<string, ItemAnalysis> = {};
  for (const [id, r] of Object.entries(results)) {
    next[id] = r.kind === 'image' ? { ...r, duplicateOf: dupes.get(id) } : r;
  }
  return next;
}

let running = false;

async function drain() {
  if (running) return;
  running = true;
  const gen = generation;
  useAnalysis.setState({ running: true });
  try {
    if (!useAnalysis.getState().capabilities) {
      const capabilities = await detectCapabilities();
      if (gen !== generation) return;
      useAnalysis.setState({ capabilities, tier: deviceTier(capabilities) });
    }
    while (queue.length && gen === generation) {
      // Photos first (fast), then videos one at a time.
      const photos = queue.filter((i) => i.kind === 'image').slice(0, PHOTO_CONCURRENCY);
      const batch = photos.length ? photos : [queue.find((i) => i.kind === 'video')!];
      for (const item of batch) queue.splice(queue.indexOf(item), 1);

      await Promise.all(
        batch.map(async (item) => {
          let result: ItemAnalysis | null = null;
          try {
            if (item.kind === 'image') {
              result = await analysePhoto(item);
            } else {
              const v = await analyseVideo(
                item.blob,
                item.width,
                item.height,
                () => gen !== generation,
              );
              if (v) {
                const best = v.moments.reduce((m, x) => Math.max(m, x.score), 0);
                result = {
                  kind: 'video',
                  ...v,
                  score: Math.round(60 + 30 * best + (v.faceRatio ?? 0) * 10),
                };
              }
            }
          } catch {
            result = null;
          }
          if (gen !== generation) return;
          const stillThere = useMedia.getState().items.some((i) => i.id === item.id);
          useAnalysis.setState((s) => {
            const facesAvailable =
              result?.kind === 'image'
                ? s.facesAvailable || result.faces !== null
                : s.facesAvailable;
            if (!stillThere) return { done: s.done + 1 };
            if (!result) return { failed: [...s.failed, item.id], done: s.done + 1 };
            const results = { ...s.results, [item.id]: result };
            return {
              results: result.kind === 'image' ? applyDuplicates(results) : results,
              done: s.done + 1,
              facesAvailable,
            };
          });
        }),
      );
    }
  } finally {
    running = false;
    if (gen === generation) useAnalysis.setState({ running: false });
    if (queue.length && gen === generation) void drain();
  }
}

/** Queue any ready, unanalysed items and start working. */
export function syncAnalysis() {
  const { items } = useMedia.getState();
  const { results, failed } = useAnalysis.getState();
  const ids = new Set(items.map((i) => i.id));

  // Forget results for removed items.
  const stale = Object.keys(results).filter((id) => !ids.has(id));
  if (stale.length) {
    useAnalysis.setState((s) => {
      const next = { ...s.results };
      for (const id of stale) delete next[id];
      return { results: applyDuplicates(next), failed: s.failed.filter((id) => ids.has(id)) };
    });
  }

  let added = 0;
  for (const item of items) {
    if (
      item.status !== 'ready' ||
      queued.has(item.id) ||
      results[item.id] ||
      failed.includes(item.id)
    ) {
      continue;
    }
    queued.add(item.id);
    queue.push(item);
    added += 1;
  }
  if (added) {
    useAnalysis.setState((s) => ({ total: s.total + added }));
    void drain();
  }
}

/** A photo was cropped: check it again as it is now. */
onPictureChanged((id) => {
  const waiting = queue.findIndex((i) => i.id === id);
  if (waiting >= 0) queue.splice(waiting, 1);
  queued.delete(id);
  useAnalysis.setState((s) => {
    const results = { ...s.results };
    delete results[id];
    return {
      results,
      failed: s.failed.filter((f) => f !== id),
      total: s.total - (waiting >= 0 ? 1 : 0),
    };
  });
});

/** Resolves when these photos have been checked, or after a while. */
export function whenChecked(ids: readonly string[], most = 15_000): Promise<void> {
  const ready = () => {
    const { results, failed } = useAnalysis.getState();
    return ids.every((id) => results[id] || failed.includes(id));
  };
  if (ready()) return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      stop();
      resolve();
    };
    const timer = setTimeout(done, most);
    const stop = useAnalysis.subscribe(() => ready() && done());
  });
}

let started = false;

onStartOver(() => useAnalysis.getState().reset());

/** Keep analysis in step with the media library. Call once at startup. */
export function startAnalysisSync() {
  if (started) return;
  started = true;
  useMedia.subscribe(() => syncAnalysis());
  syncAnalysis();
}

/** Media items ranked best first, skipping near-duplicates unless asked. */
export function rankItems(
  items: readonly MediaItem[],
  results: Record<string, ItemAnalysis>,
  { includeDuplicates = false } = {},
): MediaItem[] {
  return items
    .filter((i) => {
      const r = results[i.id];
      return includeDuplicates || !(r?.kind === 'image' && r.duplicateOf);
    })
    .sort((a, b) => (results[b.id]?.score ?? 50) - (results[a.id]?.score ?? 50));
}
