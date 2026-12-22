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
  readonly instructions?: string | undefined;
  readonly prompt: string;
  readonly maxRepairAttempts?: number | undefined;
  readonly abortSignal?: AbortSignal | undefined;
  readonly timeoutMs?: number | undefined;
}

const MAX_REPAIR_ATTEMPTS = 1;
const MAX_PREVIOUS_OUTPUT_CHARS = 4000;
const MAX_ERROR_WALK_DEPTH = 3;
const SAFE_PROVIDER_LABEL_RE = /^[a-zA-Z0-9._-]{1,40}$/;
const JSON_ONLY_NO_TOOL_INSTRUCTIONS =
  'Respond with ONLY a single raw JSON object matching the requested schema. Do not wrap the output in markdown code fences, do not include prose before or after the JSON, and do not call any tools.';

function sanitizeProviderLabel(provider: string | undefined): string {
  if (provider !== undefined && SAFE_PROVIDER_LABEL_RE.test(provider)) {
    return provider;
  }
  return 'ai-provider';
}

function resolveProviderLabel(model: LanguageModel): string {
  if (
    typeof model === 'object' &&
    model !== null &&
    'provider' in model &&
    typeof model.provider === 'string'
  ) {
    return sanitizeProviderLabel(model.provider);
  }
  return sanitizeProviderLabel(env.aiProvider);
}

function isValidHttpStatus(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 100 &&
    value <= 599
  );
}

interface InspectedErrorSignals {
  readonly statusCode: number | null;
  readonly isLoadApiKeyError: boolean;
  readonly isTimeout: boolean;
}

function inspectUpstreamError(error: unknown, depth = 0): InspectedErrorSignals {
  if (typeof error !== 'object' || error === null || depth > MAX_ERROR_WALK_DEPTH) {
    return { statusCode: null, isLoadApiKeyError: false, isTimeout: false };
  }

  const record = error as Record<string, unknown>;
  const name = typeof record.name === 'string' ? record.name : '';
  const code = typeof record.code === 'string' ? record.code : '';
  const directStatus = isValidHttpStatus(record.statusCode) ? record.statusCode : null;
  const directLoadKey = name === 'AI_LoadAPIKeyError' || name === 'LoadAPIKeyError';
  const directTimeout =
    name === 'TimeoutError' ||
    name === 'AbortError' ||
    code === 'ETIMEDOUT' ||
    code === 'UND_ERR_HEADERS_TIMEOUT' ||
    code === 'UND_ERR_BODY_TIMEOUT';

  const nestedCandidates: unknown[] = [];
  if ('lastError' in record) {
    nestedCandidates.push(record.lastError);
  }
  if ('cause' in record) {
    nestedCandidates.push(record.cause);
  }

  let statusCode = directStatus;
  let isLoadApiKeyError = directLoadKey;
  let isTimeout = directTimeout;

  for (const candidate of nestedCandidates) {
    const nested = inspectUpstreamError(candidate, depth + 1);
    if (statusCode === null && nested.statusCode !== null) {
      statusCode = nested.statusCode;
    }
    isLoadApiKeyError = isLoadApiKeyError || nested.isLoadApiKeyError;
    isTimeout = isTimeout || nested.isTimeout;
  }

  return { statusCode, isLoadApiKeyError, isTimeout };
}

export function toSanitizedAiException(
  error: unknown,
  provider?: string,
): AppException {
  const safeProvider = sanitizeProviderLabel(provider);
  const { statusCode, isLoadApiKeyError, isTimeout } = inspectUpstreamError(error);

  if (statusCode === 429) {
    return new AppException(429, `AI provider (${safeProvider}) rate limit exceeded (HTTP 429).`);
  }

  if (statusCode === 401 || statusCode === 403 || statusCode === 503) {
    return new AppException(
      503,
      `AI provider (${safeProvider}) is unavailable or rejected credentials (HTTP ${statusCode}).`,
    );
  }

  if (isLoadApiKeyError) {
    return new AppException(
      503,
      `AI provider (${safeProvider}) credentials are missing or invalid.`,
    );
  }

  if (isTimeout) {
    return new AppException(503, `AI provider (${safeProvider}) request timed out.`);
  }

  if (statusCode !== null) {
    return new AppException(
      502,
      `AI provider (${safeProvider}) returned an error (HTTP ${statusCode}).`,
    );
  }

  return new AppException(502, `AI provider (${safeProvider}) request failed.`);
}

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

function buildExtractInstructions(customInstructions: string | undefined): string {
  const trimmed = customInstructions?.trim() ?? '';
  if (trimmed === '') {
    return JSON_ONLY_NO_TOOL_INSTRUCTIONS;
  }
  return `${trimmed}\n\n${JSON_ONLY_NO_TOOL_INSTRUCTIONS}`;
}

function resolveAbortSignal(
  abortSignal: AbortSignal | undefined,
  timeoutMs: number | undefined,
): AbortSignal | undefined {
  const timeoutSignal =
    timeoutMs !== undefined && Number.isFinite(timeoutMs) && timeoutMs > 0
      ? AbortSignal.timeout(Math.trunc(timeoutMs))
      : undefined;

  if (abortSignal !== undefined && timeoutSignal !== undefined) {
    return AbortSignal.any([abortSignal, timeoutSignal]);
  }
  return abortSignal ?? timeoutSignal;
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
    boundedOutput === '' ? '(empty)' : boundedOutput,
    'Return ONLY a single corrected raw JSON object matching the required schema. Do not wrap it in markdown code fences, do not include any prose before or after the JSON, and do not call any tools.',
  ].join('\n\n');
}

export async function extractWithRepair<T>(
  options: ExtractWithRepairOptions<T>,
): Promise<T> {
  const model = options.model ?? getLanguageModel();
  const providerLabel = resolveProviderLabel(model);
  const requestedRepairs = options.maxRepairAttempts ?? MAX_REPAIR_ATTEMPTS;
  const normalizedRepairs = Number.isFinite(requestedRepairs)
    ? Math.trunc(requestedRepairs)
    : MAX_REPAIR_ATTEMPTS;
  const maxRepairs = Math.min(Math.max(0, normalizedRepairs), MAX_REPAIR_ATTEMPTS);
  const instructions = buildExtractInstructions(options.instructions ?? options.system);
  const abortSignal = resolveAbortSignal(options.abortSignal, options.timeoutMs);

  let prompt = options.prompt;
  let lastError = 'Output failed validation.';

  for (let attempt = 0; attempt <= maxRepairs; attempt += 1) {
    let resultText: string;
    let finishReason: string;
    try {
      const result = await generateText({
        model,
        instructions,
        prompt,
        ...(abortSignal !== undefined ? { abortSignal } : {}),
      });
      resultText = result.text;
      finishReason = result.finishReason;
    } catch (error: unknown) {
      throw toSanitizedAiException(error, providerLabel);
    }

    if (finishReason === 'tool-calls') {
      lastError = 'Model attempted to call a tool instead of returning raw JSON.';
      if (attempt < maxRepairs) {
        prompt = buildRepairPrompt(options.prompt, resultText, lastError);
      }
      continue;
    }

    if (resultText.trim() === '') {
      lastError = 'Model returned an empty response instead of raw JSON.';
      if (attempt < maxRepairs) {
        prompt = buildRepairPrompt(options.prompt, resultText, lastError);
      }
      continue;
    }

    const validation = parseJsonAndValidate(resultText, options.schema);
    if (validation.ok) {
      return validation.data;
    }

    lastError = validation.reason;
    if (attempt < maxRepairs) {
      prompt = buildRepairPrompt(options.prompt, resultText, lastError);
    }
  }

  const message =
    maxRepairs === 0
      ? `Structured AI output failed validation: ${lastError}`
      : `Structured AI output failed validation after repair attempt: ${lastError}`;
  throw new AppException(502, message);
}
