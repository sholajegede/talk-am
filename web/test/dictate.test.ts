import { describe, expect, it, vi } from 'vitest';
import { dictate, NothingHeard } from '@/lib/server/dictate';
import type { Heard, Plotweaver } from '@/lib/server/plotweaver';
import type { Writer } from '@/lib/server/writer';

const audio = new Uint8Array([1, 2, 3]);

function fakes(heard: Heard) {
  const plotweaver = {
    listen: vi.fn(async () => heard),
    translate: vi.fn(async (text: string, source: string, target: string) => `[${source}>${target}] ${text}`),
  } satisfies Plotweaver;
  const writer = {
    tidy: vi.fn(async (text: string) => `tidy(${text})`),
    english: vi.fn(async (text: string, _l: string[], translation: string | null) => `english(${text}|${translation})`),
  } satisfies Writer;
  return { plotweaver, writer };
}

const mixed: Heard = { text: 'Ẹ jọ̀ọ́ send the invoice abeg', main: 'yo', languages: ['yo', 'en', 'pcm'], seconds: 3 };

describe('dictate', () => {
  it('keeps the mix when writing as spoken', async () => {
    const { plotweaver, writer } = fakes(mixed);
    const result = await dictate({ audio, writeIn: 'spoken', words: ['Adaeze'] }, plotweaver, writer);
    expect(result.text).toBe('tidy(Ẹ jọ̀ọ́ send the invoice abeg)');
    expect(result.languages).toEqual(['yo', 'en', 'pcm']);
    expect(plotweaver.listen).toHaveBeenCalledWith(audio, ['Adaeze']);
    expect(plotweaver.translate).not.toHaveBeenCalled();
  });

  it('writes English with Plotweaver translation as a guide', async () => {
    const { plotweaver, writer } = fakes(mixed);
    const result = await dictate({ audio, writeIn: 'en', words: [] }, plotweaver, writer);
    expect(plotweaver.translate).toHaveBeenCalledWith(mixed.text, 'yo', 'en');
    expect(result.text).toBe(`english(${mixed.text}|[yo>en] ${mixed.text})`);
  });

  it('still writes English when the guide translation fails', async () => {
    const { plotweaver, writer } = fakes(mixed);
    plotweaver.translate.mockRejectedValueOnce(new Error('down'));
    const result = await dictate({ audio, writeIn: 'en', words: [] }, plotweaver, writer);
    expect(result.text).toBe(`english(${mixed.text}|null)`);
  });

  it('only tidies English that was spoken in English', async () => {
    const { plotweaver, writer } = fakes({ text: 'send it', main: 'en', languages: ['en'], seconds: 1 });
    const result = await dictate({ audio, writeIn: 'en', words: [] }, plotweaver, writer);
    expect(result.text).toBe('tidy(send it)');
    expect(writer.english).not.toHaveBeenCalled();
  });

  it('goes through clean English to reach another Nigerian language', async () => {
    const { plotweaver, writer } = fakes(mixed);
    const result = await dictate({ audio, writeIn: 'ha', words: [] }, plotweaver, writer);
    expect(plotweaver.translate).toHaveBeenLastCalledWith(expect.stringMatching(/^english/), 'en', 'ha');
    expect(result.text.startsWith('[en>ha] english(')).toBe(true);
  });

  it('only tidies speech already in the language asked for', async () => {
    const { plotweaver, writer } = fakes({ text: 'Mo ti dé', main: 'yo', languages: ['yo'], seconds: 1 });
    const result = await dictate({ audio, writeIn: 'yo', words: [] }, plotweaver, writer);
    expect(result.text).toBe('tidy(Mo ti dé)');
  });

  it('skips the guide when the main language is not one Plotweaver translates', async () => {
    const { plotweaver, writer } = fakes({ text: 'habari', main: 'sw', languages: ['sw', 'en'], seconds: 1 });
    await dictate({ audio, writeIn: 'en', words: [] }, plotweaver, writer);
    expect(plotweaver.translate).not.toHaveBeenCalled();
    expect(writer.english).toHaveBeenCalledWith('habari', ['sw', 'en'], null, []);
  });

  it('refuses silence', async () => {
    const { plotweaver, writer } = fakes({ text: '', main: null, languages: [], seconds: 1 });
    await expect(dictate({ audio, writeIn: 'spoken', words: [] }, plotweaver, writer)).rejects.toBeInstanceOf(NothingHeard);
  });
});
