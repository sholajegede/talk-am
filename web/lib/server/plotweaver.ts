import { transcribe } from 'ai';
import { createPlotweaver } from 'plotweaver-ai-provider';
import type { Language } from '@/lib/languages';

const BASE_URL = 'https://api.plotweaver.app/v1';
const TRANSLATION_CHUNK = 1500;
const PARALLEL = 4;
const MAX_KEYTERMS = 20;

export class PlotweaverError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'PlotweaverError';
  }
}

export interface Heard {
  text: string;
  /** The language most of the speech is in, as Plotweaver reports it. */
  main: string | null;
  /** Every language heard, in the order first heard. More than one means mixed speech. */
  languages: string[];
  seconds: number | null;
}

export interface Plotweaver {
  listen(audio: Uint8Array, words: string[]): Promise<Heard>;
  translate(text: string, source: Language, target: Language): Promise<string>;
}

export function createPlotweaverClient(apiKey: string, fetchFn: typeof fetch = fetch): Plotweaver {
  const provider = createPlotweaver({ apiKey, fetch: fetchFn });

  async function translateChunk(
    text: string,
    source: Language,
    target: Language,
    attempt = 0,
  ): Promise<string> {
    const response = await fetchFn(`${BASE_URL}/translations`, {
      method: 'POST',
      headers: { 'X-API-Key': apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, source_language: source, target_language: target }),
    });
    if (response.status === 429 && attempt === 0) {
      const wait = Math.min(Number(response.headers.get('retry-after')) || 2, 5);
      await new Promise((resolve) => setTimeout(resolve, wait * 1000));
      return translateChunk(text, source, target, 1);
    }
    if (!response.ok) {
      throw new PlotweaverError(`Translation failed (${response.status})`, response.status);
    }
    const body = (await response.json()) as { translated_text?: string };
    if (!body.translated_text) throw new PlotweaverError('No translation returned', 502);
    return body.translated_text;
  }

  return {
    async listen(audio, words) {
      const result = await transcribe({
        model: provider.transcription(),
        audio,
        providerOptions: {
          plotweaver: {
            format: 'smart',
            ...(words.length ? { keyterms: words.slice(0, MAX_KEYTERMS) } : {}),
          },
        },
        maxRetries: 1,
      });
      const detected = result.providerMetadata?.plotweaver?.languagesDetected;
      const languages = Array.isArray(detected)
        ? detected.filter((code): code is string => typeof code === 'string')
        : [];
      const main = result.language ?? languages[0] ?? null;
      return {
        text: result.text.trim(),
        main,
        languages: languages.length ? languages : main ? [main] : [],
        seconds: result.durationInSeconds ?? null,
      };
    },

    async translate(text, source, target) {
      if (source === target) return text;
      const parts = await inParallel(chunks(text, TRANSLATION_CHUNK), (chunk) =>
        translateChunk(chunk, source, target),
      );
      return parts.join(' ');
    },
  };
}

export async function inParallel<T, R>(
  items: T[],
  work: (item: T) => Promise<R>,
  limit = PARALLEL,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await work(items[index]!);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

/** Splits at sentence ends so each translation request gets whole sentences. */
export function chunks(text: string, max: number): string[] {
  const sentences = text.match(/[^.!?]+[.!?]+["')\]]*\s*|[^.!?]+$/g) ?? [text];
  const out: string[] = [];
  let current = '';
  for (const sentence of sentences) {
    if (current && current.length + sentence.length > max) {
      out.push(current.trim());
      current = '';
    }
    if (sentence.length > max) {
      for (let i = 0; i < sentence.length; i += max) out.push(sentence.slice(i, i + max).trim());
      continue;
    }
    current += sentence;
  }
  if (current.trim()) out.push(current.trim());
  return out;
}
