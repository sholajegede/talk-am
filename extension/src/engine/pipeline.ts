import { NOTHING_HEARD, TalkError } from './errors';
import { isLanguage, languageLabel, type Language, type WriteIn } from './languages';
import type { Model } from './model';
import type { Plotweaver, Transcript } from './plotweaver';
import prompts from './prompts';
import { matchSnippet, type Snippet } from './snippets';
import { styleInstruction, type Style } from './styles';

export interface DictationInput {
  audio: Blob;
  writeIn: WriteIn;
  words: string[];
  snippets: Snippet[];
  style: Style;
}

export interface Dictation {
  text: string;
  heard: string;
  languages: string[];
}

function heardLine(languages: string[]): string {
  return `Languages heard: ${languages.length ? languages.map(languageLabel).join(', ') : 'not reported'}`;
}

function system(parts: (string | null)[], words: string[]): string {
  const clean = words.map((w) => w.trim()).filter(Boolean);
  const out = parts.filter((p): p is string => Boolean(p));
  if (clean.length) out.push(`${prompts.spelling} ${clean.join(', ')}.`);
  return out.join('\n\n');
}

async function listen(plotweaver: Plotweaver, audio: Blob, words: string[]): Promise<Transcript> {
  const heard = await plotweaver.transcribe(audio, 'speech.wav', words);
  if (!heard.text) throw new TalkError(NOTHING_HEARD);
  return heard;
}

/**
 * Plotweaver hears the speech, mixed languages and all, and the model writes what was meant.
 * For another language, Plotweaver translates: into English as a guide for the model, and from
 * clean English into the Nigerian language asked for.
 */
export async function dictate(input: DictationInput, plotweaver: Plotweaver, model: Model): Promise<Dictation> {
  const heard = await listen(plotweaver, input.audio, input.words);
  const done = (text: string): Dictation => ({ text, heard: heard.text, languages: heard.languages });

  const snippet = matchSnippet(heard.text, input.snippets);
  if (snippet) return done(snippet.text);

  const style = styleInstruction(input.style);
  const speech = `${heardLine(heard.languages)}\n\n<speech>\n${heard.text}\n</speech>`;
  const only = heard.languages.length === 1 ? heard.languages[0] : undefined;

  const tidy = () =>
    model.none
      ? Promise.resolve(heard.text)
      : model.complete(system([prompts.rules, prompts.keepMix, style], input.words), speech);

  const english = async () => {
    if (only === 'en') return tidy();
    const main = isLanguage(heard.main) && heard.main !== 'en' ? heard.main : null;
    const translation = main ? await plotweaver.translate(heard.text, main, 'en').catch(() => null) : null;
    if (model.none) return translation ?? heard.text;
    const prompt = translation
      ? `${speech}\n\n<machine_translation>\n${translation}\n</machine_translation>\n\n${prompts.guide}`
      : speech;
    return model.complete(system([prompts.rules, prompts.english, style], input.words), prompt);
  };

  const target = input.writeIn;
  if (target === 'spoken' || only === target) return done(await tidy());
  if (target === 'en') return done(await english());
  return done(await plotweaver.translate(await english(), 'en', target));
}

interface CommandReply {
  translate_from?: string | null;
  translate_to?: string | null;
  text?: string | null;
}

function parseReply(reply: string): CommandReply | null {
  const start = reply.indexOf('{');
  const end = reply.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(reply.slice(start, end + 1)) as CommandReply;
  } catch {
    return null;
  }
}

/** Applies a spoken instruction to the selected text, or writes what it asks for. Nigerian-language translations go to Plotweaver. */
export async function command(
  audio: Blob,
  selection: string,
  words: string[],
  plotweaver: Plotweaver,
  model: Model,
): Promise<Dictation> {
  if (model.none) throw new TalkError('Command mode needs a model. Choose one in Talk Am settings.');
  const heard = await listen(plotweaver, audio, words);
  const selected = selection.trim() ? selection : null;
  const prompt = selected
    ? `Instruction: ${heard.text}\n\n<selected_text>\n${selected}\n</selected_text>`
    : `Instruction: ${heard.text}\n\nNothing is selected.`;
  const reply = await model.complete(system([prompts.command], words), prompt);
  const parsed = parseReply(reply);

  let text = reply;
  if (parsed?.translate_to && selected && isLanguage(parsed.translate_to)) {
    const source: Language = isLanguage(parsed.translate_from) ? parsed.translate_from : 'en';
    text = await plotweaver.translate(selected, source, parsed.translate_to);
  } else if (parsed?.text?.trim()) {
    text = parsed.text.trim();
  }
  return { text, heard: heard.text, languages: heard.languages };
}
