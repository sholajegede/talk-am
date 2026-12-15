import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resetLimits } from '@/lib/server/limits';

vi.mock('@/lib/server/models', () => ({
  plotweaver: () => ({
    listen: async () => ({ text: 'abeg call me', main: 'pcm', languages: ['pcm'], seconds: 1 }),
    translate: async (text: string) => text,
  }),
  writer: () => ({ tidy: async () => 'Abeg, call me.', english: async () => 'Please call me.' }),
}));

const { POST } = await import('@/app/api/dictate/route');

function post(fields: Record<string, string | Blob>, ip = '1.1.1.1') {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.append(key, value);
  return POST(new Request('http://localhost/api/dictate', { method: 'POST', body: form, headers: { 'x-forwarded-for': ip } }));
}

const wav = new Blob([new Uint8Array(100)], { type: 'audio/wav' });

describe('POST /api/dictate', () => {
  beforeEach(() => resetLimits());

  it('writes the dictation', async () => {
    const response = await post({ audio: wav, write_in: 'spoken' });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ text: 'Abeg, call me.', languages: ['pcm'] });
  });

  it('rejects a missing recording, an unknown language and a long one', async () => {
    expect((await post({ write_in: 'en' })).status).toBe(400);
    expect((await post({ audio: wav, write_in: 'fr' })).status).toBe(400);
    expect((await post({ audio: new Blob([new Uint8Array(1_200_000)]) })).status).toBe(413);
  });

  it('limits each visitor to 8 tries an hour', async () => {
    for (let i = 0; i < 8; i++) expect((await post({ audio: wav })).status).toBe(200);
    const refused = await post({ audio: wav });
    expect(refused.status).toBe(429);
    expect((await refused.json()).error).toContain('Download Talk Am');
    expect((await post({ audio: wav }, '2.2.2.2')).status).toBe(200);
  });
});
