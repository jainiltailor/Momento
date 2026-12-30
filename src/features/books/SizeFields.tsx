import { useId } from 'react';
import type { PageOrientation, PageSize } from '../album/layouts.ts';
import { MM_LIMITS, needsDirection, SIZES, type BookSize } from './size.ts';

interface SizeFieldsProps {
  value: BookSize;
  onChange: (next: BookSize) => void;
}

const DIRECTIONS: ReadonlyArray<[PageOrientation, string]> = [
  ['portrait', 'Portrait'],
  ['landscape', 'Landscape'],
];

/** Page size and direction, both the user's to choose. */
export function SizeFields({ value, onChange }: SizeFieldsProps) {
  const id = useId();
  const custom = value.size === 'custom';
  const mm = (key: 'w' | 'h', label: string) => (
    <label className="bf-field">
      <span>{label} (cm)</span>
      <input
        type="number"
        min={MM_LIMITS.min / 10}
        max={MM_LIMITS.max / 10}
        step={0.1}
        defaultValue={value.custom[key] / 10}
        onChange={(e) =>
          onChange({ ...value, custom: { ...value.custom, [key]: Number(e.target.value) * 10 } })
        }
      />
    </label>
  );
  return (
    <div className="bf-row">
      <label className="bf-field" htmlFor={`${id}-size`}>
        <span>Page size</span>
        <select
          id={`${id}-size`}
          value={value.size ?? ''}
          onChange={(e) =>
            onChange({ ...value, size: (e.target.value || null) as PageSize | 'custom' | null })
          }
        >
          <option value="" disabled>
            Choose a size
          </option>
          {SIZES.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label} ({s.hint})
            </option>
          ))}
          <option value="custom">My own size</option>
        </select>
      </label>
      {custom && (
        <>
          {mm('w', 'Width')}
          {mm('h', 'Height')}
        </>
      )}
      {needsDirection(value) && (
        <div className="bf-field">
          <span id={`${id}-dir`}>Direction</span>
          <div className="segmented" role="group" aria-labelledby={`${id}-dir`}>
            {DIRECTIONS.map(([d, label]) => (
              <button
                key={d}
                type="button"
                className={value.orientation === d ? 'is-on' : ''}
                aria-pressed={value.orientation === d}
                onClick={() => onChange({ ...value, orientation: d })}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
