import { useRef, useState } from 'react';
import { canPickFolders, isTouchDevice } from '../../lib/device.ts';
import { GooglePhotosButton } from '../google/GooglePhotosButton.tsx';
import { fromDataTransfer, fromFileList, type PickedFile } from './collect.ts';
import { MAX_ITEMS, TOTAL_LIMIT_LABEL } from './limits.ts';

const ACCEPT = 'image/*,video/*,.heic,.heif';

interface PickerPanelProps {
  onPick: (files: PickedFile[]) => void;
  compact?: boolean;
}

export function PickerPanel({ onPick, compact = false }: PickerPanelProps) {
  const filesRef = useRef<HTMLInputElement>(null);
  const folderRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const touch = isTouchDevice();
  const folders = canPickFolders();

  const handleInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const list = e.target.files;
    if (list && list.length) onPick(fromFileList(list));
    e.target.value = '';
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    onPick(await fromDataTransfer(e.dataTransfer));
  };

  return (
    <section
      className={`picker card${dragging ? ' is-dragging' : ''}${compact ? ' is-compact' : ''}`}
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
      }}
      onDrop={handleDrop}
      aria-label="Add photos and videos"
    >
      {!compact && (
        <div className="picker-text">
          <h2>Add photos and videos</h2>
          <p className="muted">
            {touch
              ? 'Choose from your gallery. You can open an album there and select from it.'
              : 'Choose files or a whole folder, or drop them here.'}{' '}
            Up to {MAX_ITEMS} items and {TOTAL_LIMIT_LABEL}; videos up to 10 minutes.
          </p>
        </div>
      )}
      <div className="picker-actions">
        <button type="button" className="btn btn-primary" onClick={() => filesRef.current?.click()}>
          {touch ? (compact ? 'Add more photos' : 'Choose from gallery') : 'Choose files'}
        </button>
        {folders && (
          <button type="button" className="btn" onClick={() => folderRef.current?.click()}>
            Choose a folder
          </button>
        )}
        <GooglePhotosButton onPick={onPick} />
      </div>
      {!touch && !compact && <p className="drop-hint muted">or drag and drop files and folders</p>}
      <input
        ref={filesRef}
        type="file"
        accept={ACCEPT}
        multiple
        hidden
        onChange={handleInput}
        data-testid="file-input"
      />
      {folders && (
        <input
          ref={folderRef}
          type="file"
          multiple
          hidden
          onChange={handleInput}
          {...{ webkitdirectory: '', directory: '' }}
          data-testid="folder-input"
        />
      )}
    </section>
  );
}
