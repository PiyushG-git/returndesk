import { z } from 'zod';
import { env } from '../config/env.js';
import { AppError } from '../errors/app-error.js';

/**
 * The one place that talks to a language model. Callers describe the answer
 * they need as a zod schema; the reply is validated against it, so code never
 * acts on free text. Everything the model returns is advisory: the services
 * and the database still decide what is allowed.
 */

export type MessagePart = { type: 'text'; text: string } | { type: 'image'; dataUrl: string };

export interface JsonRequest<T extends z.ZodType> {
  /** Names the schema in the request (letters, digits, underscores). */
  name: string;
  system: string;
  user: MessagePart[];
  schema: T;
}

export interface AiClient {
  readonly model: string;
  completeJson<T extends z.ZodType>(request: JsonRequest<T>): Promise<z.output<T>>;
}

const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';

class OpenRouterClient implements AiClient {
  constructor(
    private readonly apiKey: string,
    readonly model: string,
  ) {}

  private async send(body: string): Promise<Response> {
    try {
      return await fetch(OPENROUTER_URL, {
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

  async completeJson<T extends z.ZodType>({ name, system, user, schema }: JsonRequest<T>): Promise<z.output<T>> {
    const body = JSON.stringify({
      model: this.model,
      temperature: 0.2,
      messages: [
        { role: 'system', content: system },
        {
          role: 'user',
          content: user.map((part) =>
            part.type === 'text' ? { type: 'text', text: part.text } : { type: 'image_url', image_url: { url: part.dataUrl } },
          ),
        },
      ],
      response_format: {
        type: 'json_schema',
        json_schema: { name, strict: true, schema: z.toJSONSchema(schema, { io: 'input' }) },
      },
    });

    // One retry for "busy" answers (429, 5xx): shared or free models are often briefly rate-limited.
    let response = await this.send(body);
    if (response.status === 429 || response.status >= 500) {
      await new Promise((resolve) => setTimeout(resolve, 2_000));
      response = await this.send(body);
    }

    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      console.warn(`OpenRouter ${response.status} for ${this.model}: ${detail.slice(0, 300)}`);
      throw unavailable(
        response.status === 429
          ? `The AI model (${this.model}) is busy or rate-limited right now.`
          : `The AI service refused the request (status ${response.status}).`,
      );
    }

    const payload = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const content = payload.choices?.[0]?.message?.content ?? '';
    // Some models wrap JSON in a code fence even when asked not to.
    const json = content.replace(/^\s*```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '');
    let parsed: unknown;
    try {
      parsed = JSON.parse(json);
    } catch {
      throw unavailable('The AI model did not return valid JSON.');
    }
    const result = schema.safeParse(parsed);
    if (!result.success) {
      console.error('AI answer did not match the schema:', z.prettifyError(result.error));
      throw unavailable('The AI model returned an answer in an unexpected shape.');
    }
    return result.data;
  }
}

function unavailable(message: string): AppError {
  return new AppError('AI_UNAVAILABLE', `${message} Please try again, or continue without the AI.`);
}

let client: AiClient | null =
  env.OPENROUTER_API_KEY && env.OPENROUTER_MODEL ? new OpenRouterClient(env.OPENROUTER_API_KEY, env.OPENROUTER_MODEL) : null;

export function aiEnabled(): boolean {
  return client !== null;
}

/** The configured client, or a clear 503 when no API key/model is set. */
export function getAiClient(): AiClient {
  if (!client) {
    throw new AppError(
      'AI_NOT_CONFIGURED',
      'AI features are not configured on this server (set OPENROUTER_API_KEY and OPENROUTER_MODEL).',
    );
  }
  return client;
}

/** Tests swap in a scripted fake, so they need no API key and spend no money. */
export function setAiClientForTests(fake: AiClient | null): void {
  client = fake;
}
