/**
 * Pictures drawn one at a time while people look around: the newest request
 * first, and only so many kept. Shared by stamps and books.
 */
import { onStartOver } from '../app/session.ts';
import { lowMemoryDevice } from './device.ts';

interface Job {
  key: string;
  run: () => Promise<Blob>;
  done: Array<(url: string | null) => void>;
}

const urls = new Map<string, string>();
const queue: Job[] = [];
let busy = false;
const KEEP = lowMemoryDevice() ? 40 : 160;

function remember(key: string, url: string) {
  urls.set(key, url);
  while (urls.size > KEEP) {
    const [old, u] = urls.entries().next().value as [string, string];
    urls.delete(old);
    // Anything still on screen has its pixels already; the URL is only needed to load.
    setTimeout(() => URL.revokeObjectURL(u), 2000);
  }
}

async function pump() {
  if (busy) return;
  busy = true;
  try {
    for (let job = queue.pop(); job; job = queue.pop()) {
      let url: string | null = null;
      try {
        url = URL.createObjectURL(await job.run());
        remember(job.key, url);
      } catch (err) {
        console.error('Preview failed', err);
      }
      for (const d of job.done) d(url);
      await new Promise((r) => setTimeout(r, 0));
    }
  } finally {
    busy = false;
  }
}

export const previewsBusy = () => busy;

/** A preview by key: at once if it is known, else queued. Returns a cancel function. */
export function requestPreview(
  key: string,
  run: () => Promise<Blob>,
  done: (url: string | null) => void,
): () => void {
  const hit = urls.get(key);
  if (hit) {
    urls.delete(key);
    urls.set(key, hit);
    done(hit);
    return () => undefined;
  }
  let live = true;
  const cb = (url: string | null) => {
    if (live) done(url);
  };
  const waiting = queue.find((j) => j.key === key);
  if (waiting) waiting.done.push(cb);
  else queue.push({ key, run, done: [cb] });
  void pump();
  return () => {
    live = false;
    const i = queue.findIndex((j) => j.key === key);
    const job = queue[i];
    if (!job) return;
    job.done = job.done.filter((d) => d !== cb);
    if (!job.done.length) queue.splice(i, 1);
  };
}

export function forgetPreviews() {
  queue.length = 0;
  urls.forEach((u) => URL.revokeObjectURL(u));
  urls.clear();
}

onStartOver(forgetPreviews);
