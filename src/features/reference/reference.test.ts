import { describe, expect, it } from 'vitest';
import { analyseReference, type RefFrame } from './analyse.ts';
import { refToDesign } from './template.ts';
import { buildDesignPlan } from '../story/design/compile.ts';
import type { MusicClip, StoryMedia, StoryOptions } from '../story/plan.ts';

const W = 72;
const H = 128;

/** A textured picture (so zooms and pans can be measured), tinted, zoomed by `zoom`. */
function picture(seed: number, zoom = 1, tint: [number, number, number] = [1, 1, 1], white = 0) {
  const d = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y += 1)
    for (let x = 0; x < W; x += 1) {
      const u = (x - W / 2) / zoom + W / 2;
      const v = (y - H / 2) / zoom + H / 2;
      const base = 128 + 90 * Math.sin(u * 0.45 + seed) * Math.cos(v * 0.33 + seed * 2);
      const i = (y * W + x) * 4;
      d[i] = Math.min(255, base * tint[0] + white);
      d[i + 1] = Math.min(255, base * tint[1] + white);
      d[i + 2] = Math.min(255, base * tint[2] + white);
      d[i + 3] = 255;
    }
  return d;
}

function withText(d: Uint8ClampedArray, letters: number) {
  // A row of white "letters" (bars with gaps) near the top.
  for (let k = 0; k < letters; k += 1)
    for (let y = 20; y < 30; y += 1)
      for (let x = 10 + k * 8; x < 15 + k * 8; x += 1) {
        const i = (y * W + x) * 4;
        d[i] = d[i + 1] = d[i + 2] = 255;
      }
  return d;
}

function reel(): RefFrame[] {
  const frames: RefFrame[] = [];
  let t = 0;
  const push = (data: Uint8ClampedArray) => {
    frames.push({ t: +t.toFixed(2), data });
    t += 0.1;
  };
  // Shot 1: a push-in with a title that builds, 2 s.
  for (let i = 0; i < 20; i += 1)
    push(withText(picture(1, 1 + i * 0.012), Math.min(6, 1 + Math.floor(i / 3))));
  // Shot 2: lands with a white flash, 1.5 s.
  push(picture(2, 1, [1, 1, 1], 200));
  push(picture(2, 1, [1, 1, 1], 120));
  for (let i = 0; i < 13; i += 1) push(picture(2, 1, [1.1, 0.9, 0.7]));
  // Shot 3: a dip to black, 1.5 s.
  push(picture(3, 1, [0.05, 0.05, 0.05]));
  for (let i = 0; i < 14; i += 1) push(picture(3, 1, [0.7, 0.9, 1.2]));
  return frames;
}

describe('reading a reference reel', () => {
  it('finds the cuts, the flash and the dip, the push-in and the building title', () => {
    const edit = analyseReference(reel(), W, H, 5);
    expect(edit.shots.length).toBe(3);
    expect(edit.shots[1]!.transition).toBe('flash');
    expect(edit.shots[2]!.transition).toBe('dip');
    expect(edit.shots[0]!.camera).toBe('push');
    expect(edit.shots[0]!.text?.builds).toBe(true);
    expect(edit.shots[0]!.text!.y).toBeLessThan(0.3);
  });

  it('becomes a design timed in beats that fits any song', () => {
    const edit = analyseReference(reel(), W, H, 5);
    const made = refToDesign(edit, 0.5, 'ref-test');
    expect(made.summary[0]).toMatch(/3 shots/);
    expect(made.summary.join(' ')).toMatch(/letter by letter/);
    const blocks = [...made.design.intro, ...made.design.body, ...made.design.outro];
    expect(blocks[0]!.beats).toBeCloseTo(4, 0);
    expect(blocks[1]!.transition).toBe('flash');
    const media: StoryMedia[] = Array.from({ length: 8 }, (_, i) => ({
      id: `p${i}`,
      kind: 'image',
      takenAt: i * 1000,
      score: 50 + i,
    }));
    const beats = Array.from({ length: 60 }, (_, i) => +(i * 0.4).toFixed(2));
    const music: MusicClip = {
      beats,
      downbeats: beats.filter((_, i) => i % 4 === 0),
      energy: [],
      energyStep: 0.5,
      pace: 'fast',
      hasClearBeat: true,
    };
    const o: StoryOptions = {
      variant: 'montage',
      vibe: 'energetic',
      length: 12,
      fit: false,
      text: 'title',
      title: 'Goa',
      subtitle: '',
      speed: 1,
      mood: made.design.mood,
      font: made.design.font,
      exclude: [],
    };
    const plan = buildDesignPlan(made.design, media, music, o);
    expect(plan.duration).toBeCloseTo(12, 0);
    // The reference's 2 s first shot is 4 beats: 1.6 s at this faster song.
    expect(plan.shots[0]!.end).toBeCloseTo(1.6, 1);
    const title = plan.shots[0]!.layers?.find((l) => l.kind === 'text');
    expect(title && title.kind === 'text' && title.text).toBe('Goa');
  });
});
