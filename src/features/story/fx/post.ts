/**
 * Picture effects on a finished frame: ripple wobble, vertical stretch blur,
 * radial (zoom) blur, RGB split, saturation and exposure. Runs as one WebGL2
 * shader on the GPU when the browser has it (free, built in), and falls back
 * to plain canvas drawing otherwise, so preview and render always work.
 */
import { createCanvas, type AnyCanvas, type AnyContext2D } from '../../../lib/canvas.ts';

export interface PostParams {
  /** Wobble: amplitude (share of the frame), waves across the frame, phase. */
  ripple?: { amp: number; freq: number; phase: number };
  /** Vertical smear length, share of the frame height. */
  stretch?: number;
  /** Zoom blur strength, 0..0.3. */
  radial?: number;
  /** Red/blue offset, share of the frame width. */
  rgb?: number;
  /** 0 = black and white, 1 = normal. */
  sat?: number;
  /** 1 = normal, 2 = twice as bright. */
  exposure?: number;
}

export function isNeutral(p: PostParams): boolean {
  return (
    !(p.ripple && p.ripple.amp > 0.0005) &&
    !((p.stretch ?? 0) > 0.002) &&
    !((p.radial ?? 0) > 0.003) &&
    !((p.rgb ?? 0) > 0.0006) &&
    Math.abs((p.sat ?? 1) - 1) < 0.01 &&
    Math.abs((p.exposure ?? 1) - 1) < 0.01
  );
}

const VS = `#version 300 es
in vec2 p; out vec2 v;
void main(){ v = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }`;

const FS = `#version 300 es
precision highp float;
uniform sampler2D u;
uniform float rAmp, rFreq, rPhase, rgb, stretch, radial, sat, expo;
in vec2 v; out vec4 o;
vec3 samp(vec2 q) {
  q = clamp(q, 0.0, 1.0);
  if (rgb > 0.0) return vec3(texture(u, q + vec2(rgb, 0.0)).r, texture(u, q).g, texture(u, q - vec2(rgb, 0.0)).b);
  return texture(u, q).rgb;
}
void main() {
  vec2 uv = v;
  uv.x += rAmp * sin(uv.y * rFreq + rPhase);
  uv.y += rAmp * 0.5 * cos(uv.x * rFreq * 0.7 + rPhase * 1.3);
  vec3 c = vec3(0.0);
  float n = 0.0;
  bool blur = stretch > 0.0 || radial > 0.0;
  for (int i = 0; i < 16; i++) {
    float k = float(i) / 15.0 - 0.5;
    vec2 q = uv + vec2(0.0, stretch * k) + (uv - 0.5) * radial * (k + 0.5);
    c += samp(q);
    n += 1.0;
    if (!blur) break;
  }
  c /= n;
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(l), c, sat) * expo;
  o = vec4(c, 1.0);
}`;

interface Gl {
  canvas: AnyCanvas;
  gl: WebGL2RenderingContext;
  prog: WebGLProgram;
  tex: WebGLTexture;
  loc: Record<string, WebGLUniformLocation | null>;
}

let glState: Gl | null | undefined;

function setupGl(): Gl | null {
  try {
    const canvas = createCanvas(16, 16);
    const gl = canvas.getContext('webgl2', {
      premultipliedAlpha: false,
      preserveDrawingBuffer: true,
    }) as WebGL2RenderingContext | null;
    if (!gl) return null;
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS))
        throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
      return s;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const at = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    const loc: Gl['loc'] = {};
    for (const n of ['u', 'rAmp', 'rFreq', 'rPhase', 'rgb', 'stretch', 'radial', 'sat', 'expo'])
      loc[n] = gl.getUniformLocation(prog, n);
    return { canvas, gl, prog, tex, loc };
  } catch {
    return null;
  }
}

/** Whether effects run on the GPU in this browser. */
export function hasGpuFx(): boolean {
  if (glState === undefined) glState = setupGl();
  return !!glState;
}

let copy: { canvas: AnyCanvas; ctx: AnyContext2D } | null = null;
function scratch(W: number, H: number) {
  if (!copy || copy.canvas.width !== W || copy.canvas.height !== H) {
    const canvas = createCanvas(W, H);
    copy = { canvas, ctx: canvas.getContext('2d') as AnyContext2D };
  }
  return copy;
}

/** Applies the effects to what `ctx` holds now, in place. */
export function applyPost(ctx: AnyContext2D, W: number, H: number, p: PostParams) {
  if (isNeutral(p)) return;
  if (glState === undefined) glState = setupGl();
  const g = glState;
  if (g) {
    const { gl, loc } = g;
    if (g.canvas.width !== W || g.canvas.height !== H) {
      g.canvas.width = W;
      g.canvas.height = H;
    }
    gl.viewport(0, 0, W, H);
    gl.bindTexture(gl.TEXTURE_2D, g.tex);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      ctx.canvas as TexImageSource,
    );
    gl.uniform1i(loc.u!, 0);
    gl.uniform1f(loc.rAmp!, p.ripple?.amp ?? 0);
    gl.uniform1f(loc.rFreq!, p.ripple?.freq ?? 0);
    gl.uniform1f(loc.rPhase!, p.ripple?.phase ?? 0);
    gl.uniform1f(loc.rgb!, p.rgb ?? 0);
    gl.uniform1f(loc.stretch!, p.stretch ?? 0);
    gl.uniform1f(loc.radial!, p.radial ?? 0);
    gl.uniform1f(loc.sat!, p.sat ?? 1);
    gl.uniform1f(loc.expo!, p.exposure ?? 1);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'copy';
    ctx.drawImage(g.canvas, 0, 0);
    ctx.restore();
    return;
  }
  fallback(ctx, W, H, p);
}

/** The same looks with plain canvas calls: strips for the ripple, ghost copies for blurs. */
function fallback(ctx: AnyContext2D, W: number, H: number, p: PostParams) {
  const s = scratch(W, H);
  s.ctx.globalCompositeOperation = 'copy';
  s.ctx.drawImage(ctx.canvas, 0, 0);
  s.ctx.globalCompositeOperation = 'source-over';
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (p.ripple && p.ripple.amp > 0.0005) {
    const strip = Math.max(2, Math.round(H / 160));
    for (let y = 0; y < H; y += strip) {
      const dx = p.ripple.amp * W * Math.sin((y / H) * p.ripple.freq + p.ripple.phase);
      ctx.drawImage(s.canvas, 0, y, W, strip, dx, y, W, strip);
    }
  }
  const ghosts = (n: number, at: (k: number) => [number, number, number]) => {
    ctx.globalAlpha = 1 / n;
    for (let i = 0; i < n; i += 1) {
      const [dx, dy, k] = at(i / (n - 1) - 0.5);
      ctx.drawImage(s.canvas, dx - (W * (k - 1)) / 2, dy - (H * (k - 1)) / 2, W * k, H * k);
    }
    ctx.globalAlpha = 1;
  };
  if ((p.stretch ?? 0) > 0.002) ghosts(6, (k) => [0, p.stretch! * H * k, 1]);
  if ((p.radial ?? 0) > 0.003) ghosts(6, (k) => [0, 0, 1 + p.radial! * (k + 0.5)]);
  if ((p.rgb ?? 0) > 0.0006) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.25;
    ctx.drawImage(s.canvas, p.rgb! * W, 0);
    ctx.drawImage(s.canvas, -p.rgb! * W, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }
  const sat = p.sat ?? 1;
  const ex = p.exposure ?? 1;
  if (Math.abs(sat - 1) > 0.01 || Math.abs(ex - 1) > 0.01) {
    if (typeof (ctx as { filter?: unknown }).filter === 'string') {
      s.ctx.globalCompositeOperation = 'copy';
      s.ctx.drawImage(ctx.canvas, 0, 0);
      s.ctx.globalCompositeOperation = 'source-over';
      ctx.filter = `saturate(${sat.toFixed(3)}) brightness(${ex.toFixed(3)})`;
      ctx.globalCompositeOperation = 'copy';
      ctx.drawImage(s.canvas, 0, 0);
      ctx.filter = 'none';
      ctx.globalCompositeOperation = 'source-over';
    } else if (ex > 1) {
      ctx.fillStyle = `rgba(255,255,255,${Math.min(0.8, (ex - 1) * 0.6)})`;
      ctx.fillRect(0, 0, W, H);
    }
  }
  ctx.restore();
}
