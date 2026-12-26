/**
 * Draws a shot's design layers (text, shapes, extra photos) at time t, with
 * their keyframes. Shared by the preview and the final render.
 */
import type { AnyContext2D } from '../../../lib/canvas.ts';
import { fontCss } from '../../../lib/render/fonts.ts';
import type { Shot } from '../plan.ts';
import type { SourceAt } from '../frame.ts';
import type { LayerEase, LayerKey, ShotLayer, TextAnim } from './types.ts';

export interface LayerState {
  x: number;
  y: number;
  scale: number;
  rot: number;
  opacity: number;
  blur: number;
}

const BASE: LayerState = { x: 0, y: 0, scale: 1, rot: 0, opacity: 1, blur: 0 };
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export function easeBy(e: LayerEase | undefined, p: number): number {
  const q = clamp01(p);
  switch (e) {
    case 'linear':
      return q;
    case 'inOut':
      return q < 0.5 ? 2 * q * q : 1 - (-2 * q + 2) ** 2 / 2;
    case 'back': {
      const c = 1.7;
      return 1 + (c + 1) * (q - 1) ** 3 + c * (q - 1) ** 2;
    }
    case 'snap':
      return 1 - (1 - q) ** 6;
    case 'out':
    default:
      return 1 - (1 - q) ** 3;
  }
}

/** The layer's offsets at `p` (0..1 through the shot). Each key carries the earlier values forward. */
export function sampleKeys(keys: readonly LayerKey[] | undefined, p: number): LayerState {
  if (!keys?.length) return BASE;
  const filled: Array<{ at: number; s: LayerState; ease?: LayerEase }> = [];
  let cur = { ...BASE };
  for (const k of [...keys].sort((a, b) => a.at - b.at)) {
    cur = {
      x: k.x ?? cur.x,
      y: k.y ?? cur.y,
      scale: k.scale ?? cur.scale,
      rot: k.rot ?? cur.rot,
      opacity: k.opacity ?? cur.opacity,
      blur: k.blur ?? cur.blur,
    };
    filled.push({ at: k.at, s: cur, ease: k.ease });
  }
  if (p <= filled[0]!.at) return filled[0]!.s;
  for (let i = 1; i < filled.length; i += 1) {
    const b = filled[i]!;
    if (p <= b.at) {
      const a = filled[i - 1]!;
      const q = easeBy(b.ease, (p - a.at) / Math.max(1e-6, b.at - a.at));
      const mix = (k: keyof LayerState) => a.s[k] + (b.s[k] - a.s[k]) * q;
      return {
        x: mix('x'),
        y: mix('y'),
        scale: mix('scale'),
        rot: mix('rot'),
        opacity: mix('opacity'),
        blur: mix('blur'),
      };
    }
  }
  return filled.at(-1)!.s;
}

function hash(n: number): number {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
}

function setBlur(ctx: AnyContext2D, px: number) {
  if ('filter' in ctx) ctx.filter = px > 0.3 ? `blur(${px.toFixed(1)}px)` : 'none';
}

export function drawLayers(
  ctx: AnyContext2D,
  shot: Shot,
  t: number,
  W: number,
  H: number,
  sourceAt: SourceAt,
  which?: 'behind' | 'front',
) {
  if (!shot.layers?.length) return;
  const local = t - shot.start;
  const p = clamp01(local / Math.max(0.001, shot.end - shot.start));
  for (const layer of shot.layers) {
    const behind = layer.kind === 'text' && !!layer.behind;
    if (which === 'behind' && !behind) continue;
    if (which === 'front' && behind) continue;
    const s = sampleKeys(layer.keys, p);
    if (s.opacity <= 0.003) continue;
    ctx.save();
    ctx.globalAlpha *= clamp01(s.opacity);
    setBlur(ctx, s.blur * W);
    if (layer.kind === 'text') drawText(ctx, layer, s, W, H, local);
    else if (layer.kind === 'shape') drawShape(ctx, layer, s, W, H, local);
    else drawPhoto(ctx, layer, s, W, H, shot, local, sourceAt);
    ctx.restore();
  }
}

interface Run {
  text: string;
  accent: boolean;
}

/** "The kingdom *of Krishna*" → plain and accent runs. */
export function textRuns(text: string): Run[] {
  const out: Run[] = [];
  text.split(/(\*[^*]+\*)/).forEach((part) => {
    if (!part) return;
    const accent = part.startsWith('*') && part.endsWith('*') && part.length > 2;
    out.push({ text: accent ? part.slice(1, -1) : part, accent });
  });
  return out;
}

/** How one letter or word moves as it lands, `q` 0..1 through its 0.3 s entrance. */
function unitState(style: TextAnim, q: number, i: number, sinceLand: number) {
  const e = easeBy('out', q);
  switch (style) {
    case 'blur':
      return { o: e, blur: (1 - e) * 0.02, s: 1 + 0.3 * (1 - e), dx: 0, dy: 0, rot: 0 };
    case 'drop':
      return {
        o: Math.min(1, q * 3),
        blur: 0,
        s: 1,
        dx: 0,
        dy: -0.06 * (1 - easeBy('back', q)),
        rot: 0,
      };
    case 'pop':
      return {
        o: Math.min(1, q * 4),
        blur: 0,
        s: 0.3 + 0.7 * easeBy('back', q),
        dx: 0,
        dy: 0,
        rot: 0,
      };
    case 'type':
      return { o: q > 0 ? 1 : 0, blur: 0, s: 1, dx: 0, dy: 0, rot: 0 };
    case 'slide':
      return { o: e, blur: 0, s: 1, dx: 0.05 * (1 - e), dy: 0, rot: 0 };
    case 'rise':
      return { o: e, blur: 0, s: 1, dx: 0, dy: 0.03 * (1 - e), rot: 0 };
    case 'flip':
      return { o: e, blur: 0, s: 1, dx: 0, dy: 0, rot: (1 - easeBy('back', q)) * 80 };
    case 'wave':
    default:
      return {
        o: e,
        blur: 0,
        s: 1,
        dx: 0,
        dy: 0.03 * (1 - e) + Math.sin(sinceLand * 5 + i * 0.7) * 0.006,
        rot: 0,
      };
  }
}

function drawText(
  ctx: AnyContext2D,
  l: Extract<ShotLayer, { kind: 'text' }>,
  s: LayerState,
  W: number,
  H: number,
  local = 0,
) {
  const raw = l.upper ? l.text.toUpperCase() : l.text;
  const runs = textRuns(raw);
  const font = l.font === 'auto' ? 'bold' : l.font;
  const accentFont = l.accentFont ?? font;
  let px = l.size * W;
  const setSpacing = (v: number) => {
    if ('letterSpacing' in ctx) (ctx as { letterSpacing: string }).letterSpacing = `${v}px`;
  };
  const fontFor = (accent: boolean, size: number) =>
    fontCss(accent ? accentFont : font, size, !!l.italic);
  const measure = (size: number) => {
    let w = 0;
    setSpacing((l.spacing ?? 0) * size);
    for (const r of runs) {
      ctx.font = fontFor(r.accent, size);
      w += ctx.measureText(r.text).width;
    }
    return w;
  };
  // Long titles shrink to fit 88% of the width.
  let width = measure(px);
  if (width > W * 0.88) {
    px *= (W * 0.88) / width;
    width = measure(px);
  }
  const x = (l.x + s.x) * W;
  const y = (l.y + s.y) * H;
  ctx.translate(x, y);
  ctx.rotate((s.rot * Math.PI) / 180);
  ctx.scale(s.scale, s.scale);
  const align = l.align ?? 'center';
  const left = align === 'center' ? -width / 2 : align === 'right' ? -width : 0;
  if (l.box) {
    const padX = px * 0.35;
    const padY = px * 0.22;
    ctx.fillStyle = l.box;
    ctx.fillRect(left - padX, -px * 0.62 - padY, width + padX * 2, px * 1.24 + padY * 2);
  }
  if (l.highlight) {
    // A marker stroke that grows behind the words as they land.
    const first = l.times?.[0] ?? 0;
    const last = l.times?.at(-1) ?? 0;
    const grow = easeBy('inOut', (local - first) / Math.max(0.25, last - first + 0.3));
    ctx.fillStyle = l.highlight;
    ctx.fillRect(left - px * 0.15, -px * 0.36, (width + px * 0.3) * grow, px * 0.78);
  }
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  if (l.shadow) {
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = px * 0.25;
    ctx.shadowOffsetY = px * 0.04;
  }
  setSpacing((l.spacing ?? 0) * px);
  if (!l.anim || !l.times?.length) {
    let cx = left;
    for (const r of runs) {
      ctx.font = fontFor(r.accent, px);
      ctx.fillStyle = r.accent && l.accent ? l.accent : l.color;
      ctx.fillText(r.text, cx, 0);
      cx += ctx.measureText(r.text).width;
    }
    setSpacing(0);
    return;
  }
  // Kinetic: lay out every letter or word, then draw each with its own entrance.
  const units: Array<{ text: string; accent: boolean; x: number; w: number }> = [];
  let cx = left;
  for (const r of runs) {
    ctx.font = fontFor(r.accent, px);
    const parts = l.anim.by === 'word' ? r.text.split(/(\s+)/) : [...r.text];
    for (const part of parts) {
      const w = ctx.measureText(part).width;
      if (part.trim()) units.push({ text: part, accent: r.accent, x: cx, w });
      cx += w;
    }
  }
  const baseAlpha = ctx.globalAlpha;
  units.forEach((u, i) => {
    const at = l.times![i] ?? l.times!.at(-1)!;
    if (local < at) return;
    const q = Math.min(1, (local - at) / 0.3);
    const st = unitState(l.anim!.style, q, i, local - at);
    if (st.o <= 0.003) return;
    ctx.save();
    ctx.globalAlpha = baseAlpha * st.o;
    if (st.blur > 0.0005 && 'filter' in ctx) ctx.filter = `blur(${(st.blur * W).toFixed(1)}px)`;
    ctx.translate(u.x + u.w / 2 + st.dx * W, st.dy * H);
    if (st.rot) ctx.rotate((st.rot * Math.PI) / 180);
    ctx.scale(st.s, st.s);
    ctx.font = fontFor(u.accent, px);
    ctx.fillStyle = u.accent && l.accent ? l.accent : l.color;
    ctx.fillText(u.text, -u.w / 2, 0);
    ctx.restore();
  });
  setSpacing(0);
}

function drawShape(
  ctx: AnyContext2D,
  l: Extract<ShotLayer, { kind: 'shape' }>,
  s: LayerState,
  W: number,
  H: number,
  local: number,
) {
  ctx.fillStyle = l.color;
  switch (l.shape) {
    case 'tint':
      ctx.fillRect(0, 0, W, H);
      return;
    case 'vignette': {
      const g = ctx.createRadialGradient(
        W / 2,
        H / 2,
        Math.min(W, H) * 0.35,
        W / 2,
        H / 2,
        Math.hypot(W, H) / 2,
      );
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(1, l.color);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      return;
    }
    case 'gradient': {
      const g = ctx.createLinearGradient(0, H * 0.55, 0, H);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(1, l.color);
      ctx.fillStyle = g;
      ctx.fillRect(0, H * 0.55, W, H * 0.45);
      return;
    }
    case 'letterbox': {
      const h = (l.w ?? 0.1) * H * s.scale;
      ctx.fillRect(0, 0, W, h);
      ctx.fillRect(0, H - h, W, h);
      return;
    }
    case 'frame': {
      const k = (l.w ?? 0.03) * W * s.scale;
      ctx.fillRect(0, 0, W, k);
      ctx.fillRect(0, H - k, W, k);
      ctx.fillRect(0, 0, k, H);
      ctx.fillRect(W - k, 0, k, H);
      return;
    }
    case 'bar':
    case 'line': {
      const x = ((l.x ?? 0) + s.x) * W;
      const y = ((l.y ?? 0) + s.y) * H;
      ctx.fillRect(x, y, (l.w ?? 0.2) * W * s.scale, Math.max(1, (l.h ?? 0.004) * H));
      return;
    }
    case 'circle': {
      ctx.beginPath();
      ctx.arc(
        ((l.x ?? 0.5) + s.x) * W,
        ((l.y ?? 0.5) + s.y) * H,
        (l.w ?? 0.2) * W * s.scale,
        0,
        Math.PI * 2,
      );
      ctx.fill();
      return;
    }
    case 'leak': {
      // Drifts slowly from left to right through the shot.
      const x = W * (-0.2 + 1.4 * ((local * 0.18) % 1));
      const g = ctx.createRadialGradient(x, H * 0.3, 0, x, H * 0.3, Math.max(W, H) * 0.55);
      g.addColorStop(0, 'rgba(255,190,110,0.55)');
      g.addColorStop(0.4, 'rgba(255,90,60,0.25)');
      g.addColorStop(1, 'rgba(255,60,40,0)');
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      return;
    }
    case 'vhs': {
      ctx.fillStyle = 'rgba(0,0,0,0.16)';
      const gap = Math.max(2, Math.round(H / 320));
      for (let y = 0; y < H; y += gap * 2) ctx.fillRect(0, y, W, gap);
      const band = ((local * 0.35) % 1.3) * H - H * 0.15;
      const g = ctx.createLinearGradient(0, band, 0, band + H * 0.06);
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(0.5, 'rgba(255,255,255,0.18)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, band, W, H * 0.06);
      return;
    }
    case 'dust': {
      const frame = Math.floor(local * 10);
      ctx.fillStyle = l.color;
      ctx.strokeStyle = l.color;
      for (let i = 0; i < 14; i += 1) {
        if (hash(frame * 13 + i) > 0.55) continue;
        const x = hash(frame * 7.1 + i * 2.3) * W;
        const y = hash(frame * 3.7 + i * 5.9) * H;
        const r = (0.6 + hash(i + frame * 1.3) * 2.2) * (W / 720);
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      if (hash(frame) > 0.6) {
        ctx.lineWidth = Math.max(1, W / 900);
        const x = hash(frame * 1.9) * W;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + W * 0.01, H);
        ctx.stroke();
      }
      return;
    }
    case 'bokeh': {
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 12; i += 1) {
        const r = W * (0.03 + 0.06 * hash(i * 3.3));
        const x = hash(i * 9.1) * W;
        const y = H - ((local * H * (0.03 + 0.05 * hash(i)) + hash(i * 5.7) * H) % (H + r * 2)) + r;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, l.color);
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }
    case 'lightbar': {
      // Sweeps across the frame through the shot (keys move it with x).
      const p = ((l.x ?? 0) + s.x) * W;
      const w = (l.w ?? 0.18) * W;
      const g = ctx.createLinearGradient(p - w, 0, p + w, 0);
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(0.42, 'rgba(255,255,255,0.65)');
      g.addColorStop(0.5, 'rgba(255,255,255,1)');
      g.addColorStop(0.58, 'rgba(255,255,255,0.65)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = g;
      ctx.fillRect(p - w, 0, w * 2, H);
      return;
    }
    case 'grain': {
      // Film grain that changes 12 times a second, the same in preview and render.
      const frame = Math.floor(local * 12);
      const n = Math.min(1400, Math.round((W * H) / 1600));
      const dot = Math.max(1, W / 540);
      for (let i = 0; i < n; i += 1) {
        const x = hash(frame * 977 + i * 1.7) * W;
        const y = hash(frame * 311 + i * 3.1) * H;
        ctx.fillStyle = hash(i + frame) > 0.5 ? l.color : 'rgba(0,0,0,0.09)';
        ctx.fillRect(x, y, dot, dot);
      }
      return;
    }
  }
}

function drawPhoto(
  ctx: AnyContext2D,
  l: Extract<ShotLayer, { kind: 'photo' }>,
  s: LayerState,
  W: number,
  H: number,
  shot: Shot,
  local: number,
  sourceAt: SourceAt,
) {
  const src = sourceAt(l.item, shot, local);
  if (!src) return;
  const w = l.w * W * s.scale;
  const h = l.h * H * s.scale;
  ctx.translate((l.x + s.x) * W, (l.y + s.y) * H);
  ctx.rotate((((l.rot ?? 0) + s.rot) * Math.PI) / 180);
  const border = l.frame === 'plain' ? w * 0.02 : l.frame === 'round' ? 0 : w * 0.05;
  const bottom = l.frame === 'polaroid' ? w * 0.18 : border;
  ctx.shadowColor = 'rgba(0,0,0,0.35)';
  ctx.shadowBlur = W * 0.025;
  ctx.shadowOffsetY = W * 0.008;
  if (l.frame !== 'round') {
    ctx.fillStyle = l.frame === 'film' ? '#111' : '#fbfaf7';
    ctx.fillRect(-w / 2 - border, -h / 2 - border, w + border * 2, h + border + bottom);
  }
  ctx.shadowColor = 'transparent';
  ctx.save();
  ctx.beginPath();
  if (l.frame === 'round') {
    const r = Math.min(w, h) * 0.12;
    ctx.roundRect(-w / 2, -h / 2, w, h, r);
  } else ctx.rect(-w / 2, -h / 2, w, h);
  ctx.clip();
  // Cover-crop to the frame.
  const k = Math.max(w / src.width, h / src.height);
  const dw = src.width * k;
  const dh = src.height * k;
  ctx.drawImage(src.image, -dw / 2, -dh / 2, dw, dh);
  ctx.restore();
  if (l.frame === 'film') {
    ctx.fillStyle = '#e8e3d8';
    const hole = border * 0.45;
    for (let x = -w / 2; x < w / 2; x += hole * 2.4) {
      ctx.fillRect(x, -h / 2 - border * 0.72, hole, hole * 0.8);
      ctx.fillRect(x, h / 2 + border * 0.28, hole, hole * 0.8);
    }
  }
}
