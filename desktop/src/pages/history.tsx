import { useCallback, useEffect, useState } from 'react';
import { listen } from '@tauri-apps/api/event';
import { api, type Entry } from '../api';
import { EntryCard } from '../components/entry';
import { PageHead } from '../components/ui';

function dayLabel(at: number): string {
  const date = new Date(at);
  const today = new Date();
  const yesterday = new Date(Date.now() - 86_400_000);
  if (date.toDateString() === today.toDateString()) return 'Today';
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return date.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });
}

export function History() {
  const [query, setQuery] = useState('');
  const [entries, setEntries] = useState<Entry[]>([]);

  const load = useCallback(async () => setEntries(await api.history(query)), [query]);

  useEffect(() => {
    void load();
    const unlisten = listen('history', () => void load());
    return () => void unlisten.then((stop) => stop());
  }, [load]);

  const groups: { day: string; entries: Entry[] }[] = [];
  for (const entry of entries) {
    const day = dayLabel(entry.at);
    const last = groups.at(-1);
    if (last?.day === day) last.entries.push(entry);
    else groups.push({ day, entries: [entry] });
  }

  return (
    <div className="narrow">
      <PageHead title="History">Everything you dictated, kept only on this computer.</PageHead>
      <div className="toolbar">
        <input type="search" placeholder="Search what you said or wrote" value={query} onChange={(e) => setQuery(e.target.value)} />
        {entries.length > 0 && !query && (
          <button className="text-button danger" onClick={() => void api.clearHistory().then(load)}>
            Clear history
          </button>
        )}
      </div>
      {groups.length === 0 && <p className="empty">{query ? 'Nothing matches that search.' : 'Nothing yet. Hold your shortcut in any app and talk.'}</p>}
      {groups.map((group) => (
        <section key={group.day} className="day">
          <h2>{group.day}</h2>
          {group.entries.map((entry) => (
            <EntryCard key={entry.id} entry={entry} onDelete={(id) => void api.deleteEntry(id).then(load)} />
          ))}
        </section>
      ))}
    </div>
  );
}
