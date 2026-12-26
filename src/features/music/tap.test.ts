import { describe, expect, it } from 'vitest';
import { bpmFromTaps, foldBpm, parseTime, tappedAnalysis } from './tap';

describe('tap the beat', () => {
  it('reads BPM from steady taps, ignoring one late tap', () => {
    const taps = [0, 500, 1000, 1500, 2100, 2500, 3000, 3500];
    expect(bpmFromTaps(taps)).toBe(120);
  });

  it('needs 4 taps and starts again after a pause', () => {
    expect(bpmFromTaps([0, 500, 1000])).toBeNull();
    expect(bpmFromTaps([0, 400, 5000, 5600, 6200, 6800])).toBe(100);
  });

  it('folds half and double time', () => {
    expect(foldBpm(60)).toBe(120);
    expect(foldBpm(240)).toBe(120);
  });

  it('parses 0:42, 1:05 and plain seconds', () => {
    expect(parseTime('0:42')).toBe(42);
    expect(parseTime('1:05')).toBe(65);
    expect(parseTime('12')).toBe(12);
    expect(parseTime('abc')).toBeNull();
  });

  it('builds a beat grid with a drop', () => {
    const a = tappedAnalysis({ bpm: 120, drop: 8, song: 'x', igStart: 42 }, 30);
    expect(a.beats.slice(0, 3)).toEqual([0, 0.5, 1]);
    expect(a.downbeats[1]).toBe(2);
    expect(a.hits).toEqual([8]);
    expect(a.sections.map((s) => s.kind)).toEqual(['build', 'drop']);
    expect(a.clips[30]!.bestStart).toBe(0);
    expect(a.pace).toBe('fast');
    expect(a.duration).toBeGreaterThanOrEqual(90);
  });
});
