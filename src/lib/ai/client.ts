// An OpenAI-compatible chat client: POST {baseUrl}/chat/completions. Only `fetch`, no SDK.
import { isReady, type AiConfig } from './config.ts';

/** The provider answered with an error status. */
export class AiHttpError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message);
    this.name = 'AiHttpError';
  }
}

/** AI is off or incomplete: nothing was sent. */
export class AiOffError extends Error {
  constructor() {
    super('AI is not set up');
    this.name = 'AiOffError';
  }
}

/** The provider answered, but not with what was asked for. */
export class AiFormatError extends Error {
  override name = 'AiFormatError';
}

/** The stylist has nothing to dress: no garment is in the wardrobe or being tried on. */
export class AiNoGarmentsError extends Error {
  override name = 'AiNoGarmentsError';
}

export interface ChatRequest {
  prompt: string;
  /** A data URL (see `prepareImage`). */
  image?: string;
}

export interface ChatResult {
  text: string;
  model: string;
}

export interface ChatOptions {
  fetch?: typeof fetch;
  signal?: AbortSignal;
  /** Milliseconds before one attempt gives up. */
  timeout?: number;
}

/** Statuses that hand the request to the next model: overloaded or out of quota. */
export const FALLBACK_STATUSES = [429, 503];

/** JSON mode is for the providers that have it; Gemma and unknown servers get the prompt only. */
export function wantsJsonMode(config: AiConfig, model: string): boolean {
  return config.provider !== 'custom' && !/gemma/i.test(model);
}

export function endpoint(baseUrl: string): string {
  return `${baseUrl.trim().replace(/\/+$/, '')}/chat/completions`;
}

/** Models without JSON mode often wrap the JSON in a ```json fence. */
export function stripCodeFence(text: string): string {
  let out = text.trim();
  if (out.startsWith('```')) {
    out = out.includes('\n') ? out.slice(out.indexOf('\n') + 1) : '';
    out = out.replace(/```\s*$/, '').trim();
  }
  return out;
}

export function buildBody(model: string, req: ChatRequest, json: boolean): Record<string, unknown> {
  const content = req.image
    ? [
        { type: 'text', text: req.prompt },
        { type: 'image_url', image_url: { url: req.image } }
      ]
    : req.prompt;
  return {
    model,
    messages: [{ role: 'user', content }],
    ...(json ? { response_format: { type: 'json_object' } } : {})
  };
}

function errorText(body: string): string {
  try {
    const parsed = JSON.parse(body);
    const first = Array.isArray(parsed) ? parsed[0] : parsed;
    const message = first?.error?.message ?? first?.message ?? first?.error;
    if (typeof message === 'string') return message.slice(0, 300);
  } catch {
    // not JSON
  }
  return body.slice(0, 300);
}

function contentOf(data: unknown): string {
  const content = (data as { choices?: { message?: { content?: unknown } }[] })?.choices?.[0]
    ?.message?.content;
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content.map((p) => (typeof p?.text === 'string' ? p.text : '')).join('');
  }
  throw new AiFormatError('The provider returned no message');
}

async function post(
  config: AiConfig,
  model: string,
  req: ChatRequest,
  json: boolean,
  opts: ChatOptions
): Promise<string> {
  const doFetch = opts.fetch ?? fetch;
  const signals = [AbortSignal.timeout(opts.timeout ?? 60_000)];
  if (opts.signal) signals.push(opts.signal);
  const response = await doFetch(endpoint(config.baseUrl), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(config.apiKey.trim() ? { Authorization: `Bearer ${config.apiKey.trim()}` } : {})
    },
    body: JSON.stringify(buildBody(model, req, json)),
    signal: AbortSignal.any(signals)
  });
  if (!response.ok) throw new AiHttpError(response.status, errorText(await response.text()));
  return stripCodeFence(contentOf(await response.json()));
}

/** Asks the models in order, moving on after a 429 or 503. Throws `AiOffError`, without any
 *  request, when AI is off or incomplete. */
export async function chat(
  config: AiConfig,
  req: ChatRequest,
  opts: ChatOptions = {}
): Promise<ChatResult> {
  if (!isReady(config)) throw new AiOffError();
  for (let i = 0; i < config.models.length; i++) {
    const model = config.models[i];
    try {
      const json = wantsJsonMode(config, model);
      try {
        return { text: await post(config, model, req, json, opts), model };
      } catch (e) {
        // A server that does not know JSON mode answers 400: ask again with the prompt alone.
        if (!(json && e instanceof AiHttpError && e.status === 400)) throw e;
        return { text: await post(config, model, req, false, opts), model };
      }
    } catch (e) {
      const last = i === config.models.length - 1;
      if (e instanceof AiHttpError && FALLBACK_STATUSES.includes(e.status) && !last) continue;
      throw e;
    }
  }
  throw new AiOffError();
}

/** A short question to see that the provider, key and first model work. */
export async function testConnection(config: AiConfig, opts: ChatOptions = {}): Promise<string> {
  const { model } = await chat(config, { prompt: 'Reply with the single word: ok' }, opts);
  return model;
}
