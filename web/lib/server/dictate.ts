import { isLanguage, type Language, type WriteIn } from '@/lib/languages';
import type { Plotweaver } from './plotweaver';
import type { Writer } from './writer';

export interface Dictation {
  text: string;
  heard: string;
  languages: string[];
  writeIn: WriteIn;
  seconds: number | null;
}

export class NothingHeard extends Error {
  constructor() {
    super('No speech heard.');
    this.name = 'NothingHeard';
  }
}

/**
 * Plotweaver hears the speech, mixed languages and all. Claude turns it into clean text.
 * When the reader needs another language, Plotweaver translates: into English as a guide for
 * Claude, and from clean English into the Nigerian language asked for.
 */
export async function dictate(
  input: { audio: Uint8Array; writeIn: WriteIn; words: string[] },
  plotweaver: Plotweaver,
  writer: Writer,
): Promise<Dictation> {
  const heard = await plotweaver.listen(input.audio, input.words);
  if (!heard.text) throw new NothingHeard();

  const { writeIn, words } = input;
  const only = heard.languages.length === 1 ? heard.languages[0] : null;

  const english = async (): Promise<string> => {
    if (only === 'en') return writer.tidy(heard.text, heard.languages, words);
    const main = isLanguage(heard.main) && heard.main !== 'en' ? heard.main : null;
    const translation = main
      ? await plotweaver.translate(heard.text, main, 'en').catch(() => null)
      : null;
    return writer.english(heard.text, heard.languages, translation, words);
  };

  let text: string;
  if (writeIn === 'spoken' || only === writeIn) {
    text = await writer.tidy(heard.text, heard.languages, words);
  } else if (writeIn === 'en') {
    text = await english();
  } else {
    text = await plotweaver.translate(await english(), 'en', writeIn satisfies Language);
  }

  return { text, heard: heard.text, languages: heard.languages, writeIn, seconds: heard.seconds };
}
