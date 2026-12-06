import { describe, expect, it, vi } from 'vitest';
import {
  AiFormatError,
  AiHttpError,
  AiOffError,
  buildBody,
  chat,
  endpoint,
  stripCodeFence,
  testConnection,
  wantsJsonMode
} from './client.ts';
import { DEFAULT_CONFIG, type AiConfig } from './config.ts';

const config = (extra: Partial<AiConfig> = {}): AiConfig => ({
  ...DEFAULT_CONFIG,
  enabled: true,
  apiKey: 'secret',
  ...extra
});

const reply = (content: string) =>
  new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 });
const failure = (status: number, message = 'nope') =>
  new Response(JSON.stringify({ error: { message } }), { status });

function fakeFetch(...responses: Response[]) {
  const queue = [...responses];
  return vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit) => queue.shift()!);
}
const bodyOf = (fetch: ReturnType<typeof fakeFetch>, call: number) =>
  JSON.parse(String(fetch.mock.calls[call][1]!.body));

describe('chat', () => {
  it('posts to chat/completions with the key and JSON mode', async () => {
    const fetch = fakeFetch(reply('{"a":1}'));
    const result = await chat(config(), { prompt: 'hi' }, { fetch });
    expect(result).toEqual({ text: '{"a":1}', model: 'gemini-3.5-flash-lite' });
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe(`${DEFAULT_CONFIG.baseUrl}/chat/completions`);
    expect((init!.headers as Record<string, string>).Authorization).toBe('Bearer secret');
    expect(bodyOf(fetch, 0)).toMatchObject({
      model: 'gemini-3.5-flash-lite',
      messages: [{ role: 'user', content: 'hi' }],
      response_format: { type: 'json_object' }
    });
  });

  it('sends nothing when AI is off or incomplete', async () => {
    const fetch = fakeFetch();
    for (const c of [config({ enabled: false }), config({ apiKey: '' }), config({ models: [] })]) {
      await expect(chat(c, { prompt: 'hi' }, { fetch })).rejects.toBeInstanceOf(AiOffError);
    }
    expect(fetch).not.toHaveBeenCalled();
  });

  it('moves to the next model after a 503 or 429, not after other errors', async () => {
    const fetch = fakeFetch(failure(503), failure(429), reply('ok'));
    const result = await chat(config(), { prompt: 'hi' }, { fetch });
    expect(result.model).toBe('gemini-3.1-flash-lite');
    expect(fetch.mock.calls.map((_, i) => bodyOf(fetch, i).model)).toEqual([
      'gemini-3.5-flash-lite',
      'gemma-4-31b-it',
      'gemini-3.1-flash-lite'
    ]);

    const denied = fakeFetch(failure(401, 'bad key'));
    await expect(chat(config(), { prompt: 'hi' }, { fetch: denied })).rejects.toMatchObject({
      status: 401,
      message: 'bad key'
    });
    expect(denied).toHaveBeenCalledTimes(1);
  });

  it('gives up with the last error when every model is busy', async () => {
    const fetch = fakeFetch(failure(503), failure(503), failure(429, 'quota'));
    await expect(chat(config(), { prompt: 'hi' }, { fetch })).rejects.toMatchObject({
      status: 429,
      message: 'quota'
    });
  });

  it('asks again without JSON mode when the server refuses it', async () => {
    const fetch = fakeFetch(failure(400, 'no json mode'), reply('```json\n{"a":1}\n```'));
    const result = await chat(config({ models: ['m'] }), { prompt: 'hi' }, { fetch });
    expect(result.text).toBe('{"a":1}');
    expect(bodyOf(fetch, 0).response_format).toBeDefined();
    expect(bodyOf(fetch, 1).response_format).toBeUndefined();
  });

  it('rejects an answer without a message', async () => {
    const fetch = fakeFetch(new Response('{"choices":[]}'));
    await expect(chat(config(), { prompt: 'hi' }, { fetch })).rejects.toBeInstanceOf(AiFormatError);
  });

  it('works without a key for Ollama, and tests a connection', async () => {
    const fetch = fakeFetch(reply('ok'));
    const ollama = config({
      provider: 'ollama',
      apiKey: '',
      baseUrl: 'http://localhost:11434/v1/',
      models: ['gemma3']
    });
    expect(await testConnection(ollama, { fetch })).toBe('gemma3');
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe('http://localhost:11434/v1/chat/completions');
    expect((init!.headers as Record<string, string>).Authorization).toBeUndefined();
  });
});

describe('helpers', () => {
  it('sends an image as a data URL content part', () => {
    expect(buildBody('m', { prompt: 'p', image: 'data:image/jpeg;base64,AAA' }, false)).toEqual({
      model: 'm',
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: 'p' },
            { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,AAA' } }
          ]
        }
      ]
    });
  });

  it('uses JSON mode except for Gemma and custom servers', () => {
    expect(wantsJsonMode(config(), 'gemini-3.5-flash-lite')).toBe(true);
    expect(wantsJsonMode(config(), 'gemma-4-31b-it')).toBe(false);
    expect(wantsJsonMode(config({ provider: 'custom' }), 'x')).toBe(false);
  });

  it('strips fences and trailing slashes', () => {
    expect(stripCodeFence('```json\n{"a":1}\n```')).toBe('{"a":1}');
    expect(stripCodeFence(' {"a":1} ')).toBe('{"a":1}');
    expect(endpoint('https://x.test/v1//')).toBe('https://x.test/v1/chat/completions');
    expect(new AiHttpError(500, 'x').name).toBe('AiHttpError');
  });
});
