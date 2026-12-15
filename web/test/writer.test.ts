import { MockLanguageModelV4 } from 'ai/test';
import { describe, expect, it } from 'vitest';
import { createWriter } from '@/lib/server/writer';

function model(reply: string) {
  const calls: { prompt: unknown }[] = [];
  const mock = new MockLanguageModelV4({
    doGenerate: async (options) => {
      calls.push({ prompt: options.prompt });
      return {
        content: [{ type: 'text', text: reply }],
        finishReason: { unified: 'stop', raw: 'end_turn' },
        usage: {
          inputTokens: { total: 10, noCache: 10, cacheRead: 0, cacheWrite: 0 },
          outputTokens: { total: 5, text: 5, reasoning: 0 },
        },
        warnings: [],
      };
    },
  });
  return { mock, calls };
}

describe('writer', () => {
  it('asks to keep the mix and spell the given words', async () => {
    const { mock, calls } = model('  Ẹ jọ̀ọ́, send the invoice to Adaeze.  ');
    const text = await createWriter(mock).tidy('ehm ẹ jọ̀ọ́ send the invoice to adaze', ['yo', 'en'], ['Adaeze']);
    expect(text).toBe('Ẹ jọ̀ọ́, send the invoice to Adaeze.');
    const sent = JSON.stringify(calls[0]!.prompt);
    expect(sent).toContain('Do not translate');
    expect(sent).toContain('Adaeze');
    expect(sent).toContain('Yorùbá, English');
  });

  it('passes the machine translation as a guide for English', async () => {
    const { mock, calls } = model('Please send the invoice.');
    await createWriter(mock).english('ẹ jọ̀ọ́ send invoice', ['yo', 'en'], 'Please send invoice', []);
    const sent = JSON.stringify(calls[0]!.prompt);
    expect(sent).toContain('machine_translation');
    expect(sent).toContain('clear English');
  });
});
