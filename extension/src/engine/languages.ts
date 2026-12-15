export const LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'pcm', label: 'Pidgin' },
  { code: 'yo', label: 'Yorùbá' },
  { code: 'ha', label: 'Hausa' },
  { code: 'ig', label: 'Igbo' },
] as const;

export type Language = (typeof LANGUAGES)[number]['code'];

/** `spoken` keeps whatever mix the person spoke; a language code writes everything in it. */
export type WriteIn = 'spoken' | Language;

export const WRITE_IN: { code: WriteIn; label: string }[] = [{ code: 'spoken', label: 'As I spoke' }, ...LANGUAGES];

const CODES = new Set<string>(LANGUAGES.map((l) => l.code));

export function isLanguage(value: unknown): value is Language {
  return typeof value === 'string' && CODES.has(value);
}

export function languageLabel(code: string): string {
  return LANGUAGES.find((l) => l.code === code)?.label ?? code;
}

/**
 * Guesses the language of written text from letters only some languages use. Text with none of
 * them is treated as English; Pidgin is written with English letters and reads fine as it.
 */
export function guessLanguage(text: string): Language {
  const has = (letters: string) => [...text.toLowerCase()].some((c) => letters.includes(c));
  if (has('ɓɗƙƴ')) return 'ha';
  if (has('ịụṅ')) return 'ig';
  if (has('ẹọṣ')) return 'yo';
  return 'en';
}
