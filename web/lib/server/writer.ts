import { generateText, type LanguageModel } from 'ai';
import { languageLabel } from '@/lib/languages';
import prompts from '@/lib/prompts.json';

const MAX_OUTPUT_TOKENS = 2000;

export interface Writer {
  /** Cleans the speech up in the languages it was spoken in. */
  tidy(transcript: string, languages: string[], words: string[]): Promise<string>;
  /** Writes what the speaker meant in English, using Plotweaver's translation as a guide. */
  english(transcript: string, languages: string[], translation: string | null, words: string[]): Promise<string>;
}

function heardLine(languages: string[]): string {
  return `Languages heard: ${languages.length ? languages.map(languageLabel).join(', ') : 'not reported'}`;
}

function system(parts: string[], words: string[]): string {
  const clean = words.map((w) => w.trim()).filter(Boolean);
  return [...parts, ...(clean.length ? [`${prompts.spelling} ${clean.join(', ')}.`] : [])].join('\n\n');
}

/** The same prompts as the desktop app, so the demo writes the way the app does. */
export function createWriter(model: LanguageModel): Writer {
  async function write(systemPrompt: string, prompt: string): Promise<string> {
    const { text } = await generateText({ model, system: systemPrompt, prompt, maxOutputTokens: MAX_OUTPUT_TOKENS, maxRetries: 1 });
    return text.trim();
  }

  return {
    tidy(transcript, languages, words) {
      return write(system([prompts.rules, prompts.keepMix], words), `${heardLine(languages)}\n\n<speech>\n${transcript}\n</speech>`);
    },

    english(transcript, languages, translation, words) {
      const speech = `${heardLine(languages)}\n\n<speech>\n${transcript}\n</speech>`;
      const prompt = translation
        ? `${speech}\n\n<machine_translation>\n${translation}\n</machine_translation>\n\n${prompts.guide}`
        : speech;
      return write(system([prompts.rules, prompts.english], words), prompt);
    },
  };
}
