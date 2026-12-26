/**
 * Story designs: hand-made reel templates as data. A design is a list of
 * blocks (intro, a body that repeats, an outro). Each block is one shot, timed
 * in beats, with its own layout, camera move, transition and layers of text,
 * shapes and extra photos animated by keyframes. compile.ts turns a design,
 * the user's photos and their song into an ordinary StoryPlan.
 */
import type { FontId, LookMood } from '../../../lib/render/recipe.ts';
import type { ShotLayout, Transition, TitleStyle } from '../plan.ts';
import type { MediaProfile } from '../../suggest/profile.ts';

export type LayerEase = 'linear' | 'out' | 'inOut' | 'back' | 'snap';

/**
 * One keyframe. `at` is how far into the shot, 0..1. Values are offsets from
 * the layer's own place: x and y in fractions of the frame, scale as a factor,
 * rot in degrees, opacity 0..1, blur in fractions of the frame width.
 */
export interface LayerKey {
  at: number;
  x?: number;
  y?: number;
  scale?: number;
  rot?: number;
  opacity?: number;
  blur?: number;
  /** How the values move from the previous key to this one. */
  ease?: LayerEase;
}

interface LayerBase {
  keys?: LayerKey[];
}

/** Which text a layer is, so "No text" and "Title only" can drop the rest. */
export type TextRole = 'title' | 'caption' | 'deco';

export interface TextLayer extends LayerBase {
  kind: 'text';
  /**
   * The words. Slots: {title} {subtitle} {date} {day} {n} {count} {year}
   * {month}. Unknown slots are left out.
   */
  text: string;
  role: TextRole;
  /** 'auto' = the story's font. */
  font: FontId | 'auto';
  /** Letter height, as a share of the frame width. */
  size: number;
  color: string;
  /** Centre of the text, 0..1 of the frame. */
  x: number;
  y: number;
  align?: 'left' | 'center' | 'right';
  /** Fill a box behind the text with this colour. */
  box?: string;
  shadow?: boolean;
  upper?: boolean;
  /** Extra space between letters, as a share of the letter size. */
  spacing?: number;
  italic?: boolean;
  /**
   * Kinetic text: letters or words come in one at a time with a style, every
   * `step` seconds or on each beat, starting `at` (0..1) into the shot.
   */
  anim?: {
    by: 'letter' | 'word';
    style: TextAnim;
    step?: number;
    onBeats?: boolean;
    at?: number;
  };
  /** Words wrapped in *stars* are drawn in this colour (and font, if given). */
  accent?: string;
  /** With no stars in the text: give the accent to the last words (half of them, at least one). */
  accentWords?: 'last' | 'first';
  accentFont?: FontId;
  /** A highlight bar grows behind the text, in this colour. */
  highlight?: string;
  /** Drawn behind the shot's main subject (needs a cut-out; see M30). */
  behind?: boolean;
  /** Filled in by the compiler: seconds into the shot each letter or word lands. */
  times?: number[];
}

export type TextAnim = 'blur' | 'drop' | 'pop' | 'type' | 'slide' | 'wave' | 'rise' | 'flip';

export type ShapeKind =
  | 'bar'
  | 'frame'
  | 'vignette'
  | 'tint'
  | 'letterbox'
  | 'circle'
  | 'line'
  | 'grain'
  | 'gradient'
  | 'leak'
  | 'vhs'
  | 'dust'
  | 'bokeh'
  | 'lightbar';

export interface ShapeLayer extends LayerBase {
  kind: 'shape';
  shape: ShapeKind;
  color: string;
  /** Box in 0..1 of the frame (bar, circle, line). Frame and letterbox use w as thickness. */
  x?: number;
  y?: number;
  w?: number;
  h?: number;
}

export type PhotoFrame = 'polaroid' | 'plain' | 'round' | 'film' | 'stamp';

export interface PhotoLayerSpec extends LayerBase {
  kind: 'photo';
  /** Which extra photo: 0 = the first one after the shot's own photos. */
  slot: number;
  x: number;
  y: number;
  w: number;
  h: number;
  frame: PhotoFrame;
  /** Degrees. */
  rot?: number;
}

export type LayerSpec = TextLayer | ShapeLayer | PhotoLayerSpec;

/** Camera moves on the shot's photo. */
export type Camera =
  | 'push'
  | 'pull'
  | 'panLeft'
  | 'panRight'
  | 'panUp'
  | 'panDown'
  | 'tilt'
  | 'punch'
  | 'still'
  | 'drift'
  /** A punch-in that eases into a new framing. */
  | 'reframe';

/** What goes in a block's main photo. */
export type PickRule =
  'best' | 'next' | 'video' | 'landscape' | 'portrait' | 'people' | 'oldest' | 'newest';

export interface BlockSpec {
  /** Length in beats of the song (or of a steady pulse without one). */
  beats: number;
  layout?: ShotLayout;
  fit?: 'cover' | 'frame';
  camera?: Camera;
  transition?: Transition;
  pick?: PickRule;
  layers?: LayerSpec[];
  /** Zoom pulse on each beat inside the shot. */
  pulse?: boolean;
  shake?: boolean;
  /** Videos in this block play at this speed (velocity, slow motion). */
  ramp?: { from: number; to: number };
  /** Picture effects across the shot: black and white into colour, exposure settling, beat pulses. */
  fx?: import('../plan.ts').ShotFx[];
  /** Subject effects: hold the cut-out while photos flick behind it, pop it out, depth, or freeze and lift. */
  cutout?: 'reveal' | 'pop' | 'parallax' | 'lift';
  /** reveal: how many photos flick past behind the subject. */
  flicks?: number;
  /** Keep the subject in the same spot as the shots around it (a match cut). */
  match?: boolean;
  /** For the 'shape' transition. */
  maskShape?: import('../plan.ts').MaskShape;
  /** layout 'card': a plain title card. */
  card?: { title: string; subtitle?: string };
  /** A small corner label. */
  label?: string;
}

export interface Design {
  id: string;
  name: string;
  /** One line shown under the name. */
  hint: string;
  mood: LookMood;
  font: FontId;
  /** Title words used when the user gave none. */
  defaultTitle: string;
  /** Opening title animation for text layers with role 'title' (M29 animates more). */
  titleStyle?: TitleStyle;
  /** A built-in format this design is a richer take on; only the better one is offered. */
  twin?: import('../plan.ts').TemplateId;
  /** Fewest photos and videos it needs to look right. */
  minItems: number;
  intro: BlockSpec[];
  /** Repeats until the song is filled. */
  body: BlockSpec[];
  outro: BlockSpec[];
  /** Filled in: some block lifts the subject out (cut-out effects, text behind the subject). */
  usesSubject?: boolean;
  /** How well it fits these photos and song: a score (higher is better) and why. Null = not suitable. */
  fit: (p: MediaProfile) => { score: number; why: string } | null;
}

/** A layer as it sits in a finished shot: text filled in, photo slots resolved. */
export type ShotLayer =
  TextLayer | ShapeLayer | (Omit<PhotoLayerSpec, 'slot'> & { item: import('../plan.ts').ShotItem });
