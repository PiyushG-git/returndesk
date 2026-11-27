import { z } from 'zod';
import { env } from '../config/env.js';
import { AppError } from '../errors/app-error.js';

/**
 * The one place that talks to a language model, through any OpenAI-compatible
 * chat-completions API (Groq, OpenRouter, ...), chosen with AI_BASE_URL.
 * Callers describe the answer they need as a zod schema; the reply is
 * validated against it, so code never acts on free text. Everything the model
 * returns is advisory: the services and the database still decide.
 */

export type MessagePart = { type: 'text'; text: string } | { type: 'image'; dataUrl: string };

export interface JsonRequest<T extends z.ZodType> {
  /** Names the schema in the request (letters, digits, underscores). */
  name: string;
  system: string;
  user: MessagePart[];
  schema: T;
}

export interface JsonAnswer<T> {
  value: T;
  /** False when the images had to be left out (e.g. a text-only model, or a photo it rejects). */
  sawImages: boolean;
}

export interface AiClient {
  readonly model: string;
  completeJson<T extends z.ZodType>(request: JsonRequest<T>): Promise<JsonAnswer<z.output<T>>>;
}

class OpenAiCompatibleClient implements AiClient {
  constructor(
    private readonly baseUrl: string,
    private readonly apiKey: string,
    readonly model: string,
  ) {}

  async completeJson<T extends z.ZodType>(request: JsonRequest<T>): Promise<JsonAnswer<z.output<T>>> {
    const hasImages = request.user.some((part) => part.type === 'image');
    let response = await this.sendWithRetry(this.body(request, true));
    let sawImages = hasImages;

    // A model that cannot take a given image answers 400; review the text and camera data instead.
    if (response.status === 400 && hasImages) {
      const detail = await response.clone().text();
      if (/image/i.test(detail)) {
        console.warn(`AI model ${this.model} refused the images, retrying without them: ${detail.slice(0, 200)}`);
        response = await this.sendWithRetry(this.body(request, false));
        sawImages = false;
      }
    }

    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      console.warn(`AI ${response.status} for ${this.model}: ${detail.slice(0, 300)}`);
      throw unavailable(
        response.status === 429
          ? `The AI model (${this.model}) is busy or rate-limited right now.`
          : `The AI service refused the request (status ${response.status}).`,
      );
    }

    const payload = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const content = payload.choices?.[0]?.message?.content ?? '';
    // Reasoning models may prepend <think>…</think>; some wrap JSON in a code fence.
    const json = content
      .replace(/<think>[\s\S]*?<\/think>/g, '')
      .replace(/^\s*```(?:json)?\s*/i, '')
      .replace(/\s*```\s*$/, '');
    let parsed: unknown;
    try {
      parsed = JSON.parse(json);
    } catch {
      throw unavailable('The AI model did not return valid JSON.');
    }
    const result = request.schema.safeParse(parsed);
    if (!result.success) {
      console.warn('AI answer did not match the schema:', z.prettifyError(result.error));
      throw unavailable('The AI model returned an answer in an unexpected shape.');
    }
    return { value: result.data, sawImages };
  }

  private body({ name, system, user, schema }: JsonRequest<z.ZodType>, includeImages: boolean): string {
    const content = user.map((part) => {
      if (part.type === 'text') return { type: 'text', text: part.text };
      return includeImages
        ? { type: 'image_url', image_url: { url: part.dataUrl } }
        : { type: 'text', text: '[Photo not shown to the model: it could not accept this image.]' };
    });
    return JSON.stringify({
      model: this.model,
      temperature: 0.2,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content },
      ],
      response_format: {
        type: 'json_schema',
        json_schema: { name, strict: true, schema: z.toJSONSchema(schema, { io: 'input' }) },
      },
    });
  }

  /** One retry for "busy" answers (429, 5xx): shared models are often briefly rate-limited. */
  private async sendWithRetry(body: string): Promise<Response> {
    const first = await this.send(body);
    if (first.status !== 429 && first.status < 500) return first;
    await new Promise((resolve) => setTimeout(resolve, 2_000));
    return this.send(body);
  }

  private async send(body: string): Promise<Response> {
    try {
      return await fetch(`${this.baseUrl}/chat/completions`, {
        method: 'POST',
        signal: AbortSignal.timeout(60_000),
        headers: { Authorization: `Bearer ${this.apiKey}`, 'Content-Type': 'application/json', 'X-Title': 'ReturnDesk' },
        body,
      });
    } catch (error) {
      throw unavailable(
        error instanceof Error && error.name === 'TimeoutError'
          ? 'The AI model took too long to answer.'
          : 'Could not reach the AI service.',
      );
    }
  }
}

function unavailable(message: string): AppError {
  return new AppError('AI_UNAVAILABLE', `${message} Please try again, or continue without the AI.`);
}

let client: AiClient | null =
  env.AI_API_KEY && env.AI_MODEL
    ? new OpenAiCompatibleClient(env.AI_BASE_URL.replace(/\/$/, ''), env.AI_API_KEY, env.AI_MODEL)
    : null;

export function aiEnabled(): boolean {
  return client !== null;
}

/** The configured client, or a clear 503 when no API key/model is set. */
export function getAiClient(): AiClient {
  if (!client) {
    throw new AppError('AI_NOT_CONFIGURED', 'AI features are not configured on this server (set AI_API_KEY and AI_MODEL).');
  }
  return client;
}

/** Tests swap in a scripted fake, so they need no API key and spend no money. */
export function setAiClientForTests(fake: AiClient | null): void {
  client = fake;
}
