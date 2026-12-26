import { lowMemoryDevice } from '../../lib/device.ts';
import { ANALYSIS_RATE } from './beats.ts';

/** Phones get lower limits: decoding a long track can pass their memory limit. */
const PHONE = lowMemoryDevice();
export const MAX_MUSIC_BYTES = (PHONE ? 30 : 60) * 1024 * 1024;
export const MAX_MUSIC_SECONDS = (PHONE ? 10 : 15) * 60;
export const MUSIC_ACCEPT = 'audio/*,.mp3,.m4a,.aac,.wav,.ogg,.oga,.flac,.opus';

const AUDIO_EXT = /\.(mp3|m4a|aac|wav|ogg|oga|flac|opus|weba)$/i;

export function isAudioFile(file: Pick<File, 'name' | 'type'>): boolean {
  return file.type.startsWith('audio/') || AUDIO_EXT.test(file.name);
}

export class MusicError extends Error {}

/** Decode a song to mono samples at the analysis rate (the browser resamples). */
export async function decodeToMono(file: Blob): Promise<Float32Array> {
  if (file.size > MAX_MUSIC_BYTES)
    throw new MusicError(
      `That file is over ${MAX_MUSIC_BYTES / 1048576} MB. Try a shorter song or an MP3.`,
    );
  const Ctx =
    globalThis.OfflineAudioContext ??
    (globalThis as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext })
      .webkitOfflineAudioContext;
  if (!Ctx) throw new MusicError('This browser cannot read audio files.');
  const ctx = new Ctx(1, 1, ANALYSIS_RATE);
  let audio: AudioBuffer;
  try {
    // The file's bytes are only needed for the decode: not kept after it.
    audio = await ctx.decodeAudioData(await file.arrayBuffer());
  } catch {
    throw new MusicError(
      "This audio format can't be read in this browser. MP3 or M4A work everywhere.",
    );
  }
  if (audio.duration > MAX_MUSIC_SECONDS)
    throw new MusicError(`Songs can be up to ${MAX_MUSIC_SECONDS / 60} minutes long.`);
  if (audio.duration < 3) throw new MusicError('That track is too short.');
  const out = new Float32Array(audio.length);
  for (let c = 0; c < audio.numberOfChannels; c += 1) {
    const ch = audio.getChannelData(c);
    for (let i = 0; i < out.length; i += 1) out[i]! += ch[i]! / audio.numberOfChannels;
  }
  return out;
}
