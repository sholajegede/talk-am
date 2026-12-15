import '@fontsource/outfit/500.css';
import '@fontsource/outfit/600.css';
import '@fontsource/inter/500.css';
import './overlay.css';
import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { listen } from '@tauri-apps/api/event';
import { api, type Status } from './api';

const BARS = 18;

function click(context: AudioContext, rising: boolean) {
  const osc = context.createOscillator();
  const gain = context.createGain();
  const now = context.currentTime;
  osc.frequency.setValueAtTime(rising ? 660 : 880, now);
  osc.frequency.exponentialRampToValueAtTime(rising ? 990 : 520, now + 0.08);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.08, now + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
  osc.connect(gain).connect(context.destination);
  osc.start(now);
  osc.stop(now + 0.13);
}

function Overlay() {
  const [status, setStatus] = useState<Status | null>(null);
  const [levels, setLevels] = useState<number[]>(() => Array(BARS).fill(0));
  const [live, setLive] = useState('');
  const sounds = useRef(true);
  const audio = useRef<AudioContext | null>(null);
  const previous = useRef<Status['state']>('idle');

  useEffect(() => {
    const loadSettings = () =>
      api
        .view()
        .then((v) => {
          sounds.current = v.settings.sounds;
        })
        .catch(() => undefined);
    void loadSettings();
    const stops = [
      listen<Status>('status', ({ payload }) => {
        if (sounds.current && payload.state !== previous.current) {
          audio.current ??= new AudioContext();
          if (payload.state === 'listening' && previous.current !== 'listening') click(audio.current, true);
          if (payload.state === 'writing') click(audio.current, false);
        }
        if (payload.state === 'listening' && previous.current !== 'listening') {
          setLevels(Array(BARS).fill(0));
          setLive('');
        }
        if (payload.state === 'idle') setLive('');
        previous.current = payload.state;
        setStatus(payload);
      }),
      listen<number>('level', ({ payload }) => setLevels((current) => [...current.slice(1), payload])),
      listen<string>('live', ({ payload }) => setLive(payload)),
      listen('settings', () => void loadSettings()),
    ];
    return () => stops.forEach((stop) => void stop.then((s) => s()));
  }, []);

  if (!status || status.state === 'idle') return null;
  const command = status.mode === 'command';
  const showLive = live && (status.state === 'listening' || status.state === 'writing');

  return (
    <>
      {showLive && (
        <p className="live" lang="yo">
          {live}
        </p>
      )}
      <div className={`pill ${status.state}`}>
        {status.state === 'listening' && (
          <>
            <span className="dot" aria-hidden />
            <span className="bars" aria-hidden>
              {levels.map((level, i) => (
                <i key={i} style={{ height: `${Math.max(3, level * 30)}px` }} />
              ))}
            </span>
            <span className="label">{status.handsFree ? 'Tap again to stop' : command ? 'Command' : 'Listening'}</span>
          </>
        )}
        {status.state === 'writing' && (
          <>
            <span className="spinner" aria-hidden />
            <span className="label">{command ? 'Working on it' : 'Writing'}</span>
          </>
        )}
        {status.state === 'reading' && (
          <>
            <span className="speaker" aria-hidden>
              <i />
              <i />
              <i />
            </span>
            <span className="label">Reading in {status.message}</span>
          </>
        )}
        {status.state === 'error' && <span className="message">{status.message}</span>}
      </div>
    </>
  );
}

createRoot(document.getElementById('root')!).render(<Overlay />);
