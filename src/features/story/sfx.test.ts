import { describe, expect, it } from 'vitest';
import { designFor } from '../album/designs.ts';
import type { Shot, StoryPlan } from './plan.ts';
import { sfxCues } from './sfx.ts';

const shot = (start: number, end: number, extra: Partial<Shot> = {}): Shot => ({
  start,
  end,
  layout: 'single',
  items: [{ id: 'a', kind: 'image', srcIn: 0 }],
  motion: { from: { scale: 1, x: 0, y: 0 }, to: { scale: 1, x: 0, y: 0 } },
  transition: 'cut',
  accent: false,
  ...extra,
});

describe('sound effects', () => {
  it('puts whooshes, clicks, booms, pops and risers in the right places', () => {
    const plan: StoryPlan = {
      duration: 10,
      mood: 'clean',
      shots: [
        shot(0, 1),
        shot(1, 2, { transition: 'whip' }),
        shot(2, 3, { transition: 'flash' }),
        shot(3, 3.2, { transition: 'glitch' }),
        shot(3.2, 5, { shake: true, transition: 'zoomblur' }),
        shot(5, 7, { layout: 'card', items: [] }),
        shot(7, 9.8, { transition: 'whip' }),
      ],
      music: {
        beats: [],
        downbeats: [],
        energy: [],
        energyStep: 1,
        sections: [{ start: 3.2, end: 10, kind: 'drop' }],
      },
    };
    const cues = sfxCues(plan);
    const at = (k: string) => cues.filter((c) => c.kind === k).map((c) => c.t);
    expect(at('whoosh')).toEqual([0.86, 6.86]);
    expect(at('click')).toEqual([2]);
    // The glitch 0.2 s before the drop's boom gives way to it.
    expect(at('boom')).toEqual([3.2]);
    expect(at('pop')).toEqual([5]);
    expect(at('riser')).toEqual([2]);
    expect(cues.every((c) => c.t <= plan.duration - 0.5)).toBe(true);
  });
});

describe('festival designs', () => {
  it('picks the winter design for Christmas and lights otherwise', () => {
    expect(designFor('festival', 'Christmas at home')).toBe('christmas');
    expect(designFor('festival', 'Diwali 2026')).toBe('diwali');
    expect(designFor('trip')).toBe('travel');
  });
});
