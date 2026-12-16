import type { WriteIn } from '@/lib/languages';
import { trackingIds } from './analytics';

export interface Dictation {
  text: string;
  heard: string;
  languages: string[];
  writeIn: WriteIn;
  seconds: number | null;
}

export class DictateError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'DictateError';
  }
}

export async function sendDictation(wav: Uint8Array, writeIn: WriteIn): Promise<Dictation> {
  const form = new FormData();
  form.append('audio', new Blob([wav as BlobPart], { type: 'audio/wav' }), 'speech.wav');
  form.append('write_in', writeIn);
  const ids = trackingIds();
  if (ids) {
    form.append('visitor_id', ids.visitorId);
    form.append('session_id', ids.sessionId);
  }
  const response = await fetch('/api/dictate', { method: 'POST', body: form });
  const body = (await response.json().catch(() => ({}))) as Partial<Dictation> & { error?: string };
  if (!response.ok) throw new DictateError(body.error ?? 'Could not write that. Try again.', response.status);
  return body as Dictation;
}
