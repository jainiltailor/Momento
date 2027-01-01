/**
 * What the offline helper (public/sw.js) keeps as soon as Momento is opened:
 * the code of every screen, about 1.7 MB to download. Used by the build.
 */

/** Large or rare: kept once used instead (HEIC photos, faces, speech, cut-outs, other alphabets). */
const ON_USE =
  /heic-to|face-api|aac-encoder|vision_bundle|(speech|cutout)\.worker|\.woff$|cyrillic|greek|vietnamese/;

/** The files to keep at once, from the names of all files in the build. */
export function offlineFiles(files: readonly string[]): string[] {
  return files.filter((f) => f.startsWith('/assets/') && !ON_USE.test(f)).sort();
}

export interface Build {
  /** Changes with every release. */
  release: string;
  /** Changes when the WebAssembly engines or the site's headers do. */
  engines: string;
  files: string[];
}

const LINE = /^const BUILD = \{.*\};$/m;

/** Write this build's details into the offline helper. */
export function fillOfflineHelper(sw: string, build: Build): string {
  if (!LINE.test(sw)) throw new Error('public/sw.js has no "const BUILD = {…};" line to fill in');
  return sw.replace(LINE, () => `const BUILD = ${JSON.stringify(build)};`);
}
