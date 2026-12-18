import { laplacianVariance, toGray } from './metrics.ts';
import { detectFaces } from './faces.ts';
import { pickMoments, sampleTimes, type FrameSample, type Moment } from './moments.ts';

const SAMPLE_W = 160;
const FACE_CHECKS = 24;
const MAX_AUDIO_BYTES = 250 * 1024 * 1024;

export interface VideoAnalysis {
  moments: Moment[];
  /** Samples with faces / samples checked. */
  faceRatio: number | null;
  hasAudio: boolean;
}

function seek(video: HTMLVideoElement, t: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error('seek timeout')), 8000);
    video.addEventListener(
      'seeked',
      () => {
        window.clearTimeout(timer);
        resolve();
      },
      { once: true },
    );
    video.currentTime = t;
  });
}

/** Loudness per sample time from the video's audio track, or null if not decodable. */
async function loudnessAt(file: Blob, times: readonly number[]): Promise<number[] | null> {
  if (file.size > MAX_AUDIO_BYTES || typeof OfflineAudioContext === 'undefined') return null;
  try {
    const ctx = new OfflineAudioContext(1, 1, 22050);
    const audio = await ctx.decodeAudioData(await file.arrayBuffer());
    const ch = audio.getChannelData(0);
    const half = Math.floor(audio.sampleRate * 0.25);
    return times.map((t) => {
      const c = Math.floor(t * audio.sampleRate);
      let sum = 0;
      let n = 0;
      for (let i = Math.max(0, c - half); i < Math.min(ch.length, c + half); i += 4) {
        sum += ch[i]! * ch[i]!;
        n += 1;
      }
      return n ? Math.sqrt(sum / n) : 0;
    });
  } catch {
    return null; // no audio track, or a codec the browser can't decode
  }
}

/** Sample frames across a video and choose its best moments. */
export async function analyseVideo(
  file: Blob,
  width: number,
  height: number,
  isCancelled: () => boolean,
): Promise<VideoAnalysis | null> {
  const url = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.src = url;
  const sw = SAMPLE_W;
  const sh = Math.max(1, Math.round((SAMPLE_W * height) / Math.max(1, width)));
  const canvas = document.createElement('canvas');
  canvas.width = sw;
  canvas.height = sh;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  try {
    await new Promise<void>((resolve, reject) => {
      video.addEventListener('loadeddata', () => resolve(), { once: true });
      video.addEventListener('error', () => reject(new Error('video error')), { once: true });
    });
    if (!ctx) return null;
    const duration = video.duration;
    const times = sampleTimes(duration);
    const faceEvery = Math.max(1, Math.floor(times.length / FACE_CHECKS));
    const loudness = loudnessAt(file, times);

    const samples: FrameSample[] = [];
    let prev: Float32Array | null = null;
    let faceSamples = 0;
    let faceHits = 0;
    let facesAvailable = true;

    for (let i = 0; i < times.length; i += 1) {
      if (isCancelled()) return null;
      await seek(video, times[i]!);
      ctx.drawImage(video, 0, 0, sw, sh);
      const { data } = ctx.getImageData(0, 0, sw, sh);
      const gray = toGray({ data, width: sw, height: sh });
      let motion = 0;
      if (prev) {
        let sum = 0;
        for (let p = 0; p < gray.length; p += 1) sum += Math.abs(gray[p]! - prev[p]!);
        motion = sum / gray.length;
      }
      let brightness = 0;
      for (const v of gray) brightness += v;
      brightness /= gray.length;
      const sample: FrameSample = {
        t: times[i]!,
        motion,
        sharpness: laplacianVariance(gray, sw, sh),
        brightness,
      };
      if (facesAvailable && i % faceEvery === 0) {
        const faces = await detectFaces(video, video.videoWidth, video.videoHeight);
        if (faces === null) facesAvailable = false;
        else {
          sample.faces = faces.length;
          faceSamples += 1;
          if (faces.length) faceHits += 1;
        }
      }
      samples.push(sample);
      prev = gray;
    }
    if (samples.length > 1) samples[0]!.motion = samples[1]!.motion;

    const loud = await loudness;
    if (loud) samples.forEach((s, i) => (s.loudness = loud[i]));
    return {
      moments: pickMoments(samples, duration),
      faceRatio: facesAvailable && faceSamples ? faceHits / faceSamples : null,
      hasAudio: loud !== null && loud.some((v) => v > 0.01),
    };
  } catch {
    return null;
  } finally {
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(url);
  }
}
