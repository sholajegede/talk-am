import { useEffect, useState } from 'react';
import { shortcutFrom } from '../keys';
import { Keycaps } from './ui';

export function ShortcutField({
  value,
  platform,
  onChange,
}: {
  value: string;
  platform: string;
  onChange: (shortcut: string) => Promise<void>;
}) {
  const [recording, setRecording] = useState(false);

  useEffect(() => {
    if (!recording) return;
    const down = (event: KeyboardEvent) => {
      event.preventDefault();
      if (event.key === 'Escape') {
        setRecording(false);
        return;
      }
      const shortcut = shortcutFrom(event);
      if (shortcut) {
        setRecording(false);
        void onChange(shortcut);
      }
    };
    window.addEventListener('keydown', down, true);
    return () => window.removeEventListener('keydown', down, true);
  }, [recording, onChange]);

  return (
    <button className={recording ? 'shortcut recording' : 'shortcut'} onClick={() => setRecording(true)}>
      {recording ? <span>Press the new shortcut…</span> : <Keycaps shortcut={value} platform={platform} />}
    </button>
  );
}
