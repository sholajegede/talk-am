import { useCallback, useEffect, useState } from 'react';
import { getCurrentWebview } from '@tauri-apps/api/webview';
import { open } from '@tauri-apps/plugin-dialog';
import { api, errorText, WRITE_IN, type Entry } from '../api';
import { EntryCard } from '../components/entry';
import { PageHead } from '../components/ui';
import { useApp } from '../context';
import { useReading } from '../reading';

const AUDIO = ['ogg', 'opus', 'oga', 'm4a', 'mp4', 'aac', 'mp3', 'wav', 'flac'];

function fileName(path: string): string {
  return path.split(/[\\/]/).pop() ?? path;
}

export function VoiceNotes() {
  const { view } = useApp();
  const [working, setWorking] = useState<string[]>([]);
  const [notes, setNotes] = useState<Entry[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const reading = useReading();

  const take = useCallback(async (paths: string[]) => {
    const audio = paths.filter((p) => AUDIO.includes(p.split('.').pop()?.toLowerCase() ?? ''));
    if (audio.length === 0) {
      setError('Drop an audio file: a WhatsApp voice note (.opus), .m4a, .mp3, .ogg, .wav or .flac.');
      return;
    }
    setError(null);
    for (const path of audio) {
      setWorking((w) => [...w, fileName(path)]);
      try {
        const entry = await api.transcribeNote(path);
        setNotes((n) => [entry, ...n]);
      } catch (e) {
        setError(`${fileName(path)}: ${errorText(e)}`);
      } finally {
        setWorking((w) => w.filter((name) => name !== fileName(path)));
      }
    }
  }, []);

  useEffect(() => {
    void api.history('').then((all) => setNotes(all.filter((entry) => entry.kind === 'voicenote')));
  }, []);

  useEffect(() => {
    const unlisten = getCurrentWebview().onDragDropEvent((event) => {
      if (event.payload.type === 'over' || event.payload.type === 'enter') setOver(true);
      else if (event.payload.type === 'leave') setOver(false);
      else if (event.payload.type === 'drop') {
        setOver(false);
        void take(event.payload.paths);
      }
    });
    return () => void unlisten.then((stop) => stop());
  }, [take]);

  const choose = async () => {
    const picked = await open({ multiple: true, filters: [{ name: 'Voice notes', extensions: AUDIO }] });
    if (picked) void take(Array.isArray(picked) ? picked : [picked]);
  };

  const into = WRITE_IN.find((w) => w.code === view.settings.writeIn)?.label ?? 'As I spoke';

  return (
    <div className="narrow">
      <PageHead title="Voice notes">
        Drop in a voice note someone sent you and read it as text, cleaned up and in the language you choose. Press
        Listen to hear it read back in another language.
      </PageHead>
      <button className={over ? 'drop over' : 'drop'} onClick={() => void choose()}>
        <span className="drop-title">Drop a voice note here</span>
        <span className="drop-detail">
          or click to choose one. WhatsApp notes (.opus), .m4a, .mp3, .ogg, .wav and .flac, up to 25 MB.
        </span>
        <span className="drop-detail">
          Written {into === 'As I spoke' ? 'as spoken' : `in ${into}`}. Change this in Settings.
        </span>
      </button>
      {working.map((name) => (
        <p key={name} className="working">
          Listening to {name}…
        </p>
      ))}
      {(error || reading.error) && <p className="field-error">{error ?? reading.error}</p>}
      <div className="notes">
        {notes.map((entry) => (
          <EntryCard key={entry.id} entry={entry} />
        ))}
      </div>
      {notes.length === 0 && working.length === 0 && (
        <p className="empty">Save the voice note to this computer first, then drop the file here.</p>
      )}
    </div>
  );
}
