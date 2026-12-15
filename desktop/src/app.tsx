import { useState } from 'react';
import { Keycaps, TalkKeys } from './components/ui';
import { useApp } from './context';
import { Dictionary } from './pages/dictionary';
import { History } from './pages/history';
import { Home } from './pages/home';
import { Onboarding } from './pages/onboarding';
import { SettingsPage } from './pages/settings';
import { Snippets } from './pages/snippets';
import { Styles } from './pages/styles';
import { VoiceNotes } from './pages/voice-notes';
import { Write } from './pages/write';

const PAGES = [
  { id: 'home', label: 'Home' },
  { id: 'write', label: 'Write' },
  { id: 'history', label: 'History' },
  { id: 'notes', label: 'Voice notes' },
  { id: 'dictionary', label: 'Dictionary' },
  { id: 'snippets', label: 'Snippets' },
  { id: 'styles', label: 'Styles' },
  { id: 'settings', label: 'Settings' },
] as const;

export type PageId = (typeof PAGES)[number]['id'];

export function App() {
  const { view } = useApp();
  const [page, setPage] = useState<PageId>('home');

  if (!view.settings.onboarded) return <Onboarding />;

  return (
    <div className={`shell ${view.platform}`}>
      <aside className="sidebar">
        <div className="drag" data-tauri-drag-region />
        <p className="wordmark">
          Talk <span>Am</span>
        </p>
        <nav>
          {PAGES.map((p) => (
            <button key={p.id} className={page === p.id ? 'nav on' : 'nav'} onClick={() => setPage(p.id)}>
              {p.label}
            </button>
          ))}
        </nav>
        <div className="sidebar-foot">
          <p>Hold to talk</p>
          <TalkKeys settings={view.settings} platform={view.platform} />
          <p>Command</p>
          <Keycaps shortcut={view.settings.commandShortcut} platform={view.platform} />
          <p>Read aloud</p>
          <Keycaps shortcut={view.settings.readShortcut} platform={view.platform} />
        </div>
      </aside>
      <main className="page">
        <div className="drag" data-tauri-drag-region />
        {page === 'home' && <Home go={setPage} />}
        {page === 'write' && <Write />}
        {page === 'history' && <History />}
        {page === 'notes' && <VoiceNotes />}
        {page === 'dictionary' && <Dictionary />}
        {page === 'snippets' && <Snippets />}
        {page === 'styles' && <Styles />}
        {page === 'settings' && <SettingsPage />}
      </main>
    </div>
  );
}
