import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { generateText, Output, type LanguageModel } from 'ai';
import type { z } from 'zod';
import { env } from '../config/env.js';

export function getGeminiModel(modelId = env.GEMINI_MODEL): LanguageModel {
  if (!env.GOOGLE_GENERATIVE_AI_API_KEY) {
    throw new Error(
      'Missing GOOGLE_GENERATIVE_AI_API_KEY in environment variables.',
    );
  }

  const google = createGoogleGenerativeAI({
    apiKey: env.GOOGLE_GENERATIVE_AI_API_KEY,
  });

  return google(modelId);
}

export interface ExtractStructuredParams<TSchema extends z.ZodType> {
  schema: TSchema;
  prompt: string;
  system?: string | undefined;
  modelId?: string | undefined;
}

export async function extractStructured<TSchema extends z.ZodType>(
  params: ExtractStructuredParams<TSchema>,
): Promise<z.infer<TSchema>> {
  const model = getGeminiModel(params.modelId);

  const result = await generateText({
    model,
    prompt: params.prompt,
    ...(params.system !== undefined ? { system: params.system } : {}),
    output: Output.object({
      schema: params.schema,
    }),
  });

  return result.output as z.infer<TSchema>;
}
