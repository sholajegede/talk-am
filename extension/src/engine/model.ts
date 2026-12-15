import { TalkError, statusMessage } from './errors';

const MAX_TOKENS = 2000;
const ANTHROPIC_VERSION = '2023-06-01';

export interface Provider {
  id: string;
  name: string;
  baseUrl: string;
  defaultModel?: string;
  needsKey: boolean;
  keyUrl?: string;
}

/** The same providers as the desktop app. */
export const PROVIDERS: Provider[] = [
  {
    id: 'anthropic',
    name: 'Anthropic',
    baseUrl: 'https://api.anthropic.com/v1',
    defaultModel: 'claude-haiku-5-5',
    needsKey: true,
    keyUrl: 'https://console.anthropic.com/settings/keys',
  },
  {
    id: 'openai',
    name: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    needsKey: true,
    keyUrl: 'https://platform.openai.com/api-keys',
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    needsKey: true,
    keyUrl: 'https://openrouter.ai/keys',
  },
  {
    id: 'gemini',
    name: 'Google Gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    needsKey: true,
    keyUrl: 'https://aistudio.google.com/apikey',
  },
  {
    id: 'groq',
    name: 'Groq',
    baseUrl: 'https://api.groq.com/openai/v1',
    needsKey: true,
    keyUrl: 'https://console.groq.com/keys',
  },
  { id: 'ollama', name: 'Ollama on this computer', baseUrl: 'http://localhost:11434/v1', needsKey: false },
  { id: 'custom', name: 'Other OpenAI-compatible', baseUrl: '', needsKey: false },
];

export interface ModelSettings {
  provider: string;
  key: string;
  model: string;
  baseUrl: string;
}

export interface Model {
  readonly none: boolean;
  complete(system: string, prompt: string): Promise<string>;
}

function resolve(settings: ModelSettings) {
  const preset = PROVIDERS.find((p) => p.id === settings.provider);
  const baseUrl = (settings.baseUrl.trim() || preset?.baseUrl || '').replace(/\/+$/, '');
  const model = settings.model.trim() || preset?.defaultModel || '';
  return { name: preset?.name ?? settings.provider, baseUrl, model, key: settings.key.trim() };
}

function headersFor(provider: string, key: string): Record<string, string> {
  if (provider === 'anthropic') {
    return {
      'x-api-key': key,
      'anthropic-version': ANTHROPIC_VERSION,
      // Anthropic asks callers outside a server to say so. The key never leaves the extension's own worker.
      'anthropic-dangerous-direct-browser-access': 'true',
    };
  }
  return key ? { Authorization: `Bearer ${key}` } : {};
}

async function send(name: string, url: string, init: RequestInit, fetchFn: typeof fetch): Promise<unknown> {
  let response: Response;
  try {
    response = await fetchFn(url, init);
  } catch {
    throw new TalkError(`Could not reach ${name}. Check your connection.`);
  }
  const body = await response.text();
  if (!response.ok) throw new TalkError(`${name}: ${statusMessage(response.status, body)}`);
  try {
    return JSON.parse(body);
  } catch {
    throw new TalkError(`${name}: unexpected reply`);
  }
}

/** The model that writes. With no provider, the cleanup is skipped and Plotweaver's words are used as heard. */
export function createModel(settings: ModelSettings, fetchFn: typeof fetch = fetch): Model {
  if (!settings.provider || settings.provider === 'none') {
    return { none: true, complete: async (_system, prompt) => prompt };
  }
  const { name, baseUrl, model, key } = resolve(settings);
  const anthropic = settings.provider === 'anthropic';

  return {
    none: false,
    async complete(system, prompt) {
      if (!model || !baseUrl) throw new TalkError(`${name}: choose a model in Talk Am settings`);
      const headers = { 'Content-Type': 'application/json', ...headersFor(settings.provider, key) };
      const value = anthropic
        ? await send(
            name,
            `${baseUrl}/messages`,
            {
              method: 'POST',
              headers,
              body: JSON.stringify({
                model,
                max_tokens: MAX_TOKENS,
                system,
                messages: [{ role: 'user', content: prompt }],
              }),
            },
            fetchFn,
          )
        : await send(
            name,
            `${baseUrl}/chat/completions`,
            {
              method: 'POST',
              headers: { ...headers, 'HTTP-Referer': 'https://github.com/sholajegede/talk-am', 'X-Title': 'Talk Am' },
              body: JSON.stringify({
                model,
                max_tokens: MAX_TOKENS,
                messages: [
                  { role: 'system', content: system },
                  { role: 'user', content: prompt },
                ],
              }),
            },
            fetchFn,
          );
      const text = anthropic
        ? ((value as { content?: { text?: string }[] }).content ?? []).map((b) => b.text ?? '').join('')
        : ((value as { choices?: { message?: { content?: string } }[] }).choices?.[0]?.message?.content ?? '');
      if (!text.trim()) throw new TalkError(`${name}: the model returned nothing`);
      return text.trim();
    },
  };
}

/** Lists the models a key can use, so nobody has to type a model name from memory. */
export async function listModels(settings: ModelSettings, fetchFn: typeof fetch = fetch): Promise<string[]> {
  const { name, baseUrl, key } = resolve(settings);
  if (!baseUrl) throw new TalkError(`${name}: add the server address first`);
  const value = (await send(name, `${baseUrl}/models`, { headers: headersFor(settings.provider, key) }, fetchFn)) as {
    data?: { id?: string }[];
  };
  return (value.data ?? [])
    .map((m) => m.id)
    .filter((id): id is string => typeof id === 'string')
    .sort();
}
