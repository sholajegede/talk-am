import { invoke } from '@tauri-apps/api/core';

export type WriteIn = 'spoken' | 'en' | 'pcm' | 'yo' | 'ha' | 'ig';
export type Style = 'casual' | 'polished' | 'technical' | 'plain';

export interface Snippet {
  trigger: string;
  text: string;
}

export interface AppStyle {
  app: string;
  style: Style;
}

export interface Settings {
  onboarded: boolean;
  provider: string;
  model: string;
  baseUrl: string;
  writeIn: WriteIn;
  words: string[];
  snippets: Snippet[];
  appStyles: AppStyle[];
  stylesByApp: boolean;
  dictateShortcut: string;
  commandShortcut: string;
  sounds: boolean;
}

export interface Provider {
  id: string;
  name: string;
  baseUrl: string;
  defaultModel: string | null;
  needsKey: boolean;
  keyUrl: string | null;
}

export interface View {
  settings: Settings;
  hasPlotweaverKey: boolean;
  hasModelKey: boolean;
  providers: Provider[];
  platform: 'macos' | 'windows' | 'linux';
  canType: boolean;
  shortcutError: string | null;
  version: string;
}

export interface Entry {
  id: number;
  at: number;
  kind: 'dictation' | 'command' | 'snippet';
  text: string;
  heard: string;
  languages: string[];
  app: string | null;
  words: number;
  seconds: number;
}

export interface Stats {
  words: number;
  dictations: number;
  minutesSaved: number;
  wordsPerMinute: number;
  last14Days: number[];
  languages: [string, number][];
}

export interface Status {
  state: 'idle' | 'listening' | 'writing' | 'error';
  mode: 'dictate' | 'command';
  handsFree: boolean;
  message: string | null;
}

export const api = {
  view: () => invoke<View>('get_view'),
  saveSettings: (settings: Settings) => invoke<View>('save_settings', { settings }),
  setKey: (which: 'plotweaver' | 'model', value: string) => invoke<View>('set_key', { which, value }),
  models: () => invoke<string[]>('models'),
  history: (query: string) => invoke<Entry[]>('history', { query }),
  stats: () => invoke<Stats>('stats'),
  deleteEntry: (id: number) => invoke<void>('delete_entry', { id }),
  clearHistory: () => invoke<void>('clear_history'),
  copy: (text: string) => invoke<void>('copy_text', { text }),
  askPermission: (which: 'typing' | 'microphone') => invoke<void>('ask_permission', { which }),
};

export const LANGUAGE_LABELS: Record<string, string> = {
  en: 'English',
  pcm: 'Pidgin',
  yo: 'Yorùbá',
  ha: 'Hausa',
  ig: 'Igbo',
};

export const WRITE_IN: { code: WriteIn; label: string }[] = [
  { code: 'spoken', label: 'As I spoke' },
  { code: 'en', label: 'English' },
  { code: 'pcm', label: 'Pidgin' },
  { code: 'yo', label: 'Yorùbá' },
  { code: 'ha', label: 'Hausa' },
  { code: 'ig', label: 'Igbo' },
];

export function languageList(codes: string[]): string {
  const labels = codes.map((c) => LANGUAGE_LABELS[c] ?? c);
  if (labels.length <= 1) return labels.join('');
  return `${labels.slice(0, -1).join(', ')} and ${labels.at(-1)}`;
}

/** Nigerian-language text needs a font with ẹ and ọ, so it gets a lang attribute. */
export function langOf(codes: string[]): string | undefined {
  return codes.find((c) => c !== 'en') ?? codes[0];
}

export function errorText(error: unknown): string {
  return typeof error === 'string' ? error : error instanceof Error ? error.message : 'Something went wrong.';
}
