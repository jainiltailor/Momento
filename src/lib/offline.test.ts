import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { fillOfflineHelper, offlineFiles } from './offline.ts';

describe('files kept for offline use', () => {
  it('keeps every screen and leaves large, rare files until they are used', () => {
    expect(
      offlineFiles([
        '/models/modnet/config.json',
        '/assets/StampsScreen-a.js',
        '/assets/heic-to-a.js',
        '/assets/face-api.esm-a.js',
        '/assets/workers/analysis.worker-a.js',
        '/assets/workers/speech.worker-a.js',
        '/assets/inter-latin-a.woff2',
        '/assets/inter-greek-a.woff2',
        '/assets/bebas-a.woff',
        '/index.html',
      ]),
    ).toEqual([
      '/assets/StampsScreen-a.js',
      '/assets/inter-latin-a.woff2',
      '/assets/workers/analysis.worker-a.js',
    ]);
  });

  it('fills in the real offline helper', () => {
    const sw = readFileSync('public/sw.js', 'utf8');
    const out = fillOfflineHelper(sw, { release: 'r1', engines: 'e1', files: ['/assets/$&.js'] });
    expect(out).toContain(
      'const BUILD = {"release":"r1","engines":"e1","files":["/assets/$&.js"]};',
    );
    expect(() => fillOfflineHelper('nothing', { release: '', engines: '', files: [] })).toThrow();
  });
});
