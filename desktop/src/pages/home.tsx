import { useCallback, useEffect, useState } from 'react';
import { listen } from '@tauri-apps/api/event';
import { api, LANGUAGE_LABELS, type Entry, type Stats } from '../api';
import type { PageId } from '../app';
import { EntryCard } from '../components/entry';
import { Keycaps, TalkKeys } from '../components/ui';
import { useApp } from '../context';

function duration(minutes: number): string {
  if (minutes < 1) return 'under a minute';
  if (minutes < 60) return `${Math.round(minutes)} minute${Math.round(minutes) === 1 ? '' : 's'}`;
  const hours = Math.floor(minutes / 60);
  return `${hours} hour${hours === 1 ? '' : 's'} ${Math.round(minutes % 60)} minutes`;
}

function Bars({ days }: { days: number[] }) {
  const max = Math.max(1, ...days);
  return (
    <figure className="bars" aria-label="Words dictated each day for the last 14 days">
      <div className="bars-plot">
        {days.map((words, i) => (
          <span
            key={i}
            title={`${words} words`}
            style={{ height: `${Math.max(4, (words / max) * 100)}%` }}
            className={words ? 'on' : undefined}
          />
        ))}
      </div>
      <figcaption>
        <span>2 weeks ago</span>
        <span>Today</span>
      </figcaption>
    </figure>
  );
}

export function Home({ go }: { go: (page: PageId) => void }) {
  const { view } = useApp();
  const [stats, setStats] = useState<Stats | null>(null);
  const [recent, setRecent] = useState<Entry[]>([]);

  const load = useCallback(async () => {
    setStats(await api.stats());
    setRecent((await api.history('')).slice(0, 3));
  }, []);

  useEffect(() => {
    void load();
    const unlisten = listen('history', () => void load());
    return () => void unlisten.then((stop) => stop());
  }, [load]);

  const { settings, platform } = view;
  const mixes = stats?.languages.slice(0, 3).map(([code]) => LANGUAGE_LABELS[code] ?? code) ?? [];

  return (
    <div className="home">
      <h1 className="hero-line">
        Hold <TalkKeys settings={settings} platform={platform} size="lg" /> and talk.
      </h1>
      <p className="hero-sub">
        Let go and the words appear where your cursor is. Tap it once to talk hands-free, tap again to stop. Select text
        and hold <Keycaps shortcut={settings.commandShortcut} platform={platform} /> to say what to do with it, or press{' '}
        <Keycaps shortcut={settings.readShortcut} platform={platform} /> to hear it read aloud.
      </p>

      {view.globeKeyBusy && (
        <div className="notice">
          <p>
            Your Fn key also does something in macOS, like opening the emoji picker. In Keyboard settings, set “Press 🌐
            key to” to Do Nothing so holding it only talks.
          </p>
          <button className="button" onClick={() => void api.askPermission('keyboard')}>
            Open Keyboard settings
          </button>
        </div>
      )}

      {view.shortcutError && (
        <div className="notice">
          <p>{view.shortcutError}</p>
          <button className="button" onClick={() => go('settings')}>
            Change shortcut
          </button>
        </div>
      )}
      {!view.hasPlotweaverKey && (
        <div className="notice">
          <p>Talk Am needs your Plotweaver key to hear you.</p>
          <button className="button" onClick={() => go('settings')}>
            Add key
          </button>
        </div>
      )}
      {view.platform === 'macos' && !view.canType && (
        <div className="notice">
          <p>Allow Talk Am to type for you, under Accessibility in System Settings.</p>
          <button className="button" onClick={() => void api.askPermission('typing')}>
            Open System Settings
          </button>
        </div>
      )}

      <section className="tally">
        {stats && stats.words > 0 ? (
          <>
            <p className="tally-line">
              You have dictated <strong>{stats.words.toLocaleString()} words</strong> and saved about{' '}
              <strong>{duration(stats.minutesSaved)}</strong> of typing.
            </p>
            <p className="tally-sub">
              {stats.wordsPerMinute > 0 && `You talk at ${Math.round(stats.wordsPerMinute)} words a minute. `}
              {mixes.length > 1 && `Your mix is mostly ${mixes.join(', ')}.`}
            </p>
            <Bars days={stats.last14Days} />
          </>
        ) : (
          <p className="tally-line quiet">Your words and the time you save will show here.</p>
        )}
      </section>

      <label className="try">
        <span>Try it here</span>
        <textarea
          rows={3}
          placeholder="Click here, hold the keys and say something the way you'd say it to a friend."
        />
      </label>

      {recent.length > 0 && (
        <section className="recent">
          <div className="section-head">
            <h2>Recent</h2>
            <button className="text-button" onClick={() => go('history')}>
              See all
            </button>
          </div>
          {recent.map((entry) => (
            <EntryCard key={entry.id} entry={entry} />
          ))}
        </section>
      )}
    </div>
  );
}
