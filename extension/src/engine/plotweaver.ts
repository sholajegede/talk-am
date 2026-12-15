import { TalkError, statusMessage } from './errors';
import type { Language } from './languages';

export const PLOTWEAVER_URL = 'https://api.plotweaver.app/v1';
const MAX_KEYTERMS = 20;
const TRANSLATION_CHUNK = 1500;
const SPEECH_CHUNK = 300;

export interface Transcript {
  text: string;
  /** The language most of the speech is in, as Plotweaver reports it. */
  main: string | null;
  /** Every language heard, in the order first heard. More than one means mixed speech. */
  languages: string[];
}

export interface Plotweaver {
  transcribe(audio: Blob, fileName: string, words: string[]): Promise<Transcript>;
  translate(text: string, source: Language, target: Language): Promise<string>;
  speak(text: string, language: Language): Promise<Blob>;
}

export function createPlotweaver(key: string, baseUrl = PLOTWEAVER_URL, fetchFn: typeof fetch = fetch): Plotweaver {
  async function call(path: string, init: RequestInit): Promise<Response> {
    let response: Response;
    try {
      response = await fetchFn(`${baseUrl}${path}`, { ...init, headers: { 'X-API-Key': key, ...init.headers } });
    } catch {
      throw new TalkError('Could not reach Plotweaver. Check your connection.');
    }
    if (!response.ok) throw new TalkError(`Plotweaver: ${statusMessage(response.status, await response.text())}`);
    return response;
  }

  async function translateChunk(text: string, source: Language, target: Language): Promise<string> {
    const response = await call('/translations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, source_language: source, target_language: target }),
    });
    const body = (await response.json()) as { translated_text?: string };
    if (!body.translated_text) throw new TalkError('Plotweaver: no translation returned.');
    return body.translated_text;
  }

  return {
    async transcribe(audio, fileName, words) {
      const form = new FormData();
      form.append('file', audio, fileName);
      form.append('response_format', 'json');
      form.append('format', 'smart');
      const terms = words
        .map((w) => w.trim())
        .filter(Boolean)
        .slice(0, MAX_KEYTERMS);
      if (terms.length) form.append('keyterms', JSON.stringify(terms));
      const response = await call('/transcriptions', { method: 'POST', body: form });
      const body = (await response.json()) as {
        text?: string;
        detected_language?: string | null;
        languages_detected?: string[] | null;
      };
      const languages = (body.languages_detected ?? []).filter((code) => typeof code === 'string');
      const main = body.detected_language ?? languages[0] ?? null;
      if (!languages.length && main) languages.push(main);
      return { text: (body.text ?? '').trim(), main, languages };
    },

    async translate(text, source, target) {
      if (source === target) return text;
      const parts = await Promise.all(chunks(text, TRANSLATION_CHUNK).map((c) => translateChunk(c, source, target)));
      return parts.join(' ');
    },

    async speak(text, language) {
      const response = await call('/speech', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, language, normalize: true }),
      });
      return response.blob();
    },
  };
}

/** Splits at sentence ends so each request gets whole sentences. */
export function chunks(text: string, max: number): string[] {
  const out: string[] = [];
  let current = '';
  for (const sentence of text.match(/[^.!?]+[.!?]*/g) ?? []) {
    if (current && current.length + sentence.length > max) {
      out.push(current.trim());
      current = '';
    }
    current += sentence;
  }
  if (current.trim()) out.push(current.trim());
  return out.filter(Boolean);
}

export { SPEECH_CHUNK };
