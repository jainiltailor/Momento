import '@fontsource-variable/caveat';
import '@fontsource-variable/fraunces/wght-italic.css';
import type { FontId } from './recipe.ts';

export const FONT_FAMILY: Record<FontId, string> = {
  sans: '"Inter Variable", "Inter", system-ui, sans-serif',
  serif: '"Fraunces Variable", "Fraunces", Georgia, serif',
  script: '"Caveat Variable", "Caveat", "Segoe Script", cursive',
  bold: '"Inter Variable", "Inter", system-ui, sans-serif',
};

export const FONT_WEIGHT: Record<FontId, number> = {
  sans: 600,
  serif: 600,
  script: 600,
  bold: 800,
};

export const FONT_LABEL: Record<FontId, string> = {
  sans: 'Modern',
  serif: 'Classic serif',
  script: 'Handwritten',
  bold: 'Bold',
};

let ready: Promise<void> | null = null;

/** Make sure canvas text uses the bundled fonts, not a fallback. */
export function ensureFonts(): Promise<void> {
  ready ??= (async () => {
    if (typeof document === 'undefined' || !document.fonts) return;
    const ids = Object.keys(FONT_FAMILY) as FontId[];
    await Promise.all(
      ids.flatMap((id) => [
        document.fonts.load(`${FONT_WEIGHT[id]} 48px ${FONT_FAMILY[id]}`),
        document.fonts.load(`italic 400 48px ${FONT_FAMILY.serif}`),
      ]),
    ).catch(() => undefined);
  })();
  return ready;
}

export function fontCss(font: FontId, px: number, italic = false): string {
  return `${italic ? 'italic ' : ''}${FONT_WEIGHT[font]} ${Math.round(px)}px ${FONT_FAMILY[font]}`;
}
