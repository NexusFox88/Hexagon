import { request } from 'node:http';
import { z } from 'zod';
import type { ConnectionAdapter } from '../../modules/connections/connections.js';
import { anthropicModelConfig } from './anthropic-compatible.js';
import { openaiModelConnection } from './openai-compatible.js';

// No service URL, path, port or headers are taken from the discovery request.
// Stay on IPv4 loopback even when a system-wide forward proxy is configured.
const endpoints = ['http://127.0.0.1:11434/v1', 'http://127.0.0.1:1234/v1'] as const;
const modelId = z
  .string()
  .min(1)
  .max(160)
  .regex(/^[A-Za-z0-9][A-Za-z0-9._:/+-]*$/);
const localConfig = z.object({ base_url: z.enum(endpoints), model: modelId }).strict();

export function localChat(value: unknown) {
  const parsed = localConfig.safeParse(value);
  return parsed.success ? parsed.data : null;
}

export function guestModelUrl(config: unknown) {
  const model = localConfig.parse(config);
  return model.base_url.replace('127.0.0.1', 'host.boxlite.internal');
}

async function readJson(base: (typeof endpoints)[number], body?: string): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const fail = () => reject(new Error('local_model_unavailable'));
    const req = request(
      base + (body ? '/chat/completions' : '/models'),
      {
        method: body ? 'POST' : 'GET',
        agent: false,
        signal: AbortSignal.timeout(body ? 30000 : 1500),
        headers: body ? { 'Content-Type': 'application/json' } : {},
      },
      (res) => {
        res.on('error', fail);
        if (res.statusCode !== 200) {
          res.destroy();
          fail();
          return;
        }
        let size = 0;
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => {
          size += chunk.length;
          if (size > 262144) {
            res.destroy();
            fail();
            return;
          }
          chunks.push(chunk);
        });
        res.on('end', () => {
          try {
            resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
          } catch {
            fail();
          }
        });
      },
    );
    req.on('error', fail);
    req.end(body);
  });
}

export function modelNames(data: unknown) {
  const rows = z.object({ data: z.array(z.unknown()) }).safeParse(data);
  if (!rows.success) return [];
  const models = new Set<string>();
  for (const row of rows.data.data) {
    const value = z.object({ id: modelId }).safeParse(row);
    if (value.success) models.add(value.data.id);
    if (models.size === 32) break;
  }
  return [...models];
}

export async function discoverLocalModels() {
  return (
    await Promise.all(
      endpoints.map(async (base_url) => {
        const names = await readJson(base_url).then(modelNames, () => []);
        return names.map((model) => ({ base_url, model }));
      }),
    )
  ).flat();
}

// The local launcher alone registers this narrower exception to HTTPS.
// No private credential is accepted, stored, or forwarded for loopback models.
export const localChatConnection: ConnectionAdapter = {
  ...openaiModelConnection,
  config: z.union([anthropicModelConfig, localConfig]),
  async validate(config, credential) {
    const local = localChat(config);
    if (!local) return openaiModelConnection.validate(config, credential);
    if (credential) throw Error('local_model_no_credential');
    const result = await readJson(
      local.base_url,
      JSON.stringify({
        model: local.model,
        max_tokens: 16,
        messages: [{ role: 'user', content: 'Reply OK.' }],
      }),
    );
    const response = z.object({
      choices: z
        .array(z.object({ message: z.object({ role: z.literal('assistant'), content: z.string() }) }))
        .min(1),
    });
    if (!response.safeParse(result).success) throw Error('model_response_invalid');
    return { operations: ['bounded_chat_completions_request'] };
  },
};
