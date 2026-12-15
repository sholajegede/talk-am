import type { Language, WriteIn } from './engine/languages';
import { PLOTWEAVER_URL } from './engine/plotweaver';
import type { Snippet } from './engine/snippets';

export interface Settings {
  plotweaverKey: string;
  provider: string;
  modelKey: string;
  model: string;
  baseUrl: string;
  writeIn: WriteIn;
  readIn: Language;
  words: string[];
  snippets: Snippet[];
  /** Only changed by tests, to point at a fake Plotweaver. */
  plotweaverUrl: string;
}

export const DEFAULTS: Settings = {
  plotweaverKey: '',
  provider: 'none',
  modelKey: '',
  model: '',
  baseUrl: '',
  writeIn: 'spoken',
  readIn: 'yo',
  words: [],
  snippets: [],
  plotweaverUrl: PLOTWEAVER_URL,
};

/** Settings live in the extension's own storage. Only the extension's pages and worker read them; web pages cannot. */
export async function loadSettings(): Promise<Settings> {
  const stored = (await chrome.storage.local.get(null)) as Partial<Settings>;
  return { ...DEFAULTS, ...stored };
}

export async function saveSettings(changes: Partial<Settings>): Promise<void> {
  await chrome.storage.local.set(changes);
}

/** What the settings page may show: never the keys themselves. */
export interface PublicSettings extends Omit<Settings, 'plotweaverKey' | 'modelKey'> {
  hasPlotweaverKey: boolean;
  hasModelKey: boolean;
}

export function toPublic({ plotweaverKey, modelKey, ...rest }: Settings): PublicSettings {
  return { ...rest, hasPlotweaverKey: plotweaverKey.length > 0, hasModelKey: modelKey.length > 0 };
}
