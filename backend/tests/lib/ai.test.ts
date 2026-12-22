import { describe, expect, test } from 'bun:test';
import { MockLanguageModelV4 } from 'ai/test';
import { z } from 'zod';
import {
  isAiConfigured,
  isSupabaseConfigured,
  loadEnvConfig,
} from '../../src/config/env.js';
import { AppException } from '../../src/exceptions/app-exception.js';
import {
  extractWithRepair,
  getLanguageModel,
  toSanitizedAiException,
} from '../../src/lib/ai.js';

function makeMockTextResult(text: string) {
  return {
    content: [{ type: 'text' as const, text }],
    finishReason: { unified: 'stop' as const, raw: undefined },
    usage: {
      inputTokens: { total: 10, noCache: 10, cacheRead: 0, cacheWrite: 0 },
      outputTokens: { total: 10, text: 10, reasoning: 0 },
    },
    warnings: [],
  };
}

function makeMockToolCallResult() {
  return {
    content: [],
    finishReason: { unified: 'tool-calls' as const, raw: 'tool_calls' },
    usage: {
      inputTokens: { total: 10, noCache: 10, cacheRead: 0, cacheWrite: 0 },
      outputTokens: { total: 10, text: 0, reasoning: 0 },
    },
    warnings: [],
  };
}

function makeUpstreamError(
  message: string,
  extra: Record<string, unknown>,
): Error {
  const err = new Error(message);
  return Object.assign(err, extra);
}

describe('env config and AI provider adapter', () => {
  test('loadEnvConfig applies safe defaults when AI and worker vars are empty', () => {
    const config = loadEnvConfig({});

    expect(config.aiProvider).toBe('openai-compatible');
    expect(config.aiBaseUrl).toBe('');
    expect(config.aiApiKey).toBe('');
    expect(config.aiModel).toBe('');
    expect(config.aiMaxSteps).toBe(6);
    expect(config.workerPollIntervalMs).toBe(1000);
    expect(config.workerLeaseSeconds).toBe(120);
    expect(config.workerConcurrency).toBe(2);
    expect(isAiConfigured(config)).toBe(false);
    expect(isSupabaseConfigured(config)).toBe(false);
  });

  test('loadEnvConfig trims values, normalizes URL, validates bounds, and rejects unsafe URLs', () => {
    const config = loadEnvConfig({
      SUPABASE_URL: 'https://example.supabase.co',
      SUPABASE_SERVICE_ROLE_KEY: 'service-key-placeholder',
      AI_PROVIDER: 'openai-compatible',
      AI_BASE_URL: 'https://router.example.com/v1///',
      AI_API_KEY: ' test-key ',
      AI_MODEL: ' llama-test ',
      AI_MAX_STEPS: '8',
      WORKER_POLL_INTERVAL_MS: '500',
      WORKER_LEASE_SECONDS: '90',
      WORKER_CONCURRENCY: '4',
    });

    expect(config.aiBaseUrl).toBe('https://router.example.com/v1');
    expect(config.aiApiKey).toBe('test-key');
    expect(config.aiModel).toBe('llama-test');
    expect(config.aiMaxSteps).toBe(8);
    expect(config.workerPollIntervalMs).toBe(500);
    expect(config.workerLeaseSeconds).toBe(90);
    expect(config.workerConcurrency).toBe(4);
    expect(isAiConfigured(config)).toBe(true);
    expect(isSupabaseConfigured(config)).toBe(true);

    const rootUrlConfig = loadEnvConfig({
      AI_PROVIDER: 'openai-compatible',
      AI_BASE_URL: 'https://router.example.com/',
      AI_API_KEY: 'test-key',
      AI_MODEL: 'llama-test',
    });
    expect(rootUrlConfig.aiBaseUrl).toBe('https://router.example.com');

    const googleConfig = loadEnvConfig({
      AI_PROVIDER: 'google',
      AI_API_KEY: 'google-key',
      AI_MODEL: 'gemini-2.5-flash',
    });
    expect(googleConfig.aiProvider).toBe('google');
    expect(isAiConfigured(googleConfig)).toBe(true);

    const groqConfig = loadEnvConfig({
      AI_PROVIDER: 'groq',
      AI_API_KEY: 'groq-key',
      AI_MODEL: 'llama-3.3-70b-versatile',
    });
    expect(groqConfig.aiProvider).toBe('groq');
    expect(isAiConfigured(groqConfig)).toBe(true);

    expect(isAiConfigured(loadEnvConfig({ AI_PROVIDER: 'google', AI_MODEL: 'gemini-2.5-flash' }))).toBe(false);
    expect(isAiConfigured(loadEnvConfig({ AI_PROVIDER: 'groq', AI_API_KEY: 'groq-key' }))).toBe(false);
    expect(
      isAiConfigured(
        loadEnvConfig({
          AI_PROVIDER: 'openai-compatible',
          AI_API_KEY: 'test-key',
          AI_MODEL: 'llama-test',
        }),
      ),
    ).toBe(false);

    expect(() => loadEnvConfig({ AI_PROVIDER: 'unknown-vendor' })).toThrow(/AI_PROVIDER/);
    expect(() => loadEnvConfig({ AI_BASE_URL: 'not-a-url' })).toThrow(/AI_BASE_URL/);
    expect(() => loadEnvConfig({ AI_BASE_URL: 'ftp://example.com/v1' })).toThrow(/http/);
    expect(() => loadEnvConfig({ AI_BASE_URL: 'https://user:pass@router.example.com/v1' })).toThrow(
      /credentials/,
    );
    expect(() => loadEnvConfig({ AI_BASE_URL: 'https://router.example.com/v1?key=secret' })).toThrow(
      /query/,
    );
    expect(() => loadEnvConfig({ AI_BASE_URL: 'https://router.example.com/v1#frag' })).toThrow(
      /fragment/,
    );
    expect(() => loadEnvConfig({ AI_MAX_STEPS: '0' })).toThrow(/AI_MAX_STEPS/);
    expect(() => loadEnvConfig({ AI_MAX_STEPS: '99' })).toThrow(/AI_MAX_STEPS/);
    expect(() => loadEnvConfig({ AI_MAX_STEPS: '2.5' })).toThrow(/AI_MAX_STEPS/);
    expect(() => loadEnvConfig({ AI_MAX_STEPS: 'abc' })).toThrow(/AI_MAX_STEPS/);
    expect(() => loadEnvConfig({ WORKER_POLL_INTERVAL_MS: '10' })).toThrow(
      /WORKER_POLL_INTERVAL_MS/,
    );
    expect(() => loadEnvConfig({ WORKER_LEASE_SECONDS: '5' })).toThrow(/WORKER_LEASE_SECONDS/);
    expect(() => loadEnvConfig({ WORKER_CONCURRENCY: '0' })).toThrow(/WORKER_CONCURRENCY/);
  });

  test('getLanguageModel supports all three providers and rejects incomplete config with 503', () => {
    const compatModel = getLanguageModel({
      aiProvider: 'openai-compatible',
      aiBaseUrl: 'https://router.example.com/v1',
      aiApiKey: 'dummy-compat-key',
      aiModel: 'model-compat',
    });
    expect(compatModel).toBeDefined();

    const googleModel = getLanguageModel({
      aiProvider: 'google',
      aiBaseUrl: '',
      aiApiKey: 'dummy-google-key',
      aiModel: 'gemini-2.5-flash',
    });
    expect(googleModel).toBeDefined();

    const groqModel = getLanguageModel({
      aiProvider: 'groq',
      aiBaseUrl: '',
      aiApiKey: 'dummy-groq-key',
      aiModel: 'llama-3.3-70b-versatile',
    });
    expect(groqModel).toBeDefined();

    const missingConfigs = [
      {
        aiProvider: 'openai-compatible' as const,
        aiBaseUrl: 'https://router.example.com/v1',
        aiApiKey: '',
        aiModel: 'model-compat',
      },
      {
        aiProvider: 'openai-compatible' as const,
        aiBaseUrl: 'https://router.example.com/v1',
        aiApiKey: 'dummy-key',
        aiModel: '',
      },
      {
        aiProvider: 'openai-compatible' as const,
        aiBaseUrl: '',
        aiApiKey: 'dummy-key',
        aiModel: 'model-compat',
      },
      {
        aiProvider: 'google' as const,
        aiBaseUrl: '',
        aiApiKey: '',
        aiModel: 'gemini-2.5-flash',
      },
      {
        aiProvider: 'google' as const,
        aiBaseUrl: '',
        aiApiKey: 'dummy-google-key',
        aiModel: '',
      },
      {
        aiProvider: 'groq' as const,
        aiBaseUrl: '',
        aiApiKey: '',
        aiModel: 'llama-3.3-70b-versatile',
      },
      {
        aiProvider: 'groq' as const,
        aiBaseUrl: '',
        aiApiKey: 'dummy-groq-key',
        aiModel: '',
      },
    ];

    for (const cfg of missingConfigs) {
      let caught: unknown;
      try {
        getLanguageModel(cfg);
      } catch (error: unknown) {
        caught = error;
      }
      expect(caught).toBeInstanceOf(AppException);
      if (caught instanceof AppException) {
        expect(caught.statusCode).toBe(503);
      }
    }
  });

  test('toSanitizedAiException maps upstream errors without leaking sensitive details', () => {
    const rateLimited = toSanitizedAiException(
      makeUpstreamError('Rate limit sk-secret-123 https://internal.local/v1', {
        statusCode: 429,
        responseBody: '{"secret":"sk-secret-123"}',
      }),
      'openai-compatible',
    );
    expect(rateLimited.statusCode).toBe(429);
    expect(rateLimited.message).toBe('AI provider (openai-compatible) rate limit exceeded (HTTP 429).');
    expect(rateLimited.message).not.toContain('sk-secret-123');
    expect(rateLimited.message).not.toContain('internal.local');

    const unauthorized = toSanitizedAiException(
      makeUpstreamError('Invalid key sk-secret-999', { statusCode: 401 }),
      'google',
    );
    expect(unauthorized.statusCode).toBe(503);
    expect(unauthorized.message).toBe(
      'AI provider (google) is unavailable or rejected credentials (HTTP 401).',
    );

    const forbidden = toSanitizedAiException(
      makeUpstreamError('Denied', { statusCode: 403 }),
      'groq',
    );
    expect(forbidden.statusCode).toBe(503);

    const unavailable = toSanitizedAiException(
      makeUpstreamError('Overloaded', { statusCode: 503 }),
      'groq',
    );
    expect(unavailable.statusCode).toBe(503);

    const loadKeyErr = new Error('Missing key sk-secret-key');
    loadKeyErr.name = 'AI_LoadAPIKeyError';
    const mappedLoadKey = toSanitizedAiException(loadKeyErr, 'google');
    expect(mappedLoadKey.statusCode).toBe(503);
    expect(mappedLoadKey.message).not.toContain('sk-secret-key');

    const timeoutErr = new Error('Timed out calling https://secret.example.com');
    timeoutErr.name = 'TimeoutError';
    const mappedTimeout = toSanitizedAiException(timeoutErr, 'openai-compatible');
    expect(mappedTimeout.statusCode).toBe(503);
    expect(mappedTimeout.message).toBe('AI provider (openai-compatible) request timed out.');

    const nestedRetryErr = makeUpstreamError('Retry failed', {
      lastError: makeUpstreamError('Bad gateway sk-leak', { statusCode: 502 }),
    });
    const mappedRetry = toSanitizedAiException(nestedRetryErr, 'bad provider/secret');
    expect(mappedRetry.statusCode).toBe(502);
    expect(mappedRetry.message).toBe('AI provider (ai-provider) returned an error (HTTP 502).');
    expect(mappedRetry.message).not.toContain('sk-leak');
    expect(mappedRetry.message).not.toContain('secret');

    const generic = toSanitizedAiException(new Error('raw stack sk-xyz'), 'groq');
    expect(generic.statusCode).toBe(502);
    expect(generic.message).toBe('AI provider (groq) request failed.');
    expect(generic.message).not.toContain('sk-xyz');
  });

  test('extractWithRepair parses valid fenced JSON without retrying', async () => {
    const schema = z.object({
      title: z.string().min(1),
      amount: z.number().positive(),
    });

    const model = new MockLanguageModelV4({
      doGenerate: [
        makeMockTextResult('```json\n{"title":"PO Kopi","amount":250000}\n```'),
      ],
    });

    const output = await extractWithRepair({
      model,
      schema,
      system: 'Return JSON only.',
      prompt: 'Extract PO draft.',
    });

    expect(output).toEqual({ title: 'PO Kopi', amount: 250000 });
    expect(model.doGenerateCalls.length).toBe(1);
  });

  test('extractWithRepair succeeds on the single repair retry', async () => {
    const schema = z.object({
      title: z.string().min(1),
      amount: z.number().positive(),
    });

    const model = new MockLanguageModelV4({
      doGenerate: [
        makeMockTextResult('{"title":"PO Kopi","amount":-10}'),
        makeMockTextResult('{"title":"PO Kopi","amount":150000}'),
      ],
    });

    const output = await extractWithRepair({
      model,
      schema,
      prompt: 'Extract PO draft.',
    });

    expect(output).toEqual({ title: 'PO Kopi', amount: 150000 });
    expect(model.doGenerateCalls.length).toBe(2);
  });

  test('extractWithRepair throws AppException 502 after at most one repair retry', async () => {
    const schema = z.object({
      title: z.string().min(1),
      amount: z.number().positive(),
    });

    const model = new MockLanguageModelV4({
      doGenerate: [
        makeMockTextResult('not json at all'),
        makeMockTextResult('{"title":"","amount":"bad"}'),
        makeMockTextResult('{"title":"Should never be used","amount":1}'),
      ],
    });

    let caught: unknown;
    try {
      await extractWithRepair({
        model,
        schema,
        prompt: 'Extract PO draft.',
        maxRepairAttempts: 5,
      });
    } catch (error: unknown) {
      caught = error;
    }

    expect(model.doGenerateCalls.length).toBe(2);
    expect(caught).toBeInstanceOf(AppException);
    if (caught instanceof AppException) {
      expect(caught.statusCode).toBe(502);
      expect(caught.message).toMatch(/after repair attempt/i);
    }
  });

  test('extractWithRepair handles maxRepairAttempts 0, -1, and NaN cleanly', async () => {
    const schema = z.object({ title: z.string().min(1) });

    const zeroModel = new MockLanguageModelV4({
      doGenerate: [makeMockTextResult('invalid json')],
    });
    let zeroError: unknown;
    try {
      await extractWithRepair({
        model: zeroModel,
        schema,
        prompt: 'Extract title.',
        maxRepairAttempts: 0,
      });
    } catch (error: unknown) {
      zeroError = error;
    }
    expect(zeroModel.doGenerateCalls.length).toBe(1);
    expect(zeroError).toBeInstanceOf(AppException);
    if (zeroError instanceof AppException) {
      expect(zeroError.statusCode).toBe(502);
      expect(zeroError.message).not.toMatch(/after repair attempt/i);
    }

    const negModel = new MockLanguageModelV4({
      doGenerate: [makeMockTextResult('invalid json')],
    });
    let negError: unknown;
    try {
      await extractWithRepair({
        model: negModel,
        schema,
        prompt: 'Extract title.',
        maxRepairAttempts: -1,
      });
    } catch (error: unknown) {
      negError = error;
    }
    expect(negModel.doGenerateCalls.length).toBe(1);
    expect(negError).toBeInstanceOf(AppException);
    if (negError instanceof AppException) {
      expect(negError.statusCode).toBe(502);
      expect(negError.message).not.toMatch(/after repair attempt/i);
    }

    const nanModel = new MockLanguageModelV4({
      doGenerate: [
        makeMockTextResult('invalid json'),
        makeMockTextResult('{"title":"Recovered"}'),
      ],
    });
    const recovered = await extractWithRepair({
      model: nanModel,
      schema,
      prompt: 'Extract title.',
      maxRepairAttempts: Number.NaN,
    });
    expect(recovered).toEqual({ title: 'Recovered' });
    expect(nanModel.doGenerateCalls.length).toBe(2);
  });

  test('extractWithRepair sanitizes upstream generateText errors without leaking secrets', async () => {
    const schema = z.object({ title: z.string().min(1) });
    const failingModel = new MockLanguageModelV4({
      provider: 'openai-compatible.chat',
      doGenerate: async () => {
        throw makeUpstreamError(
          'Request to https://secret-gateway.internal/v1 failed with Bearer sk-ultra-secret',
          {
            statusCode: 429,
            url: 'https://secret-gateway.internal/v1/chat/completions',
            responseBody: '{"error":"rate limit for sk-ultra-secret"}',
          },
        );
      },
    });

    let caught: unknown;
    try {
      await extractWithRepair({
        model: failingModel,
        schema,
        prompt: 'Extract title with private-prompt-data.',
      });
    } catch (error: unknown) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(AppException);
    if (caught instanceof AppException) {
      expect(caught.statusCode).toBe(429);
      expect(caught.message).toBe(
        'AI provider (openai-compatible.chat) rate limit exceeded (HTTP 429).',
      );
      expect(caught.message).not.toContain('sk-ultra-secret');
      expect(caught.message).not.toContain('secret-gateway.internal');
      expect(caught.message).not.toContain('private-prompt-data');
    }
  });

  test('extractWithRepair retries on tool-calls finishReason, sends explicit instructions, and forwards abortSignal', async () => {
    const schema = z.object({
      title: z.string().min(1),
      amount: z.number().positive(),
    });
    const controller = new AbortController();
    const seenSignals: Array<AbortSignal | undefined> = [];
    const seenSystemPrompts: string[] = [];
    const seenUserPrompts: string[] = [];
    let callIndex = 0;

    const model = new MockLanguageModelV4({
      doGenerate: async (callOptions) => {
        seenSignals.push(callOptions.abortSignal);
        const systemEntry = callOptions.prompt.find((entry) => entry.role === 'system');
        seenSystemPrompts.push(systemEntry !== undefined ? String(systemEntry.content) : '');
        const userEntry = callOptions.prompt.find((entry) => entry.role === 'user');
        seenUserPrompts.push(
          userEntry !== undefined && Array.isArray(userEntry.content)
            ? userEntry.content
                .map((part) => (part.type === 'text' ? part.text : ''))
                .join('\n')
            : '',
        );

        callIndex += 1;
        if (callIndex === 1) {
          return makeMockToolCallResult();
        }
        return makeMockTextResult('{"title":"PO Kopi","amount":300000}');
      },
    });

    const output = await extractWithRepair({
      model,
      schema,
      system: 'Custom extractor hint.',
      prompt: 'Extract PO draft.',
      abortSignal: controller.signal,
    });

    expect(output).toEqual({ title: 'PO Kopi', amount: 300000 });
    expect(model.doGenerateCalls.length).toBe(2);
    expect(seenSignals[0]).toBe(controller.signal);
    expect(seenSignals[1]).toBe(controller.signal);
    expect(seenSystemPrompts[0]).toContain('Custom extractor hint.');
    expect(seenSystemPrompts[0]).toMatch(/single raw json object/i);
    expect(seenSystemPrompts[0]).toMatch(/do not call any tools/i);
    expect(seenUserPrompts[1]).toMatch(/attempted to call a tool/i);
    expect(seenUserPrompts[1]).toMatch(/do not call any tools/i);

    let timeoutSignalSeen: AbortSignal | undefined;
    const timeoutModel = new MockLanguageModelV4({
      doGenerate: async (callOptions) => {
        timeoutSignalSeen = callOptions.abortSignal;
        return makeMockTextResult('{"title":"PO","amount":100}');
      },
    });
    const timedOutput = await extractWithRepair({
      model: timeoutModel,
      schema,
      prompt: 'Extract PO draft.',
      abortSignal: controller.signal,
      timeoutMs: 5000,
    });
    expect(timedOutput).toEqual({ title: 'PO', amount: 100 });
    expect(timeoutSignalSeen).toBeInstanceOf(AbortSignal);
    expect(timeoutSignalSeen).not.toBe(controller.signal);
    expect(timeoutSignalSeen?.aborted).toBe(false);
  });

  test('extractWithRepair retries on empty text and returns 502 when tool-calls persist', async () => {
    const schema = z.object({ title: z.string().min(1) });

    const emptyThenValid = new MockLanguageModelV4({
      doGenerate: [makeMockTextResult('   '), makeMockTextResult('{"title":"OK"}')],
    });
    const recovered = await extractWithRepair({
      model: emptyThenValid,
      schema,
      prompt: 'Extract title.',
    });
    expect(recovered).toEqual({ title: 'OK' });
    expect(emptyThenValid.doGenerateCalls.length).toBe(2);

    const persistentToolCalls = new MockLanguageModelV4({
      doGenerate: [makeMockToolCallResult(), makeMockToolCallResult()],
    });
    let caught: unknown;
    try {
      await extractWithRepair({
        model: persistentToolCalls,
        schema,
        prompt: 'Extract title.',
      });
    } catch (error: unknown) {
      caught = error;
    }
    expect(persistentToolCalls.doGenerateCalls.length).toBe(2);
    expect(caught).toBeInstanceOf(AppException);
    if (caught instanceof AppException) {
      expect(caught.statusCode).toBe(502);
      expect(caught.message).toMatch(/attempted to call a tool/i);
    }
  });
});
