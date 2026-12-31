/**
 * Read the headers for every page (the `/*` block) from a Netlify `_headers`
 * file, so the local preview runs under the same rules as the live site.
 */
export function siteHeaders(file: string): Record<string, string> {
  const headers: Record<string, string> = {};
  let path = '';
  for (const line of file.split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    if (/^\S/.test(line)) {
      path = line.trim();
      continue;
    }
    const colon = line.indexOf(':');
    if (path === '/*' && colon > 0)
      headers[line.slice(0, colon).trim()] = line.slice(colon + 1).trim();
  }
  return headers;
}

/** One Content-Security-Policy as a map: directive to its allowed sources. */
export function policy(csp: string): Record<string, string[]> {
  return Object.fromEntries(
    csp
      .split(';')
      .map((d) => d.trim().split(/\s+/))
      .filter((d) => d[0])
      .map(([name, ...sources]) => [name!, sources]),
  );
}
