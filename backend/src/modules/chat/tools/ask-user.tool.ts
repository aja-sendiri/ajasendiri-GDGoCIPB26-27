import { tool } from 'ai';
import { z } from 'zod';

export const askUserOptionSchema = z.object({
  label: z.string().trim().min(1, 'Label opsi wajib diisi.').max(120),
  description: z.string().trim().max(200).optional(),
});

export const askUserInputSchema = z.object({
  question: z.string().trim().min(1, 'Pertanyaan wajib diisi.').max(500),
  context: z.string().trim().max(500).optional(),
  options: z.array(askUserOptionSchema).max(6).optional(),
  allow_free_text: z.boolean().optional(),
});

export type AskUserOption = z.infer<typeof askUserOptionSchema>;

export interface AskUserPayload {
  readonly question: string;
  readonly context: string | null;
  readonly options: readonly AskUserOption[];
  readonly allow_free_text: boolean;
}

export interface AskUserToolContext {
  readonly onAskUserRequested?: ((payload: AskUserPayload) => void) | undefined;
}

export function createAskUserTool(context: AskUserToolContext = {}) {
  return tool({
    description:
      'Mengajukan pertanyaan klarifikasi terstruktur kepada pengguna bila informasi belum cukup atau membutuhkan pilihan pengguna sebelum melanjutkan.',
    inputSchema: askUserInputSchema,
    execute: async (input) => {
      const parsed = askUserInputSchema.safeParse(input);
      if (!parsed.success) {
        const firstIssue = parsed.error.issues[0];
        return {
          ok: false,
          error:
            firstIssue !== undefined
              ? firstIssue.message
              : 'Parameter pertanyaan tidak valid.',
        };
      }

      const payload: AskUserPayload = {
        question: parsed.data.question,
        context: parsed.data.context ?? null,
        options: parsed.data.options ?? [],
        allow_free_text: parsed.data.allow_free_text ?? true,
      };

      context.onAskUserRequested?.(payload);

      return {
        ok: true,
        question: payload.question,
        context: payload.context,
        options: payload.options,
        allow_free_text: payload.allow_free_text,
      };
    },
  });
}
