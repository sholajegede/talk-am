import { api } from '@/convex/_generated/api';
import { isWriteIn } from '@/lib/languages';
import { dictate, NothingHeard } from '@/lib/server/dictate';
import { fail, failFrom } from '@/lib/server/http';
import { refuse } from '@/lib/server/limits';
import { convex, geo, ingestSecret, isBot, parseUserAgent } from '@/lib/server/analytics';
import { plotweaver, writer } from '@/lib/server/models';

export const runtime = 'nodejs';
export const maxDuration = 60;

/** About 30 seconds of 16 kHz mono WAV, the demo's limit. */
const MAX_AUDIO_BYTES = 1_100_000;

type Try = {
  writeIn: string;
  outcome: 'written' | 'nothing-heard' | 'too-long' | 'limited' | 'failed';
  languages?: string[];
  heard?: string;
  text?: string;
  seconds?: number;
  error?: string;
};

const field = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === 'string' && value ? value.slice(0, 64) : undefined;
};

/** Every demo try goes in the admin log, whether it worked or not. Logging never blocks the answer. */
async function log(request: Request, form: FormData, started: number, attempt: Try) {
  const client = convex();
  const secret = ingestSecret();
  const ua = request.headers.get('user-agent') ?? '';
  if (!client || !secret || isBot(ua)) return;
  try {
    await client.mutation(api.analytics.recordDemo, {
      secret,
      visitorId: field(form, 'visitor_id'),
      sessionId: field(form, 'session_id'),
      ...attempt,
      seconds: attempt.seconds ?? undefined,
      tookMs: Date.now() - started,
      ...geo(request),
      ...parseUserAgent(ua),
    });
  } catch (error) {
    console.error('Demo log failed', error);
  }
}

export async function POST(request: Request): Promise<Response> {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return fail(400, 'Send the recording as multipart form data.');
  }

  const started = Date.now();
  const writeInRaw = form.get('write_in') ?? 'spoken';
  const asked = typeof writeInRaw === 'string' ? writeInRaw.slice(0, 10) : 'spoken';

  const audio = form.get('audio');
  if (!(audio instanceof Blob) || audio.size === 0) return fail(400, 'No recording sent.');
  if (audio.size > MAX_AUDIO_BYTES) {
    await log(request, form, started, { writeIn: asked, outcome: 'too-long' });
    return fail(413, 'The demo takes up to 30 seconds. The app takes two minutes.');
  }

  const writeIn = writeInRaw;
  if (!isWriteIn(writeIn)) return fail(400, 'write_in must be spoken, en, pcm, yo, ha or ig.');

  const refused = await refuse(request);
  if (refused) {
    await log(request, form, started, { writeIn, outcome: 'limited' });
    return fail(429, refused);
  }

  try {
    const result = await dictate({ audio: new Uint8Array(await audio.arrayBuffer()), writeIn, words: [] }, plotweaver(), writer());
    await log(request, form, started, {
      writeIn,
      outcome: 'written',
      languages: result.languages,
      heard: result.heard,
      text: result.text,
      seconds: result.seconds ?? undefined,
    });
    return Response.json(result);
  } catch (error) {
    if (error instanceof NothingHeard) {
      await log(request, form, started, { writeIn, outcome: 'nothing-heard' });
      return fail(422, 'Nothing heard. Hold the bar and talk.');
    }
    await log(request, form, started, {
      writeIn,
      outcome: 'failed',
      error: error instanceof Error ? error.message : String(error),
    });
    return failFrom(error);
  }
}
