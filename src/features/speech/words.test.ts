import { describe, expect, it } from 'vitest';
import { attachSpeech } from '../story/speech.ts';
import type { StoryPlan } from '../story/plan.ts';
import { chunksToWords, groupWords, retimeText, wordsBetween } from './words.ts';

describe('speech words', () => {
  it('spreads words over each chunk, longer words taking longer', () => {
    const w = chunksToWords([{ text: ' Hi everybody', timestamp: [1, 2] }]);
    expect(w.map((x) => x.text)).toEqual(['Hi', 'everybody']);
    expect(w[0]!.start).toBe(1);
    expect(w[1]!.end).toBeCloseTo(2);
    expect(w[1]!.end - w[1]!.start).toBeGreaterThan(w[0]!.end - w[0]!.start);
  });

  it('drops Whisper noise and fills in a missing end time', () => {
    const w = chunksToWords(
      [
        { text: ' [Music]', timestamp: [0, 3] },
        { text: ' Thank you.', timestamp: [3, 4] },
        { text: ' see you soon', timestamp: [5, null] },
      ],
      7,
    );
    expect(w.map((x) => x.text)).toEqual(['see', 'you', 'soon']);
    expect(w.at(-1)!.end).toBeCloseTo(7);
  });

  it('groups words into short captions at punctuation and pauses', () => {
    const w = chunksToWords([
      { text: 'Hello everyone. Welcome to Goa', timestamp: [0, 2.5] },
      { text: 'today', timestamp: [4, 4.5] },
    ]);
    const g = groupWords(w, 3);
    expect(g.map((x) => x.words.map((y) => y.text).join(' '))).toEqual([
      'Hello everyone.',
      'Welcome to Goa',
      'today',
    ]);
    // A caption stays up a little past its last word, but not into the next.
    expect(g[0]!.end).toBeLessThanOrEqual(g[1]!.start);
  });

  it('retimes corrected text and cuts words to a shot', () => {
    const w = retimeText('Happy birthday Riya', 2, 3.5);
    expect(w).toHaveLength(3);
    expect(w[0]!.start).toBe(2);
    const part = wordsBetween(w, 2.5, 5);
    expect(part[0]!.start).toBe(0);
    expect(part.map((x) => x.text)).toContain('Riya');
  });

  it('puts words on the shots that show the video', () => {
    const plan: StoryPlan = {
      duration: 6,
      mood: 'clean',
      shots: [
        {
          start: 0,
          end: 3,
          layout: 'single',
          items: [{ id: 'v', kind: 'video', srcIn: 1 }],
          motion: { from: { scale: 1, x: 0, y: 0 }, to: { scale: 1, x: 0, y: 0 } },
          transition: 'cut',
          accent: false,
        },
        {
          start: 3,
          end: 6,
          layout: 'single',
          items: [{ id: 'p', kind: 'image', srcIn: 0 }],
          motion: { from: { scale: 1, x: 0, y: 0 }, to: { scale: 1, x: 0, y: 0 } },
          transition: 'cut',
          accent: false,
        },
      ],
    };
    const words = { v: retimeText('one two three four', 0, 4) };
    const out = attachSpeech(plan, words, 'karaoke');
    expect(out.captionStyle).toBe('karaoke');
    expect(out.shots[0]!.speech!.length).toBeGreaterThan(1);
    expect(out.shots[0]!.speech![0]!.start).toBe(0);
    expect(out.shots[1]!.speech).toBeUndefined();
    expect(attachSpeech(plan, {})).toBe(plan);
  });
});
