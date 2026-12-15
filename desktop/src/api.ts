import { invoke } from '@tauri-apps/api/core';

export type Language = 'en' | 'pcm' | 'yo' | 'ha' | 'ig';
export type WriteIn = 'spoken' | Language;
export type Style = 'casual' | 'polished' | 'technical' | 'plain';

export interface Snippet {
  trigger: string;
  text: string;
}

export interface AppStyle {
  app: string;
  style: Style;
}

export type HoldKey = 'fn' | 'rightOption' | 'rightCommand' | 'rightControl' | 'rightAlt' | 'off';

/** The single keys that can be held to talk, as they are printed on each platform's keyboards. */
export const HOLD_KEYS: Record<'macos' | 'windows', { code: HoldKey; label: string }[]> = {
  macos: [
    { code: 'fn', label: 'Fn' },
    { code: 'rightOption', label: 'Right Option' },
    { code: 'rightCommand', label: 'Right Command' },
    { code: 'off', label: 'Off' },
  ],
  windows: [
    { code: 'rightControl', label: 'Right Ctrl' },
    { code: 'rightAlt', label: 'Right Alt' },
    { code: 'off', label: 'Off' },
  ],
};

export function holdKeyLabel(key: HoldKey, platform: string): string | null {
  if (key === 'off') return null;
  const all = [...HOLD_KEYS.macos, ...HOLD_KEYS.windows];
  return platform === 'linux' ? null : (all.find((k) => k.code === key)?.label ?? null);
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
  holdKey: HoldKey;
  dictateShortcut: string;
  commandShortcut: string;
  readShortcut: string;
  readIn: Language;
  liveWords: boolean;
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
  /** On a Mac, Fn also opens the emoji picker or switches input source. */
  globeKeyBusy: boolean;
  shortcutError: string | null;
  version: string;
}

export interface Entry {
  id: number;
  at: number;
  kind: 'dictation' | 'command' | 'snippet' | 'voicenote';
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

export type DocKind = 'journal' | 'draft' | 'notes' | 'letter';

export interface Doc {
  id: number;
  kind: DocKind;
  title: string;
  body: string;
  writeIn: WriteIn;
  created: number;
  updated: number;
}

export type WriteStatus = 'idle' | 'listening' | 'writing' | 'error';

/** What one dictation does to a document. */
export interface DocChange {
  title: string | null;
  insert: string;
  replace: { find: string; with: string }[];
}

export interface Status {
  state: 'idle' | 'listening' | 'writing' | 'reading' | 'error';
  mode: 'dictate' | 'command' | 'read';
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
  askPermission: (which: 'typing' | 'microphone' | 'keyboard') => invoke<void>('ask_permission', { which }),
  transcribeNote: (path: string) => invoke<Entry>('transcribe_note', { path }),
  readText: (text: string) => invoke<void>('read_text', { text }),
  stopReading: () => invoke<void>('stop_reading'),
  documents: () => invoke<Doc[]>('documents'),
  createDocument: (kind: DocKind, writeIn: WriteIn) => invoke<Doc>('create_document', { kind, writeIn }),
  saveDocument: (document: Doc) => invoke<Doc>('save_document', { document }),
  deleteDocument: (id: number) => invoke<void>('delete_document', { id }),
  setWriteTarget: (target: { id: number; kind: DocKind; writeIn: WriteIn } | null) =>
    invoke<void>('set_write_target', { target }),
  writeTalk: () => invoke<void>('write_talk'),
  exportDocument: (path: string, text: string) => invoke<void>('export_document', { path, text }),
};

export const LANGUAGES: { code: Language; label: string }[] = [
  { code: 'en', label: 'English' },
  { code: 'pcm', label: 'Pidgin' },
  { code: 'yo', label: 'Yorùbá' },
  { code: 'ha', label: 'Hausa' },
  { code: 'ig', label: 'Igbo' },
];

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
