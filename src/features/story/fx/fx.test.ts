import { describe, expect, it } from 'vitest';
import type { Shot } from '../plan.ts';
import { TRANSITION_TIME } from '../plan.ts';
import { TIMELINE_TRANSITIONS, TRANSITION_LABEL } from '../timeline.ts';
import { isNeutral } from './post.ts';
import { beatPulse, postFor } from './schedule.ts';

const shot = (o: Partial<Shot> = {}): Shot => ({
  start: 0,
  end: 2,
  layout: 'single',
  items: [{ id: 'a', kind: 'image', srcIn: 0 }],
  motion: { from: { scale: 1, x: 0, y: 0 }, to: { scale: 1, x: 0, y: 0 } },
  transition: 'cut',
  accent: false,
  ...o,
});

describe('picture effects', () => {
  it('turns black and white into colour', () => {
    const s = shot({ fx: [{ kind: 'bw', until: 0.5 }] });
    expect(postFor(s, 0, 1, false).sat).toBeCloseTo(0);
    expect(postFor(s, 0.5, 1, false).sat!).toBeGreaterThan(0.5);
    expect(postFor(s, 1.5, 1, false).sat).toBeCloseTo(1);
  });

  it('starts bright and settles', () => {
    const s = shot({ fx: [{ kind: 'settle', until: 0.25 }] });
    expect(postFor(s, 0, 1, false).exposure!).toBeGreaterThan(1.9);
    expect(postFor(s, 1, 1, false).exposure).toBeCloseTo(1);
  });

  it('ripples and flashes during the ripple transition', () => {
    const s = shot({ transition: 'ripple' });
    const mid = postFor(s, 0.2, 0.45, true);
    expect(mid.ripple!.amp).toBeGreaterThan(0.01);
    expect(mid.exposure!).toBeGreaterThan(1.5);
    expect(isNeutral(postFor(s, 1, 1, false))).toBe(true);
  });

  it('pulses on beats', () => {
    const s = shot({ pulses: [0.5, 1], fx: [{ kind: 'beatRgb' }] });
    expect(beatPulse(s, 0.5)).toBeCloseTo(1);
    expect(beatPulse(s, 0.9)).toBeLessThan(0.02);
    expect(postFor(s, 1.01, 1, false).rgb!).toBeGreaterThan(0.005);
  });

  it('every new transition has a time, a label and a place on the timeline', () => {
    for (const t of [
      'whipUp',
      'whipDown',
      'stretch',
      'ripple',
      'blink',
      'snap',
      'burn',
      'rgbsplit',
    ] as const) {
      expect(TRANSITION_TIME[t]).toBeGreaterThan(0);
      expect(TRANSITION_LABEL[t]).toBeTruthy();
      expect(TIMELINE_TRANSITIONS).toContain(t);
    }
  });
});
