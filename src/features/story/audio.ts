import type { StoryPlan } from './plan.ts';

export const AUDIO_RATE = 48000;

/** Decode any audio (a song or a video's sound track) at 48 kHz stereo, or null if it has none. */
export async function decodeAudio(blob: Blob): Promise<AudioBuffer | null> {
  try {
    const ctx = new OfflineAudioContext(2, 1, AUDIO_RATE);
    return await ctx.decodeAudioData(await blob.arrayBuffer());
  } catch {
    return null;
  }
}

export interface MixInput {
  plan: StoryPlan;
  music: AudioBuffer | null;
  /** Where the clip starts in the song, seconds. */
  musicStart: number;
  /** Sound of each video by item id, when blending. */
  clips: Map<string, AudioBuffer>;
}

/**
 * The finished sound track: the song clip with a short fade in and a longer
 * fade out, and, when blending, each video's own sound under it while it's on
 * screen.
 */
export async function mixAudio({
  plan,
  music,
  musicStart,
  clips,
}: MixInput): Promise<AudioBuffer | null> {
  if (!music && clips.size === 0) return null;
  const length = Math.ceil(plan.duration * AUDIO_RATE);
  const ctx = new OfflineAudioContext(2, length, AUDIO_RATE);
  const end = plan.duration;

  if (music) {
    const src = ctx.createBufferSource();
    src.buffer = music;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, 0);
    gain.gain.linearRampToValueAtTime(1, 0.25);
    gain.gain.setValueAtTime(1, Math.max(0.3, end - 1.5));
    gain.gain.linearRampToValueAtTime(0, end);
    src.connect(gain).connect(ctx.destination);
    src.start(0, musicStart, end);
  }

  const clipLevel = music ? 0.45 : 1;
  for (const shot of plan.shots) {
    const item = shot.items[0];
    // Slowed videos would sound wrong, so only the music plays over them.
    if (!item || item.kind !== 'video' || shot.ramp) continue;
    const buffer = clips.get(item.id);
    if (!buffer) continue;
    const dur = shot.end - shot.start;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const gain = ctx.createGain();
    const fade = Math.min(0.08, dur / 4);
    gain.gain.setValueAtTime(0, shot.start);
    gain.gain.linearRampToValueAtTime(clipLevel, shot.start + fade);
    gain.gain.setValueAtTime(clipLevel, shot.end - fade);
    gain.gain.linearRampToValueAtTime(0, shot.end);
    src.connect(gain).connect(ctx.destination);
    src.start(shot.start, Math.min(item.srcIn, Math.max(0, buffer.duration - 0.05)), dur);
  }
  return ctx.startRendering();
}
