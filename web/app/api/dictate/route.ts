import { isWriteIn } from '@/lib/languages';
import { dictate, NothingHeard } from '@/lib/server/dictate';
import { fail, failFrom } from '@/lib/server/http';
import { refuse } from '@/lib/server/limits';
import { plotweaver, writer } from '@/lib/server/models';

export const runtime = 'nodejs';
export const maxDuration = 60;

/** About 30 seconds of 16 kHz mono WAV, the demo's limit. */
const MAX_AUDIO_BYTES = 1_100_000;

export async function POST(request: Request): Promise<Response> {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return fail(400, 'Send the recording as multipart form data.');
  }

  const audio = form.get('audio');
  if (!(audio instanceof Blob) || audio.size === 0) return fail(400, 'No recording sent.');
  if (audio.size > MAX_AUDIO_BYTES) return fail(413, 'The demo takes up to 30 seconds. The app takes two minutes.');

  const writeIn = form.get('write_in') ?? 'spoken';
  if (!isWriteIn(writeIn)) return fail(400, 'write_in must be spoken, en, pcm, yo, ha or ig.');

  const refused = await refuse(request);
  if (refused) return fail(429, refused);

  try {
    const result = await dictate({ audio: new Uint8Array(await audio.arrayBuffer()), writeIn, words: [] }, plotweaver(), writer());
    return Response.json(result);
  } catch (error) {
    if (error instanceof NothingHeard) return fail(422, 'Nothing heard. Hold the bar and talk.');
    return failFrom(error);
  }
}
