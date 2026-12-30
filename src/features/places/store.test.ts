import { afterEach, describe, expect, it, vi } from 'vitest';
import type { MediaItem } from '../media/types.ts';
import { locateExact, usePlaces } from './store.ts';

const item = (id: string, lat = 51.5033) =>
  ({ id, kind: 'image', status: 'ready', gps: { lat, lon: -0.1194 } }) as MediaItem;
const answer = {
  query: {
    pages: [
      {
        title: 'London Eye',
        description: 'Observation wheel in London, England',
        length: 41442,
        coordinates: [{ lat: 51.5033, lon: -0.1194, type: 'landmark' }],
      },
    ],
  },
};
const net = (wiki: () => Promise<Response>) =>
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) =>
      String(url).includes('wikipedia') ? wiki() : Promise.reject(new Error('no city list')),
    ),
  );
const asked = () =>
  vi.mocked(fetch).mock.calls.filter(([u]) => String(u).includes('wikipedia')).length;

afterEach(() => {
  usePlaces.getState().reset();
  usePlaces.setState({ precise: true });
  vi.unstubAllGlobals();
});

describe('exact places by themselves', () => {
  it('names the landmark, asking once for photos of one spot', async () => {
    net(() => Promise.resolve(new Response(JSON.stringify(answer))));
    await locateExact([item('a'), item('b'), { id: 'c' } as MediaItem]);
    const { exact, looking } = usePlaces.getState();
    expect([exact.a?.name, exact.b?.name, 'c' in exact]).toEqual([
      'London Eye',
      'London Eye',
      false,
    ]);
    expect(looking).toBe(false);
    expect(asked()).toBe(1);
    await locateExact([item('a')]);
    expect(asked()).toBe(1);
  });
  it('sends nothing when the user wants city names only', async () => {
    net(() => Promise.resolve(new Response(JSON.stringify(answer))));
    usePlaces.setState({ precise: false });
    await locateExact([item('a')]);
    expect(asked()).toBe(0);
  });
  it('gives up quickly without a connection', async () => {
    net(() => Promise.reject(new TypeError('offline')));
    await locateExact(Array.from({ length: 9 }, (_, i) => item(`p${i}`, 51 + i / 100)));
    expect(asked()).toBe(2);
    expect(usePlaces.getState()).toMatchObject({ offline: true, looking: false, exact: {} });
  });
});
