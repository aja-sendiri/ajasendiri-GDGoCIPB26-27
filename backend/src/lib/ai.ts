import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { createGroq } from '@ai-sdk/groq';
import { createOpenAICompatible } from '@ai-sdk/openai-compatible';
import { generateText, type LanguageModel } from 'ai';
import type { z } from 'zod';
import { env, type EnvConfig } from '../config/env.js';
import { AppException } from '../exceptions/app-exception.js';

export type AiModelConfig = Pick<
  EnvConfig,
  'aiProvider' | 'aiBaseUrl' | 'aiApiKey' | 'aiModel'
>;

export interface ExtractWithRepairOptions<T> {
  readonly model?: LanguageModel | undefined;
  readonly schema: z.ZodType<T>;
  readonly system?: string | undefined;
  readonly prompt: string;
  readonly maxRepairAttempts?: number | undefined;
}

const MAX_REPAIR_ATTEMPTS = 1;
const MAX_PREVIOUS_OUTPUT_CHARS = 4000;

export function getLanguageModel(config: AiModelConfig = env): LanguageModel {
  if (config.aiApiKey === '') {
    throw new AppException(503, 'AI_API_KEY is not configured on this server.');
  }

  if (config.aiModel === '') {
    throw new AppException(503, 'AI_MODEL is not configured on this server.');
  }

  if (config.aiProvider === 'openai-compatible') {
    if (config.aiBaseUrl === '') {
      throw new AppException(
        503,
        'AI_BASE_URL is required when AI_PROVIDER is "openai-compatible".',
      );
    }

    const provider = createOpenAICompatible({
      name: 'openai-compatible',
      baseURL: config.aiBaseUrl,
      apiKey: config.aiApiKey,
    });
    return provider.chatModel(config.aiModel);
  }

  if (config.aiProvider === 'google') {
    const provider = createGoogleGenerativeAI({
      apiKey: config.aiApiKey,
      ...(config.aiBaseUrl !== '' ? { baseURL: config.aiBaseUrl } : {}),
    });
    return provider(config.aiModel);
  }

  const provider = createGroq({
    apiKey: config.aiApiKey,
    ...(config.aiBaseUrl !== '' ? { baseURL: config.aiBaseUrl } : {}),
  });
  return provider(config.aiModel);
}

function stripMarkdownJsonFence(raw: string): string {
  const trimmed = raw.trim();
  const match = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  if (match !== null && match[1] !== undefined) {
    return match[1].trim();
  }
  return trimmed;
}

function parseJsonAndValidate<T>(
  rawText: string,
  schema: z.ZodType<T>,
): { readonly ok: true; readonly data: T } | { readonly ok: false; readonly reason: string } {
  const cleaned = stripMarkdownJsonFence(rawText);

  let decoded: unknown;
  try {
    decoded = JSON.parse(cleaned);
  } catch {
    return { ok: false, reason: 'Output is not valid JSON.' };
  }

  const parsed = schema.safeParse(decoded);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .slice(0, 5)
      .map((issue) => `${issue.path.join('.') || 'root'}: ${issue.message}`)
      .join('; ');
    return {
      ok: false,
      reason: issues === '' ? 'JSON does not match the required schema.' : issues,
    };
  }

  return { ok: true, data: parsed.data };
}

function buildRepairPrompt(
  originalPrompt: string,
  previousOutput: string,
  validationError: string,
): string {
  const boundedOutput = previousOutput.slice(0, MAX_PREVIOUS_OUTPUT_CHARS);
  return [
    'Your previous response failed structured JSON validation.',
    `Validation error: ${validationError}`,
    'Original request:',
    originalPrompt,
    'Previous invalid response:',
    boundedOutput,
    'Return ONLY a corrected JSON object matching the required schema, with no markdown fences or extra commentary.',
  ].join('\n\n');
}

export async function extractWithRepair<T>(
  options: ExtractWithRepairOptions<T>,
): Promise<T> {
  const model = options.model ?? getLanguageModel();
  const requestedRepairs = options.maxRepairAttempts ?? MAX_REPAIR_ATTEMPTS;
  const maxRepairs = Math.min(Math.max(0, Math.trunc(requestedRepairs)), MAX_REPAIR_ATTEMPTS);

  let prompt = options.prompt;
  let lastError = 'Output failed validation.';

  for (let attempt = 0; attempt <= maxRepairs; attempt += 1) {
    const result = await generateText({
      model,
      prompt,
      ...(options.system !== undefined ? { system: options.system } : {}),
    });

    const validation = parseJsonAndValidate(result.text, options.schema);
    if (validation.ok) {
      return validation.data;
    }

    lastError = validation.reason;
    if (attempt < maxRepairs) {
      prompt = buildRepairPrompt(options.prompt, result.text, lastError);
    }
  }

  throw new AppException(
    502,
    `Structured AI output failed validation after repair attempt: ${lastError}`,
  );
}
