import { runHeavy } from '../../lib/heavy.ts';
import type { AudioBufferSource, CanvasSource } from 'mediabunny';

/** The MP4 writer loads only when a video is made, keeping the first page light. */
const mediabunny = () => import('mediabunny');
import { canvasToBlob, context2d, createCanvas } from '../../lib/canvas.ts';
import { ensureFonts } from '../../lib/render/fonts.ts';
import { coverTime, drawFrame, type FrameSource } from './frame.ts';
import type { StoryPlan } from './plan.ts';
import { RenderSources } from './sources.ts';

export const FPS = 30;

export interface EncodeProgress {
  stage: 'waiting' | 'preparing' | 'rendering' | 'finishing';
  done: number;
  total: number;
}

const BITRATE: Array<[number, number]> = [
  [3840 * 2160, 40e6],
  [2560 * 1440, 22e6],
  [1920 * 1080, 12e6],
  [0, 6e6],
];

const bitrateFor = (w: number, h: number) => BITRATE.find(([px]) => w * h >= px)![1];

/** True when this browser can encode H.264 at this size with WebCodecs. */
export async function canUseWebCodecs(width: number, height: number): Promise<boolean> {
  if (typeof VideoEncoder === 'undefined') return false;
  try {
    const { canEncodeVideo } = await mediabunny();
    return await canEncodeVideo('avc', { width, height, bitrate: bitrateFor(width, height) });
  } catch {
    return false;
  }
}

let aacRegistered = false;
async function ensureAac() {
  if (aacRegistered) return;
  const { canEncodeAudio } = await mediabunny();
  if (!(await canEncodeAudio('aac'))) {
    const { registerAacEncoder } = await import('@mediabunny/aac-encoder');
    registerAacEncoder();
  }
  aacRegistered = true;
}

function audioToWav(buffer: AudioBuffer): Uint8Array {
  const ch = buffer.numberOfChannels;
  const n = buffer.length;
  const out = new DataView(new ArrayBuffer(44 + n * ch * 2));
  const w = (o: number, s: string) =>
    [...s].forEach((c, i) => out.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF');
  out.setUint32(4, 36 + n * ch * 2, true);
  w(8, 'WAVE');
  w(12, 'fmt ');
  out.setUint32(16, 16, true);
  out.setUint16(20, 1, true);
  out.setUint16(22, ch, true);
  out.setUint32(24, buffer.sampleRate, true);
  out.setUint32(28, buffer.sampleRate * ch * 2, true);
  out.setUint16(32, ch * 2, true);
  out.setUint16(34, 16, true);
  w(36, 'data');
  out.setUint32(40, n * ch * 2, true);
  const chans = Array.from({ length: ch }, (_, c) => buffer.getChannelData(c));
  let o = 44;
  for (let i = 0; i < n; i += 1) {
    for (let c = 0; c < ch; c += 1) {
      const v = Math.max(-1, Math.min(1, chans[c]![i]!));
      out.setInt16(o, v < 0 ? v * 0x8000 : v * 0x7fff, true);
      o += 2;
    }
  }
  return new Uint8Array(out.buffer);
}

interface EncodeArgs {
  plan: StoryPlan;
  width: number;
  height: number;
  audio: AudioBuffer | null;
  onProgress: (p: EncodeProgress) => void;
  isCancelled: () => boolean;
  /** Pictures to draw instead of the media library, by item id (e.g. rendered post slides). */
  images?: ReadonlyMap<string, FrameSource>;
}

/** Render every frame and encode an MP4 (H.264 + AAC). Uses WebCodecs, or ffmpeg.wasm when it isn't available. */
/**
 * The cover image for a story: the frame at `coverTime`, as a JPEG. Only the
 * shots on screen at that moment are loaded.
 */
export async function renderCover(plan: StoryPlan, width = 1080, height = 1920): Promise<Blob> {
  await ensureFonts();
  const t = coverTime(plan);
  const shots = plan.shots.filter((s) => s.end > t - 0.9 && s.start <= t);
  const mini: StoryPlan = { ...plan, shots };
  const sources = new RenderSources(Math.max(width, height));
  try {
    await sources.prepare(mini);
    for (const s of shots) await sources.advance(s, t - s.start);
    const canvas = createCanvas(width, height);
    drawFrame(context2d(canvas), mini, t, width, height, sources.sourceAt);
    return await canvasToBlob(canvas, 'image/jpeg', 0.92);
  } finally {
    sources.release();
  }
}

/** One video at a time: a second one waits (stage 'waiting') for the first. */
export function encodeStory(args: EncodeArgs): Promise<Blob> {
  return runHeavy(
    async () => {
      await ensureFonts();
      if (await canUseWebCodecs(args.width, args.height)) return encodeWebCodecs(args);
      return encodeFfmpeg(args);
    },
    () => args.onProgress({ stage: 'waiting', done: 0, total: 1 }),
  );
}

async function renderFrames(
  { plan, width, height, onProgress, isCancelled, images }: EncodeArgs,
  onFrame: (canvas: HTMLCanvasElement | OffscreenCanvas, index: number) => Promise<void>,
) {
  const sources = new RenderSources(Math.max(width, height));
  const sourceAt = images
    ? (item: { id: string }) => images.get(item.id) ?? null
    : sources.sourceAt;
  try {
    if (!images)
      await sources.prepare(plan, (done, total) => onProgress({ stage: 'preparing', done, total }));
    const canvas = createCanvas(width, height);
    const ctx = context2d(canvas);
    const total = Math.round(plan.duration * FPS);
    let shotIndex = -1;
    for (let f = 0; f < total; f += 1) {
      if (isCancelled()) throw new DOMException('Cancelled', 'AbortError');
      const t = f / FPS;
      const i = plan.shots.findIndex((s) => t >= s.start && t < s.end);
      if (i !== shotIndex) {
        // A fade draws the previous shot too, so finish it one shot later.
        if (shotIndex > 0) await sources.finishShot(plan.shots[shotIndex - 1]!);
        shotIndex = i;
      }
      const shot = plan.shots[i];
      if (shot && !images) await sources.advance(shot, t - shot.start);
      const prev = images ? undefined : plan.shots[i - 1];
      // Transitions draw the previous shot for up to 0.8 s (light leaks).
      if (prev && t - (shot?.start ?? 0) < 0.85) await sources.advance(prev, t - prev.start);
      drawFrame(ctx, plan, t, width, height, sourceAt);
      await onFrame(canvas, f);
      if (f % 10 === 0) onProgress({ stage: 'rendering', done: f, total });
    }
  } finally {
    sources.release();
  }
}

async function encodeWebCodecs(args: EncodeArgs): Promise<Blob> {
  const { width, height, audio, onProgress } = args;
  if (audio) await ensureAac();
  const { AudioBufferSource, BufferTarget, CanvasSource, Mp4OutputFormat, Output, QUALITY_HIGH } =
    await mediabunny();
  const target = new BufferTarget();
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target });
  let videoSource: CanvasSource | null = null;
  let audioSource: AudioBufferSource | null = null;
  let started = false;

  await renderFrames(args, async (canvas, f) => {
    if (!videoSource) {
      videoSource = new CanvasSource(canvas, {
        codec: 'avc',
        bitrate: bitrateFor(width, height),
        keyFrameInterval: 2,
      });
      output.addVideoTrack(videoSource, { frameRate: FPS });
      if (audio) {
        audioSource = new AudioBufferSource({ codec: 'aac', quality: QUALITY_HIGH });
        output.addAudioTrack(audioSource);
      }
      await output.start();
      started = true;
      if (audioSource && audio) await (audioSource as AudioBufferSource).add(audio);
    }
    await videoSource.add(f / FPS, 1 / FPS);
  });
  if (!started) throw new Error('Nothing to render.');
  onProgress({ stage: 'finishing', done: 1, total: 1 });
  await output.finalize();
  return new Blob([target.buffer!], { type: 'video/mp4' });
}

/** Fallback for browsers without WebCodecs H.264: JPEG frames into ffmpeg.wasm (slower, 720p). */
async function encodeFfmpeg(args: EncodeArgs): Promise<Blob> {
  const { FFmpeg } = await import('@ffmpeg/ffmpeg');
  const ffmpeg = new FFmpeg();
  await ffmpeg.load({ coreURL: '/ffmpeg/ffmpeg-core.js', wasmURL: '/ffmpeg/ffmpeg-core.wasm' });
  try {
    await renderFrames(args, async (canvas, f) => {
      const blob =
        'convertToBlob' in canvas
          ? await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.9 })
          : await new Promise<Blob>((ok, fail) =>
              canvas.toBlob((b) => (b ? ok(b) : fail(new Error('frame'))), 'image/jpeg', 0.9),
            );
      await ffmpeg.writeFile(
        `f${String(f).padStart(5, '0')}.jpg`,
        new Uint8Array(await blob.arrayBuffer()),
      );
    });
    const cmd = ['-framerate', String(FPS), '-i', 'f%05d.jpg'];
    if (args.audio) {
      await ffmpeg.writeFile('a.wav', audioToWav(args.audio));
      cmd.push('-i', 'a.wav', '-c:a', 'aac', '-b:a', '192k', '-shortest');
    }
    cmd.push(
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-crf',
      '20',
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      'out.mp4',
    );
    args.onProgress({ stage: 'finishing', done: 0, total: 1 });
    await ffmpeg.exec(cmd);
    const data = (await ffmpeg.readFile('out.mp4')) as Uint8Array;
    return new Blob([data.slice().buffer as ArrayBuffer], { type: 'video/mp4' });
  } finally {
    ffmpeg.terminate();
  }
}
