import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { policy, siteHeaders } from './siteHeaders.ts';

const headers = siteHeaders(readFileSync('public/_headers', 'utf8'));
const csp = policy(headers['Content-Security-Policy'] ?? '');

describe('the live site’s security headers', () => {
  it('runs only Momento’s own code, with no eval and no inline scripts', () => {
    expect(csp['script-src']).toEqual(["'self'", "'wasm-unsafe-eval'"]);
    expect(csp['default-src']).toEqual(["'self'"]);
    expect(csp['object-src']).toEqual(["'none'"]);
  });

  it('lets the page contact only this site and Wikipedia', () => {
    const outside = Object.values(csp)
      .flat()
      .filter((s) => /[.*]/.test(s) || s.startsWith('http'));
    expect(outside).toEqual(['https://en.wikipedia.org']);
    expect(csp['connect-src']).toContain('https://en.wikipedia.org');
  });

  it('can’t be shown inside another site', () => {
    expect(csp['frame-ancestors']).toEqual(["'none'"]);
    expect(headers['X-Frame-Options']).toBe('DENY');
  });

  it('keeps file types fixed and device access off', () => {
    expect(headers['X-Content-Type-Options']).toBe('nosniff');
    expect(headers['Referrer-Policy']).toBe('strict-origin-when-cross-origin');
    for (const f of ['camera', 'microphone', 'geolocation', 'payment'])
      expect(headers['Permissions-Policy']).toContain(`${f}=()`);
    // Making a video keeps the screen awake, so that must stay allowed.
    expect(headers['Permissions-Policy']).not.toContain('screen-wake-lock');
  });

  it('isolates the page, for the backup video maker', () => {
    expect(headers['Cross-Origin-Opener-Policy']).toBe('same-origin');
    expect(headers['Cross-Origin-Embedder-Policy']).toBe('require-corp');
  });

  it('has no inline script or style in the page itself', () => {
    const html = readFileSync('index.html', 'utf8');
    expect(html).not.toMatch(/<style|\sstyle=|\son\w+=|<script(?![^>]*\ssrc=)/i);
  });
});

describe('reading a _headers file', () => {
  it('takes only the rules for every page', () => {
    expect(siteHeaders('# note\n/a\n  X: 1\n/*\n  Y: a: b\n\n  Z: 2\r\n')).toEqual({
      Y: 'a: b',
      Z: '2',
    });
  });
});
