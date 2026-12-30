import { useRef, useState } from 'react';
import { PhotoPicker } from '../media/PhotoPicker.tsx';
import type { MediaItem } from '../media/types.ts';
import { coverItem, readCoverPhoto, type CoverChoice } from './cover.ts';

interface CoverFieldsProps {
  value: CoverChoice;
  items: MediaItem[];
  /** Only what changed: a photo may finish loading while the title is being typed. */
  onChange: (patch: Partial<CoverChoice>) => void;
  /** Used when the title is left empty. */
  titleHint: string;
  subtitleHint: string;
}

/** The cover: a photo from the library or an uploaded one, a title and a subtitle. */
export function CoverFields({ value, items, onChange, titleHint, subtitleHint }: CoverFieldsProps) {
  const file = useRef<HTMLInputElement>(null);
  const [choosing, setChoosing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const photo = coverItem(value, items);

  const upload = async (f: File | undefined) => {
    if (!f) return;
    setError(null);
    try {
      const item = await readCoverPhoto(f);
      if (value.upload?.thumbUrl) URL.revokeObjectURL(value.upload.thumbUrl);
      onChange({ upload: item, photoId: null });
      setChoosing(false);
    } catch {
      setError('That photo could not be opened. Try a JPG or PNG.');
    }
  };

  return (
    <div className="bf-cover">
      <div className="bf-photo">
        {photo?.thumbUrl && <img src={photo.thumbUrl} alt={`Cover photo: ${photo.name}`} />}
        <div className="bf-photo-actions">
          <button
            type="button"
            className="btn btn-sm"
            aria-expanded={choosing}
            onClick={() => setChoosing((c) => !c)}
          >
            {choosing ? 'Close' : 'Choose from my photos'}
          </button>
          <button type="button" className="btn btn-sm" onClick={() => file.current?.click()}>
            Upload a photo
          </button>
          <input
            ref={file}
            type="file"
            accept="image/*,.heic,.heif"
            hidden
            data-testid="cover-input"
            onChange={(e) => {
              void upload(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          {error && <p className="notice is-warn">{error}</p>}
        </div>
      </div>
      {choosing && (
        <div className="bf-choose">
          <PhotoPicker
            items={items}
            picked={photo ? [photo.id] : []}
            max={items.length + 1}
            onToggle={(id) => {
              onChange({ photoId: id, upload: null });
              setChoosing(false);
            }}
          />
        </div>
      )}
      <label className="bf-field">
        <span>Title</span>
        <input
          type="text"
          maxLength={60}
          value={value.title}
          placeholder={titleHint}
          onChange={(e) => onChange({ title: e.target.value })}
        />
      </label>
      <label className="bf-field">
        <span>Subtitle</span>
        <input
          type="text"
          maxLength={90}
          value={value.subtitle}
          placeholder={subtitleHint}
          onChange={(e) => onChange({ subtitle: e.target.value })}
        />
      </label>
    </div>
  );
}
