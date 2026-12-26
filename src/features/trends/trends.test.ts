import { describe, expect, it } from 'vitest';
import { DESIGNS } from '../story/design/library.ts';
import { TEMPLATES } from '../image/templates.ts';
import { pickTrends, TRENDS } from './pack.ts';
import { useKinds, visibleByKind } from '../kinds/kinds.ts';

describe('trend pack', () => {
  it('only points at designs and templates Momento has', () => {
    for (const t of TRENDS) {
      if (t.story)
        expect(
          DESIGNS.some((d) => d.id === t.story),
          t.id,
        ).toBe(true);
      if (t.image)
        expect(
          TEMPLATES.some((x) => x.id === t.image),
          t.id,
        ).toBe(true);
      expect(t.hashtags.length, t.id).toBeGreaterThan(0);
    }
  });

  it('follows the description first', () => {
    expect(pickTrends('our 2026 recap', 'general', 20, 'story')[0]!.trend.id).toBe('recap');
    expect(pickTrends('shot on a disposable camera', 'general', 8, 'image')[0]!.trend.id).toBe(
      'film',
    );
    expect(pickTrends('Goa trip', 'trip', 8, 'post')[0]!.trend.id).toBe('travel-diary');
  });

  it('gives at most three, fitting the tab and the photo count', () => {
    const picks = pickTrends('photo dump of the weekend trip', 'trip', 2, 'image');
    expect(picks.length).toBeLessThanOrEqual(3);
    expect(picks.some((p) => p.trend.id === 'photo-dump')).toBe(false);
    for (const p of pickTrends('anything', 'wedding', 10, 'album'))
      expect(p.trend.album).toBe(true);
  });

  it('names hashtags in each reason', () => {
    for (const p of pickTrends('Goa trip', 'trip', 8, 'story')) expect(p.why).toMatch(/#\w+/);
  });
});

describe('option kinds', () => {
  const list = [
    { id: 'a' },
    { id: 'b', kind: 'trending' as const },
    { id: 'c', kind: 'reference' as const },
  ];

  it('shows all, or any mix', () => {
    expect(visibleByKind(list, useKinds.getState().on)).toHaveLength(3);
    useKinds.getState().toggle('suggested');
    expect(visibleByKind(list, useKinds.getState().on).map((v) => v.id)).toEqual(['b', 'c']);
    useKinds.getState().toggle('reference');
    expect(visibleByKind(list, useKinds.getState().on).map((v) => v.id)).toEqual(['b']);
  });

  it('never ends with nothing shown', () => {
    useKinds.getState().toggle('trending');
    expect(visibleByKind(list, useKinds.getState().on)).toHaveLength(3);
    useKinds.getState().showAll();
  });
});
