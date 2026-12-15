import { APICallError } from 'ai';
import { ConfigError } from './env';
import { PlotweaverError } from './plotweaver';

export function fail(status: number, error: string): Response {
  return Response.json({ error }, { status });
}

/** Turns an upstream failure into a message the apps can show, and logs the detail. */
export function failFrom(error: unknown): Response {
  if (error instanceof ConfigError) return fail(500, error.message);
  console.error('dictation failed:', error);
  const status =
    error instanceof PlotweaverError
      ? error.status
      : APICallError.isInstance(error)
        ? (error.statusCode ?? 500)
        : 500;
  if (status === 429 || status === 529) return fail(503, 'Busy right now. Try again in a moment.');
  return fail(502, 'Could not write that. Try again.');
}
