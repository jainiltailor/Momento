import { EditGroups } from './EditGroups.tsx';
import { useState } from 'react';
import { FONT_LABEL } from '../../lib/render/fonts.ts';
import type { FontId, LookMood, Page, TextPosition } from '../../lib/render/recipe.ts';
import type { OutputState } from '../output/outputStore.ts';
import { closestExample, EDIT_EXAMPLES, type EditOp, type TargetedOp } from './parseEdit.ts';
import './edit.css';

interface EditPanelProps {
  variantId: string;
  pages: Page[];
  store: () => OutputState;
  feedback: OutputState['feedback'];
  canUndo: boolean;
  busy: boolean;
  /** "slide" for posts, "page" for albums. */
  unit?: 'slide' | 'page';
}

const MOODS: Array<[LookMood, string]> = [
  ['clean', 'Clean'],
  ['vibrant', 'Vibrant'],
  ['vintage', 'Vintage'],
  ['pastel', 'Pastel'],
  ['mono', 'Black & white'],
];

/** Direct controls plus a "describe a change" box for one output. */
export function EditPanel({
  variantId,
  pages,
  store,
  feedback,
  canUndo,
  busy,
  unit = 'slide',
}: EditPanelProps) {
  const [target, setTarget] = useState(0); // 0 = all, else page number
  const textPageIndex = target
    ? target - 1
    : Math.max(
        0,
        pages.findIndex((p) => p.text?.title || p.text?.subtitle),
      );
  const textPage = pages[textPageIndex];
  const [request, setRequest] = useState('');
  const currentTitle = textPage?.text?.title ?? '';
  const currentSubtitle = textPage?.text?.subtitle ?? '';

  const run = (...ops: EditOp[]) => {
    const targeted: TargetedOp[] = ops.map((op) => (target ? { ...op, page: target } : op));
    void store().applyOps(variantId, targeted);
  };
  const textTarget = (op: EditOp): TargetedOp => ({ ...op, page: target || textPageIndex + 1 });

  const commitText = (title: string, subtitle: string) => {
    const ops: TargetedOp[] = [];
    if (title !== currentTitle) ops.push(textTarget({ type: 'title', value: title }));
    if (subtitle !== currentSubtitle) ops.push(textTarget({ type: 'subtitle', value: subtitle }));
    if (ops.length) void store().applyOps(variantId, ops);
  };

  const submitRequest = async () => {
    if (!request.trim()) return;
    const text =
      target && !/\b(page|slide)\s+\d+/i.test(request) ? `${unit} ${target} ${request}` : request;
    const fb = await store().describeChange(variantId, text);
    if (fb.unknown.length === 0) setRequest('');
  };

  const font = textPage?.text?.font;
  const position = textPage?.text?.position;
  const mood = (target ? pages[target - 1] : pages[0])?.look.mood;

  return (
    <section className="edit-panel card" aria-label="Edit">
      <div className="edit-head">
        <h3>Make changes</h3>
        <div className="edit-head-actions">
          <button
            type="button"
            className="btn btn-sm"
            disabled={!canUndo || busy}
            onClick={() => void store().undo(variantId)}
          >
            Undo
          </button>
          <button
            type="button"
            className="btn btn-sm"
            disabled={!(store().future[variantId]?.length ?? 0) || busy}
            onClick={() => void store().redo(variantId)}
          >
            Redo
          </button>
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            disabled={busy}
            onClick={() => void store().resetVariant(variantId)}
          >
            Reset
          </button>
        </div>
      </div>

      {pages.length > 1 && (
        <label className="edit-row">
          <span>Apply to</span>
          <select value={target} onChange={(e) => setTarget(Number(e.target.value))}>
            <option value={0}>All {unit}s</option>
            {pages.map((_, i) => (
              <option key={i} value={i + 1}>
                {unit === 'page' ? 'Page' : 'Slide'} {i + 1}
              </option>
            ))}
          </select>
        </label>
      )}

      <div className="edit-describe">
        <label htmlFor={`describe-${variantId}`}>Describe a change</label>
        <div className="edit-describe-row">
          <input
            id={`describe-${variantId}`}
            type="text"
            value={request}
            placeholder='e.g. "handwritten font, a bit warmer"'
            onChange={(e) => setRequest(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && void submitRequest()}
          />
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={busy || !request.trim()}
            onClick={() => void submitRequest()}
          >
            Apply
          </button>
        </div>
        {feedback && (feedback.unknown.length > 0 || feedback.notes.length > 0) && (
          <div className="edit-feedback" role="status">
            {feedback.unknown.length > 0 && (
              <p>
                I didn't understand “{feedback.unknown.join('”, “')}”. Try something like:{' '}
                {[
                  ...new Set(
                    [
                      ...feedback.unknown.map((u) => closestExample(u)),
                      ...EDIT_EXAMPLES.slice(0, 4),
                    ].filter((e): e is string => !!e),
                  ),
                ]
                  .slice(0, 4)
                  .map((e) => (
                    <button
                      key={e}
                      type="button"
                      className="example-chip"
                      onClick={() => setRequest(e)}
                    >
                      {e}
                    </button>
                  ))}
              </p>
            )}
            {feedback.notes.map((n) => (
              <p key={n}>{n}</p>
            ))}
          </div>
        )}
      </div>

      <EditGroups>
        <fieldset className="edit-group" data-group="Text">
          <legend>Text</legend>
          <div className="edit-grid">
            <TextInputs
              key={`${variantId}|${target}|${currentTitle}|${currentSubtitle}`}
              title={currentTitle}
              subtitle={currentSubtitle}
              onCommit={commitText}
            />
            <label className="edit-field">
              <span>Font</span>
              <select
                value={font ?? ''}
                onChange={(e) => run({ type: 'font', font: e.target.value as FontId })}
              >
                {!font && <option value="">Choose…</option>}
                {(Object.keys(FONT_LABEL) as FontId[]).map((f) => (
                  <option key={f} value={f}>
                    {FONT_LABEL[f]}
                  </option>
                ))}
              </select>
            </label>
            <div className="edit-field">
              <span>Text size</span>
              <div className="segmented">
                <button
                  type="button"
                  onClick={() => run({ type: 'textSize', factor: 0.85 })}
                  aria-label="A− smaller text"
                >
                  A−
                </button>
                <button
                  type="button"
                  onClick={() => run({ type: 'textSize', factor: 1.18 })}
                  aria-label="A+ bigger text"
                >
                  A+
                </button>
              </div>
            </div>
            <div className="edit-field">
              <span>Text position</span>
              <div className="segmented">
                {(['top', 'center', 'bottom'] as TextPosition[]).map((p) => (
                  <button
                    key={p}
                    type="button"
                    className={position === p ? 'is-on' : ''}
                    onClick={() => run({ type: 'textPosition', position: p })}
                  >
                    {p === 'center' ? 'Middle' : p[0]!.toUpperCase() + p.slice(1)}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </fieldset>
        <fieldset className="edit-group" data-group="Look">
          <legend>Look</legend>
          <div className="edit-grid">
            <label className="edit-field">
              <span>Look</span>
              <select
                value={mood}
                onChange={(e) => run({ type: 'mood', mood: e.target.value as LookMood })}
              >
                {MOODS.map(([m, label]) => (
                  <option key={m} value={m}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <div className="edit-field">
              <span>Light</span>
              <div className="segmented">
                <button type="button" onClick={() => run({ type: 'brightness', delta: -0.06 })}>
                  Darker
                </button>
                <button type="button" onClick={() => run({ type: 'brightness', delta: 0.06 })}>
                  Brighter
                </button>
              </div>
            </div>
            <div className="edit-field">
              <span>Colour</span>
              <div className="segmented">
                <button type="button" onClick={() => run({ type: 'warmth', delta: -0.06 })}>
                  Cooler
                </button>
                <button type="button" onClick={() => run({ type: 'warmth', delta: 0.06 })}>
                  Warmer
                </button>
              </div>
            </div>
          </div>
        </fieldset>
      </EditGroups>
      <p className="muted edit-privacy">Changes are kept only while this page is open.</p>
    </section>
  );
}

/** Title and subtitle fields. Remounted (via key) whenever the recipe's text changes. */
function TextInputs({
  title: t0,
  subtitle: s0,
  onCommit,
}: {
  title: string;
  subtitle: string;
  onCommit: (t: string, s: string) => void;
}) {
  const [title, setTitle] = useState(t0);
  const [subtitle, setSubtitle] = useState(s0);
  const commit = () => onCommit(title, subtitle);
  return (
    <>
      <label className="edit-field">
        <span>Title</span>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => e.key === 'Enter' && commit()}
        />
      </label>
      <label className="edit-field">
        <span>Subtitle</span>
        <input
          value={subtitle}
          onChange={(e) => setSubtitle(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => e.key === 'Enter' && commit()}
        />
      </label>
    </>
  );
}
