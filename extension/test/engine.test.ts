import { describe, expect, it } from 'vitest';
import { TalkError } from '../src/engine/errors';
import { createModel, listModels } from '../src/engine/model';
import { command, dictate } from '../src/engine/pipeline';
import { createPlotweaver, type Plotweaver, type Transcript } from '../src/engine/plotweaver';
import { readAloud } from '../src/engine/speech';
import { styleForSite } from '../src/engine/styles';
import { encodeWav } from '../src/engine/wav';

const audio = new Blob([new Uint8Array(8)], { type: 'audio/wav' });

function fakePlotweaver(heard: Transcript) {
  const translations: string[] = [];
  const spoken: string[] = [];
  const plotweaver: Plotweaver = {
    transcribe: async () => heard,
    translate: async (text, source, target) => {
      translations.push(`${source}>${target}:${text}`);
      return `[${target}] ${text}`;
    },
    speak: async (text) => {
      spoken.push(text);
      return new Blob([text]);
    },
  };
  return { plotweaver, translations, spoken };
}

function fakeModel(reply = 'clean text') {
  const calls: { system: string; prompt: string }[] = [];
  return {
    calls,
    model: {
      none: false,
      complete: async (system: string, prompt: string) => {
        calls.push({ system, prompt });
        return reply;
      },
    },
  };
}

const mixed: Transcript = { text: 'abeg send am, ẹ jọ̀ọ́', main: 'pcm', languages: ['pcm', 'yo'] };
const base = { audio, words: ['Adaeze'], snippets: [], style: 'plain' as const };

describe('dictate', () => {
  it('keeps the mix and tells the model what it heard', async () => {
    const { plotweaver, translations } = fakePlotweaver(mixed);
    const { model, calls } = fakeModel();
    const result = await dictate({ ...base, writeIn: 'spoken' }, plotweaver, model);
    expect(result.text).toBe('clean text');
    expect(translations).toEqual([]);
    expect(calls[0]!.prompt).toContain('Languages heard: Pidgin, Yorùbá');
    expect(calls[0]!.system).toContain('Do not translate any part of it.');
    expect(calls[0]!.system).toContain('Adaeze');
  });

  it('writes English with Plotweaver’s translation as a guide', async () => {
    const { plotweaver, translations } = fakePlotweaver(mixed);
    const { model, calls } = fakeModel();
    await dictate({ ...base, writeIn: 'en' }, plotweaver, model);
    expect(translations).toEqual(['pcm>en:abeg send am, ẹ jọ̀ọ́']);
    expect(calls[0]!.prompt).toContain('<machine_translation>');
  });

  it('writes a Nigerian language by translating clean English', async () => {
    const { plotweaver, translations } = fakePlotweaver(mixed);
    const { model } = fakeModel('Please send it');
    const result = await dictate({ ...base, writeIn: 'ha' }, plotweaver, model);
    expect(translations.at(-1)).toBe('en>ha:Please send it');
    expect(result.text).toBe('[ha] Please send it');
  });

  it('types a snippet without the model', async () => {
    const { plotweaver } = fakePlotweaver({ text: 'My account details.', main: 'en', languages: ['en'] });
    const { model, calls } = fakeModel();
    const snippets = [{ trigger: 'my account details', text: 'GTBank 0123' }];
    const result = await dictate({ ...base, snippets, writeIn: 'spoken' }, plotweaver, model);
    expect(result.text).toBe('GTBank 0123');
    expect(calls).toHaveLength(0);
  });

  it('uses the words as heard when there is no model', async () => {
    const { plotweaver } = fakePlotweaver(mixed);
    const result = await dictate(
      { ...base, writeIn: 'spoken' },
      plotweaver,
      createModel({ provider: 'none', key: '', model: '', baseUrl: '' }),
    );
    expect(result.text).toBe(mixed.text);
  });

  it('says so when nothing was heard', async () => {
    const { plotweaver } = fakePlotweaver({ text: '', main: null, languages: [] });
    await expect(dictate({ ...base, writeIn: 'spoken' }, plotweaver, fakeModel().model)).rejects.toBeInstanceOf(
      TalkError,
    );
  });
});

describe('command', () => {
  it('sends Nigerian-language translations to Plotweaver', async () => {
    const { plotweaver, translations } = fakePlotweaver({
      text: 'translate this to Yorùbá',
      main: 'en',
      languages: ['en'],
    });
    const { model } = fakeModel('{"translate_from":"en","translate_to":"yo","text":"See you tomorrow"}');
    const result = await command(audio, 'See you tomorrow', [], plotweaver, model);
    expect(translations).toEqual(['en>yo:See you tomorrow']);
    expect(result.text).toBe('[yo] See you tomorrow');
  });

  it('needs a model', async () => {
    const { plotweaver } = fakePlotweaver(mixed);
    const none = createModel({ provider: 'none', key: '', model: '', baseUrl: '' });
    await expect(command(audio, '', [], plotweaver, none)).rejects.toThrow('needs a model');
  });
});

describe('read aloud', () => {
  it('translates English into the voice language, then speaks it', async () => {
    const { plotweaver, translations, spoken } = fakePlotweaver(mixed);
    const clips: Blob[] = [];
    await readAloud('See you tomorrow.', 'yo', plotweaver, (clip) => void clips.push(clip));
    expect(translations).toEqual(['en>yo:See you tomorrow.']);
    expect(spoken).toEqual(['[yo] See you tomorrow.']);
    expect(clips).toHaveLength(1);
  });
});

describe('providers', () => {
  it('calls Anthropic with the headers it needs from an extension', async () => {
    let seen: RequestInit | undefined;
    const fetchFn = (async (_url: string, init: RequestInit) => {
      seen = init;
      return new Response(JSON.stringify({ content: [{ type: 'text', text: ' done ' }] }));
    }) as unknown as typeof fetch;
    const model = createModel({ provider: 'anthropic', key: 'k', model: '', baseUrl: '' }, fetchFn);
    expect(await model.complete('s', 'p')).toBe('done');
    const headers = seen!.headers as Record<string, string>;
    expect(headers['anthropic-dangerous-direct-browser-access']).toBe('true');
    expect(JSON.parse(String(seen!.body)).model).toBe('claude-haiku-5-5');
  });

  it('explains a rejected key', async () => {
    const fetchFn = (async () =>
      new Response('{"error":{"message":"bad"}}', { status: 401 })) as unknown as typeof fetch;
    const model = createModel({ provider: 'openrouter', key: 'k', model: 'm', baseUrl: '' }, fetchFn);
    await expect(model.complete('s', 'p')).rejects.toThrow('OpenRouter: your key was not accepted');
  });

  it('lists models', async () => {
    const fetchFn = (async () => new Response('{"data":[{"id":"b"},{"id":"a"}]}')) as unknown as typeof fetch;
    expect(await listModels({ provider: 'groq', key: 'k', model: '', baseUrl: '' }, fetchFn)).toEqual(['a', 'b']);
  });

  it('reads every language Plotweaver heard', async () => {
    let form: FormData | undefined;
    const fetchFn = (async (_url: string, init: RequestInit) => {
      form = init.body as FormData;
      return new Response(
        JSON.stringify({ text: ' abeg ', detected_language: 'pcm', languages_detected: ['pcm', 'yo'] }),
      );
    }) as unknown as typeof fetch;
    const heard = await createPlotweaver('k', 'https://pw.test/v1', fetchFn).transcribe(audio, 'speech.wav', [
      'Ikeja',
      ' ',
    ]);
    expect(heard).toEqual({ text: 'abeg', main: 'pcm', languages: ['pcm', 'yo'] });
    expect(form!.get('keyterms')).toBe('["Ikeja"]');
  });
});

describe('styles', () => {
  it('picks a style from the site', () => {
    expect(styleForSite('web.whatsapp.com')).toBe('casual');
    expect(styleForSite('mail.google.com')).toBe('polished');
    expect(styleForSite('github.com')).toBe('technical');
    expect(styleForSite('www.linkedin.com', '/messaging/thread/1')).toBe('casual');
    expect(styleForSite('example.com')).toBe('plain');
  });
});

describe('wav', () => {
  it('writes a 16 kHz mono header', () => {
    const bytes = encodeWav(new Float32Array(16000), 16000);
    const view = new DataView(bytes.buffer);
    expect(new TextDecoder().decode(bytes.slice(0, 4))).toBe('RIFF');
    expect(view.getUint32(24, true)).toBe(16000);
    expect(bytes.length).toBe(44 + 32000);
  });
});

describe('spacing', () => {
  it('adds a space only when the words would run together', async () => {
    const { spaced } = await import('../src/write');
    expect(spaced('o', 'abeg')).toBe(' abeg');
    expect(spaced(' ', 'abeg')).toBe('abeg');
    expect(spaced('', 'abeg')).toBe('abeg');
    expect(spaced('(', 'abeg')).toBe('abeg');
    expect(spaced('o', ', abeg')).toBe(', abeg');
  });
});
