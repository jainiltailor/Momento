import type { AnyContext2D } from '../../lib/canvas.ts';

/** Letters as people see them, so accents and Indic scripts stay whole. */
export function graphemes(text: string): string[] {
  if (typeof Intl.Segmenter === 'undefined') return Array.from(text);
  return Array.from(new Intl.Segmenter().segment(text), (s) => s.segment);
}

/** Scripts whose letters join must not be pulled apart. */
export const canSpace = (text: string) =>
  /^[\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Greek}\p{Script=Han}\p{N}\p{P}\p{M}\s★]*$/u.test(
    text,
  );

export function spacedWidth(ctx: AnyContext2D, text: string, spacing: number): number {
  if (!spacing || !canSpace(text)) return ctx.measureText(text).width;
  const g = graphemes(text);
  return g.reduce((w, c) => w + ctx.measureText(c).width, 0) + spacing * (g.length - 1);
}

/** Text with letter spacing (not every browser's canvas has its own). */
export function drawSpaced(
  ctx: AnyContext2D,
  text: string,
  x: number,
  y: number,
  spacing: number,
  align: 'left' | 'center' | 'right' = 'center',
): void {
  const width = spacedWidth(ctx, text, spacing);
  let at = align === 'center' ? x - width / 2 : align === 'right' ? x - width : x;
  ctx.textAlign = 'left';
  if (!spacing || !canSpace(text)) {
    ctx.fillText(text, at, y);
    return;
  }
  for (const c of graphemes(text)) {
    ctx.fillText(c, at, y);
    at += ctx.measureText(c).width + spacing;
  }
}

/** Set the largest font up to `size` at which the text fits; returns the size used. */
export function fitFont(
  ctx: AnyContext2D,
  text: string,
  font: (px: number) => string,
  size: number,
  max: number,
  spacing = 0,
): number {
  let px = size;
  for (let i = 0; i < 60; i += 1) {
    ctx.font = font(px);
    if (spacedWidth(ctx, text, spacing) <= max) break;
    px *= 0.95;
  }
  return px;
}
