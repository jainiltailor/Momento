import type { StoreApi, UseBoundStore } from 'zustand';
import { EditPanel } from '../edit/EditPanel.tsx';
import type { OutputState, Variant } from './outputStore.ts';
import './output.css';

interface VariantResultsProps {
  store: UseBoundStore<StoreApi<OutputState>>;
  unit: 'slide' | 'page';
  /** Width / height of one page, for preview boxes. */
  aspect: number;
  renderDownload: (variant: Variant) => React.ReactNode;
}

/** Three variations to choose from, then the chosen one large with edits and download. */
export function VariantResults({ store, unit, aspect, renderDownload }: VariantResultsProps) {
  const { variants, previews, selected, rendering, history, feedback } = store();
  const chosen = variants.find((v) => v.id === selected) ?? null;

  if (variants.length === 0) {
    return (
      <p className="muted">No photos to work with yet. Add some photos to the library first.</p>
    );
  }

  return (
    <div className="results">
      <ul className="variant-grid" aria-label="Options">
        {variants.map((v) => {
          const urls = previews[v.id] ?? [];
          const isSel = v.id === selected;
          return (
            <li key={v.id} className={`variant-card card${isSel ? ' is-selected' : ''}`}>
              <button
                type="button"
                className="variant-pick"
                onClick={() => store.getState().select(v.id)}
                aria-pressed={isSel}
              >
                <div className="variant-preview" style={{ aspectRatio: aspect }}>
                  {urls[0] ? (
                    <img src={urls[0]} alt={`${v.name} preview`} />
                  ) : (
                    <div className="media-placeholder" />
                  )}
                  {v.pages.length > 1 && (
                    <span className="tile-badge variant-count">
                      {v.pages.length} {unit}s
                    </span>
                  )}
                </div>
                <span className="variant-name">{v.name}</span>
                <span className="variant-desc muted">{v.description}</span>
                <span className="btn btn-sm variant-choose">
                  {isSel ? 'Selected' : 'Choose this'}
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      {chosen && (
        <section className="variant-detail" aria-label={`${chosen.name}, selected`}>
          <div className="detail-strip">
            {(previews[chosen.id] ?? []).map((url, i) => (
              <figure key={url} className="detail-page" style={{ aspectRatio: aspect }}>
                <img src={url} alt={`${unit} ${i + 1}`} />
                {chosen.pages.length > 1 && <figcaption>{i + 1}</figcaption>}
              </figure>
            ))}
            {rendering[chosen.id] && <div className="detail-busy">Updating…</div>}
          </div>
          <div className="detail-side">
            {renderDownload(chosen)}
            <EditPanel
              variantId={chosen.id}
              pages={chosen.pages}
              store={store.getState}
              feedback={feedback}
              canUndo={(history[chosen.id]?.length ?? 0) > 0}
              busy={!!rendering[chosen.id]}
              unit={unit}
            />
          </div>
        </section>
      )}
    </div>
  );
}
