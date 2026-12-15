export type Mode = 'dictate' | 'command';

export type PillState =
  | { state: 'idle' }
  | { state: 'listening'; mode: Mode }
  | { state: 'writing' }
  | { state: 'reading'; language: string }
  | { state: 'error'; message: string };

/** From a page to the worker. */
export type PageMessage =
  | { type: 'start'; mode: Mode; selection: string; host: string; path: string }
  | { type: 'stop' }
  | { type: 'cancel' }
  | { type: 'read'; text: string };

/** From the worker to a page. */
export type WorkerMessage =
  { type: 'pill'; pill: PillState } | { type: 'level'; value: number } | { type: 'write'; text: string };

/** Between the worker and the offscreen document, which owns the microphone and the speaker. */
export type OffscreenRequest =
  | { type: 'record' }
  | { type: 'finish' }
  | { type: 'discard' }
  | { type: 'play'; clip: string }
  | { type: 'played-all' }
  | { type: 'silence' };

export type OffscreenMessage = OffscreenRequest & { target: 'offscreen' };

export type OffscreenEvent = { type: 'level'; value: number } | { type: 'done-playing' };

export interface Recording {
  ok: true;
  audio: string;
  seconds: number;
}

export interface Failure {
  ok: false;
  message: string;
  permission?: boolean;
}

export const MAX_SECONDS = 120;
