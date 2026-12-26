/**
 * Words and their times from speech recognition, and how they're grouped
 * into short captions. Pure, so it can be tested.
 */

export interface Word {
  text: string;
  /** Seconds in the video. */
  start: number;
  end: number;
}

/** A recognised stretch of speech, as Whisper returns it. */
export interface SpeechChunk {
  text: string;
  timestamp: [number, number | null];
}

const round = (v: number) => Math.round(v * 1000) / 1000;

/** Whisper's hallucinations on silence and music, which shouldn't become captions. */
const NOISE =
  /^\s*[[(（].*[\])）]\s*$|^\s*(♪+|music|applause|laughter|thank you\.?|thanks for watching!?|you)\s*$/i;

/**
 * Spread each chunk's words over its time, longer words taking longer, so
 * captions can light up word by word.
 */
export function chunksToWords(chunks: readonly SpeechChunk[], duration?: number): Word[] {
  const out: Word[] = [];
  for (const [i, c] of chunks.entries()) {
    if (NOISE.test(c.text)) continue;
    const words = c.text.trim().split(/\s+/).filter(Boolean);
    if (!words.length) continue;
    const start = c.timestamp[0];
    const next = chunks[i + 1]?.timestamp[0];
    let end = c.timestamp[1] ?? next ?? duration ?? start + words.length * 0.35;
    if (end <= start) end = start + words.length * 0.3;
    const weights = words.map((w) => Math.max(2, w.replace(/[^\p{L}\p{N}]/gu, '').length) + 1);
    const total = weights.reduce((a, b) => a + b, 0);
    let t = start;
    words.forEach((w, k) => {
      const d = ((end - start) * weights[k]!) / total;
      out.push({ text: w, start: round(t), end: round(t + d) });
      t += d;
    });
  }
  return out;
}

/** Re-time edited text over the time of the words it replaces. */
export function retimeText(text: string, start: number, end: number): Word[] {
  return chunksToWords([{ text, timestamp: [start, end] }]);
}

export interface CaptionGroup {
  words: Word[];
  start: number;
  end: number;
}

/**
 * Group words into short captions: up to `max` words, breaking after
 * punctuation and at pauses, so each caption reads in one glance.
 */
export function groupWords(words: readonly Word[], max = 3, pause = 0.6): CaptionGroup[] {
  const groups: CaptionGroup[] = [];
  let cur: Word[] = [];
  const flush = () => {
    if (cur.length) groups.push({ words: cur, start: cur[0]!.start, end: cur.at(-1)!.end });
    cur = [];
  };
  for (const w of words) {
    const prev = cur.at(-1);
    if (prev && (w.start - prev.end > pause || cur.length >= max || /[.,!?;:]$/.test(prev.text)))
      flush();
    cur.push(w);
  }
  flush();
  // Hold each caption until the next one starts (or briefly after), so it doesn't flicker.
  for (const [i, g] of groups.entries()) {
    const next = groups[i + 1];
    g.end = round(next ? Math.min(next.start, g.end + 0.5) : g.end + 0.4);
  }
  return groups;
}

/** Words heard between `from` and `to` seconds of the video, with times from `from`. */
export function wordsBetween(words: readonly Word[], from: number, to: number): Word[] {
  return words
    .filter((w) => w.end > from + 0.05 && w.start < to - 0.05)
    .map((w) => ({
      text: w.text,
      start: round(Math.max(0, w.start - from)),
      end: round(Math.min(to, w.end) - from),
    }));
}

/** Plain text of the words, for editing. */
export const wordsText = (words: readonly Word[]) => words.map((w) => w.text).join(' ');
