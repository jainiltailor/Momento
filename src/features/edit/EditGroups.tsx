import {
  Children,
  cloneElement,
  isValidElement,
  useState,
  type ReactElement,
  type ReactNode,
} from 'react';
import { PHONE, useMatchMedia } from '../../lib/useMatchMedia.ts';

/**
 * The edit panel's groups (Text, Look, Pace, Ending). Stacked on larger
 * screens; on phones, one group at a time behind tabs, so the sheet stays short.
 */
export function EditGroups({ children }: { children: ReactNode }) {
  const phone = useMatchMedia(PHONE);
  const groups = Children.toArray(children).filter(isValidElement) as ReactElement<{
    'data-group'?: string;
    hidden?: boolean;
  }>[];
  const names = groups.map((g) => g.props['data-group'] ?? '');
  const [tab, setTab] = useState(names[0] ?? '');
  const current = names.includes(tab) ? tab : names[0];
  return (
    <div className={`edit-groups${phone ? ' is-tabbed' : ''}`}>
      {phone && names.length > 1 && (
        <div className="segmented edit-group-tabs" role="tablist" aria-label="Edit">
          {names.map((n) => (
            <button
              key={n}
              type="button"
              role="tab"
              aria-selected={n === current}
              className={n === current ? 'is-on' : ''}
              onClick={() => setTab(n)}
            >
              {n}
            </button>
          ))}
        </div>
      )}
      {groups.map((g) => cloneElement(g, { hidden: phone && g.props['data-group'] !== current }))}
    </div>
  );
}
