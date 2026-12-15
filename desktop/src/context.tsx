import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { listen } from '@tauri-apps/api/event';
import { api, type Settings, type View } from './api';

interface Ctx {
  view: View;
  save: (change: Partial<Settings>) => Promise<View>;
  setKey: (which: 'plotweaver' | 'model', value: string) => Promise<View>;
  refresh: () => Promise<void>;
}

const AppContext = createContext<Ctx | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [view, setView] = useState<View | null>(null);

  const refresh = useCallback(async () => setView(await api.view()), []);

  useEffect(() => {
    void refresh();
    const unlisten = listen('settings', () => void refresh());
    const onFocus = () => void refresh();
    window.addEventListener('focus', onFocus);
    return () => {
      void unlisten.then((stop) => stop());
      window.removeEventListener('focus', onFocus);
    };
  }, [refresh]);

  const save = useCallback(
    async (change: Partial<Settings>) => {
      const next = await api.saveSettings({ ...view!.settings, ...change });
      setView(next);
      return next;
    },
    [view],
  );

  const setKey = useCallback(async (which: 'plotweaver' | 'model', value: string) => {
    const next = await api.setKey(which, value);
    setView(next);
    return next;
  }, []);

  if (!view) return null;
  return <AppContext.Provider value={{ view, save, setKey, refresh }}>{children}</AppContext.Provider>;
}

export function useApp(): Ctx {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp outside AppProvider');
  return ctx;
}
