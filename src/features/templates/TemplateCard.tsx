import { useRef, useState } from 'react';
import { downloadBlob } from '../../lib/download.ts';
import { currentTemplate, loadTemplate } from './store.ts';
import { templateFileName } from './template.ts';

/** Save your choices as a template file to share, or use one someone sent you. */
export function TemplateCard() {
  const [name, setName] = useState('');
  const [note, setNote] = useState<{ text: string; warn?: boolean } | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const save = () => {
    const t = currentTemplate(name);
    const blob = new Blob([JSON.stringify(t, null, 2)], { type: 'application/json' });
    downloadBlob(blob, templateFileName(t.name));
    setNote({ text: `Saved "${t.name}". It holds settings only: no photos, names or titles.` });
  };

  const use = async (file: File | undefined) => {
    if (!file) return;
    const t = await loadTemplate(file);
    setNote(
      t
        ? { text: `Using "${t.name}". Press Make all three (or remake one) to see it.` }
        : { text: "That file isn't a Momento template.", warn: true },
    );
    if (input.current) input.current.value = '';
  };

  return (
    <section className="card template-card" aria-label="Templates">
      <h2 className="people-h">Templates</h2>
      <p className="muted">
        Save your choices (styles, designs, formats, sounds) as a small file to share, or use one a
        friend sent you. Templates never include photos, names or titles.
      </p>
      <div className="template-row">
        <input
          type="text"
          value={name}
          maxLength={60}
          placeholder="Template name, e.g. Wedding gold"
          aria-label="Template name"
          onChange={(e) => setName(e.target.value)}
        />
        <button type="button" className="btn btn-sm" onClick={save}>
          Save my choices
        </button>
        <button type="button" className="btn btn-sm" onClick={() => input.current?.click()}>
          Use a template
        </button>
        <input
          ref={input}
          type="file"
          accept=".json,application/json"
          hidden
          data-testid="template-input"
          onChange={(e) => void use(e.target.files?.[0])}
        />
      </div>
      {note && (
        <p className={`notice${note.warn ? ' is-warn' : ''}`} role="status">
          {note.text}
        </p>
      )}
    </section>
  );
}
