import { makeThumbnail } from '../../lib/canvas.ts';
import { isHeic } from './limits.ts';
import { readMp4CreationTime } from './mp4Date.ts';

export interface ReadResult {
  blob: Blob;
  width: number;
  height: number;
  takenAt: number | null;
  duration?: number;
  thumb: Blob;
  convertedFromHeic?: boolean;
}

export class UnreadableMediaError extends Error {}

async function exifDate(file: Blob): Promise<number | null> {
  try {
    const { default: exifr } = await import('exifr');
    const tags = (await exifr.parse(file, {
      pick: ['DateTimeOriginal', 'CreateDate', 'DateTimeDigitized'],
    })) as Record<string, unknown> | undefined;
    const value = tags?.DateTimeOriginal ?? tags?.CreateDate ?? tags?.DateTimeDigitized;
    return value instanceof Date && !Number.isNaN(value.getTime()) ? value.getTime() : null;
  } catch {
    return null;
  }
}

async function convertHeic(file: Blob): Promise<Blob> {
  const { default: heic2any } = await import('heic2any');
  const out = await heic2any({ blob: file, toType: 'image/jpeg', quality: 0.92 });
  return Array.isArray(out) ? (out[0] as Blob) : out;
}

/** Decode a photo (converting HEIC when the browser can't), read its date and make a thumbnail. */
export async function readImage(file: File): Promise<ReadResult> {
  const takenAtPromise = exifDate(file);
  let blob: Blob = file;
  let convertedFromHeic = false;
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    if (!isHeic(file)) throw new UnreadableMediaError('This photo could not be opened.');
    try {
      blob = await convertHeic(file);
      convertedFromHeic = true;
      bitmap = await createImageBitmap(blob);
    } catch {
      throw new UnreadableMediaError('This HEIC photo could not be converted.');
    }
  }
  try {
    const { width, height } = bitmap;
    const thumb = await makeThumbnail(bitmap, width, height);
    return { blob, width, height, thumb, takenAt: await takenAtPromise, convertedFromHeic };
  } finally {
    bitmap.close();
  }
}

function waitFor(el: HTMLMediaElement, event: string, timeoutMs: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => {
      cleanup();
      reject(new UnreadableMediaError('This video took too long to open.'));
    }, timeoutMs);
    const onOk = () => {
      cleanup();
      resolve();
    };
    const onErr = () => {
      cleanup();
      reject(new UnreadableMediaError('This video format cannot be played in this browser.'));
    };
    const cleanup = () => {
      window.clearTimeout(timer);
      el.removeEventListener(event, onOk);
      el.removeEventListener('error', onErr);
    };
    el.addEventListener(event, onOk, { once: true });
    el.addEventListener('error', onErr, { once: true });
  });
}

/** Read a video's size and length, its creation date, and a thumbnail frame. */
export async function readVideo(file: File): Promise<ReadResult> {
  const takenAtPromise = readMp4CreationTime(file);
  const url = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.src = url;
  try {
    await waitFor(video, 'loadedmetadata', 20000);
    const duration = Number.isFinite(video.duration) ? video.duration : 0;
    const width = video.videoWidth;
    const height = video.videoHeight;
    if (!width || !height) throw new UnreadableMediaError('This video has no picture.');
    video.currentTime = Math.min(1, duration * 0.2);
    await waitFor(video, 'seeked', 20000);
    const thumb = await makeThumbnail(video, width, height);
    return { blob: file, width, height, duration, thumb, takenAt: await takenAtPromise };
  } finally {
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(url);
  }
}
