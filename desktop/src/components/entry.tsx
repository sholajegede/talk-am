import { useState } from 'react';
import { api, langOf, languageList, type Entry } from '../api';
import { toggleReading, useReading } from '../reading';

const KIND: Record<Entry['kind'], string | null> = {
  dictation: null,
  command: 'Command',
  snippet: 'Snippet',
  voicenote: 'Voice note',
};

function time(at: number): string {
  return new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export function EntryCard({ entry, onDelete }: { entry: Entry; onDelete?: (id: number) => void }) {
  const [copied, setCopied] = useState(false);
  const [open, setOpen] = useState(false);
  const { playing } = useReading();
  const readId = `entry-${entry.id}`;
  const heard = languageList(entry.languages);
  return (
    <article className="entry">
      <div className="entry-meta">
        <span>{time(entry.at)}</span>
        {entry.app && <span>{entry.kind === 'voicenote' ? entry.app : `in ${entry.app}`}</span>}
        {KIND[entry.kind] && <span className="tag">{KIND[entry.kind]}</span>}
      </div>
      <p className="entry-text" lang={langOf(entry.languages)}>
        {entry.text}
      </p>
      <div className="entry-foot">
        <button className="text-button muted" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
          {entry.kind === 'command' ? 'Instruction' : entry.kind === 'voicenote' ? 'What was said' : 'What you said'}
          {heard ? ` · ${heard}` : ''}
        </button>
        <span className="entry-actions">
          <button className="text-button" onClick={() => void toggleReading(readId, entry.text)}>
            {playing === readId ? 'Stop' : 'Listen'}
          </button>
          <button
            className="text-button"
            onClick={() => {
              void api.copy(entry.text).then(() => {
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              });
            }}
          >
            {copied ? 'Copied' : 'Copy'}
          </button>
          {onDelete && (
            <button className="text-button danger" onClick={() => onDelete(entry.id)}>
              Delete
            </button>
          )}
        </span>
      </div>
      {open && (
        <p className="entry-heard" lang={langOf(entry.languages)}>
          {entry.heard}
        </p>
      )}
    </article>
  );
}
