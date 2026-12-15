import { useSyncExternalStore } from 'react';
import { listen } from '@tauri-apps/api/event';
import { api, errorText } from './api';

/** Which piece of text is being read aloud from the window, if any. */
let current: string | null = null;
let error: string | null = null;
const subscribers = new Set<() => void>();

function set(next: string | null, nextError: string | null = null) {
  current = next;
  error = nextError;
  subscribers.forEach((notify) => notify());
}

void listen<boolean>('reading', ({ payload }) => {
  if (!payload) set(null, error);
});
void listen<string>('read-error', ({ payload }) => set(null, payload));

function subscribe(notify: () => void) {
  subscribers.add(notify);
  return () => subscribers.delete(notify);
}

export function useReading(): { playing: string | null; error: string | null } {
  const playing = useSyncExternalStore(subscribe, () => current);
  const lastError = useSyncExternalStore(subscribe, () => error);
  return { playing, error: lastError };
}

/** Reads the text aloud, or stops it when that same text is already playing. */
export async function toggleReading(id: string, text: string): Promise<void> {
  if (current === id) {
    await api.stopReading();
    set(null);
    return;
  }
  try {
    set(id);
    await api.readText(text);
  } catch (e) {
    set(null, errorText(e));
  }
}
