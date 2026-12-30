import { useUnsaved } from '../output/unsaved.ts';
import { MODULES, STATUS_LABEL, statusOf, type ModuleId } from './everything.ts';

interface ModuleTabsProps {
  current: ModuleId | 'create';
  onGo: (id: ModuleId | 'create') => void;
}

const TAB_LABEL: Record<ModuleId, string> = {
  story: 'Story video',
  image: 'Story image',
  album: 'E-album',
  post: 'Post',
  stamps: 'Stamps',
  journal: 'Journal',
};

/** Overview, Story video, Story image, E-album, Post, Stamps and Journal, one tap away; each keeps its work. */
export function ModuleTabs({ current, onGo }: ModuleTabsProps) {
  const pending = useUnsaved((s) => s.pending);
  const tabs: Array<{ id: ModuleId | 'create'; label: string }> = [
    { id: 'create', label: 'Overview' },
    ...MODULES.map((m) => ({ id: m.id, label: TAB_LABEL[m.id] })),
  ];
  return (
    <nav className="module-tabs" aria-label="What you're making">
      {tabs.map((t) => {
        const status = t.id === 'create' ? null : statusOf(pending, t.id);
        return (
          <button
            key={t.id}
            type="button"
            className={`module-tab${current === t.id ? ' is-current' : ''}`}
            aria-current={current === t.id ? 'page' : undefined}
            onClick={() => onGo(t.id)}
          >
            {status && (
              <span
                className={`tab-dot is-${status}`}
                title={STATUS_LABEL[status]}
                aria-label={STATUS_LABEL[status]}
              />
            )}
            {t.label}
          </button>
        );
      })}
    </nav>
  );
}
