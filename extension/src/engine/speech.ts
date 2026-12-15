import { guessLanguage, type Language } from './languages';
import { chunks, SPEECH_CHUNK, type Plotweaver } from './plotweaver';

/** Up to this many characters are read aloud at once. */
export const READ_LIMIT = 2000;

/**
 * Reads text aloud in a language, translating it with Plotweaver first when it is written in
 * another one. Hands over one clip per sentence group as soon as each is ready, so playback
 * starts before the whole text is voiced.
 */
export async function readAloud(
  text: string,
  into: Language,
  plotweaver: Plotweaver,
  onClip: (clip: Blob) => void | Promise<void>,
  stopped: () => boolean = () => false,
): Promise<void> {
  const trimmed = [...text].slice(0, READ_LIMIT).join('');
  const source = guessLanguage(trimmed);
  const script = source === into ? trimmed : await plotweaver.translate(trimmed, source, into);
  for (const chunk of chunks(script, SPEECH_CHUNK)) {
    if (stopped()) return;
    await onClip(await plotweaver.speak(chunk, into));
  }
}
