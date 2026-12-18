import { afterEach, describe, expect, it, vi } from 'vitest';
import { pickFromGooglePhotos, type FlowStep } from './flow.ts';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function server(opts: { signedInAfter?: number; items?: unknown[] } = {}) {
  let statusCalls = 0;
  let polls = 0;
  const calls: string[] = [];
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    calls.push(`${init?.method ?? 'GET'} ${url}`);
    if (url === '/api/google/status') {
      statusCalls += 1;
      return json({ configured: true, signedIn: statusCalls > (opts.signedInAfter ?? 0) });
    }
    if (url === '/api/google/sessions' && init?.method === 'POST') {
      return json({
        id: 's1',
        pickerUri: 'https://photos.google.com/picker/s1',
        pollIntervalMs: 1,
        timeoutMs: 5000,
      });
    }
    if (url === '/api/google/sessions/s1' && init?.method === 'DELETE')
      return new Response(null, { status: 204 });
    if (url === '/api/google/sessions/s1') return json({ mediaItemsSet: (polls += 1) > 1 });
    if (url === '/api/google/sessions/s1/items') return json(opts.items ?? []);
    if (url.startsWith('/api/google/media/s1/'))
      return new Response('x'.repeat(10), { status: 200 });
    return json({ error: 'not found' }, 404);
  });
  vi.stubGlobal('fetch', fetchMock);
  return { calls };
}

const item = (id: string, extra: object = {}) => ({
  id,
  type: 'image',
  filename: `${id}.jpg`,
  mimeType: 'image/jpeg',
  createTime: '2024-07-01T10:00:00Z',
  width: 10,
  height: 10,
  ready: true,
  ...extra,
});

afterEach(() => vi.unstubAllGlobals());

describe('pickFromGooglePhotos', () => {
  it('signs in through a popup, waits for the pick, downloads and cleans up the session', async () => {
    const popup = { location: { href: '' }, close: vi.fn() };
    const open = vi.fn(() => popup);
    vi.stubGlobal('open', open);
    window.open = open as unknown as typeof window.open;
    const { calls } = server({
      signedInAfter: 1,
      items: [item('a'), item('b'), item('v', { type: 'video', ready: false })],
    });
    const steps: FlowStep['step'][] = [];
    const files = await pickFromGooglePhotos({
      room: { items: 100, bytes: 1e9 },
      onStep: (s) => steps.push(s.step),
      signal: new AbortController().signal,
    });
    expect(popup.location.href).toBe('/api/google/start');
    expect(open).toHaveBeenLastCalledWith(
      'https://photos.google.com/picker/s1/autoclose',
      'momento-google',
      expect.any(String),
    );
    expect(files.map((f) => f.name)).toEqual(['a.jpg', 'b.jpg']);
    expect(files[0]!.lastModified).toBe(Date.parse('2024-07-01T10:00:00Z'));
    expect(steps).toContain('signing-in');
    expect(steps.at(-1)).toBe('done');
    expect(calls).toContain('DELETE /api/google/sessions/s1');
  });

  it('respects the room left in the library', async () => {
    window.open = vi.fn(() => ({
      location: { href: '' },
      close: vi.fn(),
    })) as unknown as typeof window.open;
    server({ items: [item('a'), item('b'), item('c')] });
    let last: FlowStep | null = null;
    const files = await pickFromGooglePhotos({
      room: { items: 2, bytes: 15 },
      onStep: (s) => (last = s),
      signal: new AbortController().signal,
    });
    expect(files).toHaveLength(1);
    expect(last).toEqual({ step: 'done', added: 1, skipped: 2 });
  });

  it('explains a blocked popup', async () => {
    window.open = vi.fn(() => null) as unknown as typeof window.open;
    server();
    await expect(
      pickFromGooglePhotos({
        room: { items: 100, bytes: 1e9 },
        onStep: () => {},
        signal: new AbortController().signal,
      }),
    ).rejects.toThrow(/blocked/);
  });
});
