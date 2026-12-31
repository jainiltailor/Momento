import { makeThumbnail } from '../../lib/canvas.ts';
import { inTurn, keepCopy } from '../analysis/decode.ts';
import { isHeic } from './limits.ts';
import { readMp4CreationTime } from './mp4Date.ts';

export interface ReadResult {
  blob: Blob;
  width: number;
  height: number;
  takenAt: number | null;
  /** Where a photo was taken, from its metadata. */
  gps?: { lat: number; lon: number };
  duration?: number;
  thumb: Blob;
  convertedFromHeic?: boolean;
}

export class UnreadableMediaError extends Error {}

interface ExifMeta {
  takenAt: number | null;
  gps?: { lat: number; lon: number };
}

async function exifMeta(file: Blob): Promise<ExifMeta> {
  try {
    const { default: exifr } = await import('exifr');
    const tags = (await exifr.parse(file, {
      pick: [
        'DateTimeOriginal',
        'CreateDate',
        'DateTimeDigitized',
        'GPSLatitude',
        'GPSLongitude',
        'GPSLatitudeRef',
        'GPSLongitudeRef',
      ],
      gps: true,
    })) as Record<string, unknown> | undefined;
    const value = tags?.DateTimeOriginal ?? tags?.CreateDate ?? tags?.DateTimeDigitized;
    const takenAt =
      value instanceof Date && !Number.isNaN(value.getTime()) ? value.getTime() : null;
    const lat = tags?.latitude;
    const lon = tags?.longitude;
    // Where it was taken, kept in memory only, for the album's route map.
    const gps =
      typeof lat === 'number' &&
      typeof lon === 'number' &&
      Number.isFinite(lat) &&
      Number.isFinite(lon) &&
      (lat || lon)
        ? { lat, lon }
        : undefined;
    return gps ? { takenAt, gps } : { takenAt };
  } catch {
    return { takenAt: null };
  }
}

async function convertHeic(file: Blob): Promise<Blob> {
  const { default: heic2any } = await import('heic2any');
  const out = await heic2any({ blob: file, toType: 'image/jpeg', quality: 0.92 });
  return Array.isArray(out) ? (out[0] as Blob) : out;
}

/** Decode a photo (converting HEIC when the browser can't), read its date and make a thumbnail. */
export const readImage = (file: File): Promise<ReadResult> => inTurn(() => openImage(file));

async function openImage(file: File): Promise<ReadResult> {
  const metaPromise = exifMeta(file);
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
    await keepCopy(blob, bitmap, width, height);
    const meta = await metaPromise;
    return { blob, width, height, thumb, ...meta, convertedFromHeic };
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
