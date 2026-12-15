/** Every message is written to be shown to the person as it is. */
export class TalkError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TalkError';
  }
}

export const NOTHING_HEARD = 'Nothing heard. Hold the shortcut and talk.';
export const NO_PLOTWEAVER_KEY = 'Add your Plotweaver key in Talk Am settings.';

export function statusMessage(status: number, body: string): string {
  if (status === 401 || status === 403) return 'your key was not accepted. Check it in Talk Am settings.';
  if (status === 429) return 'too many requests right now. Try again in a moment.';
  try {
    const value = JSON.parse(body) as Record<string, unknown>;
    const error = value.error;
    const detail =
      (typeof error === 'object' && error && typeof (error as { message?: unknown }).message === 'string'
        ? (error as { message: string }).message
        : undefined) ??
      (typeof error === 'string' ? error : undefined) ??
      (typeof value.message === 'string' ? value.message : undefined) ??
      (typeof value.detail === 'string' ? value.detail : undefined);
    if (detail) return detail;
  } catch {
    // Not JSON; fall through to the status.
  }
  return `request failed (${status})`;
}

export function messageOf(error: unknown): string {
  if (error instanceof TalkError) return error.message;
  return 'Something went wrong. Try again.';
}
