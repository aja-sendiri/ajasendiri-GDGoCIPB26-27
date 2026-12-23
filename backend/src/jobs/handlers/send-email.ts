import { z } from 'zod';
import { GmailReconnectError } from '../../lib/google-oauth.js';
import { sendEmail, type OutgoingEmail, type SendEmail } from '../../lib/mailer.js';
import type { SendEmailJobPayload } from '../job-queue.dto.js';
import { sanitizeJobError } from '../postgres-job-queue.js';
import type { JobHandler, JobHandlerContext } from '../worker-runner.js';
import { buildContactEmail } from './send-email.content.js';
import type { SendEmailRepository } from './send-email.dto.js';
import { createPostgresSendEmailRepository } from './send-email.repository.js';

const payloadSchema = z.object({
  draft_id: z.uuid(),
  user_id: z.uuid(),
  workspace_id: z.uuid(),
  notification_id: z.uuid().optional(),
});

const emailSchema = z.string().trim().pipe(z.email());

function parseEmail(value: string | null): string | undefined {
  return emailSchema.safeParse(value).data;
}

async function recordAfterSend(record: () => Promise<void>): Promise<void> {
  try {
    await record();
  } catch (error: unknown) {
    console.error('Email sent but its result was not recorded:', sanitizeJobError(error));
  }
}

async function sendContactEmail(
  { job, workerId, signal }: JobHandlerContext,
  payload: SendEmailJobPayload,
  repo: SendEmailRepository,
  send: SendEmail,
): Promise<void> {
  const context = await repo.findContactEmail(payload);
  if (context === null || context.already_handled) return;

  const to = parseEmail(context.contact_email);
  const content = buildContactEmail(context);
  if (to === undefined || content === null) {
    const reason =
      to === undefined
        ? 'kontak tidak punya alamat email yang valid'
        : 'isi email pada draf belum lengkap';
    await repo.recordContactResult(payload, {
      event: 'email_skipped',
      metadata: { reason },
      title: 'Email tidak terkirim',
      body: `Email untuk draf "${context.title}" tidak terkirim karena ${reason}.`,
    });
    return;
  }

  const email: OutgoingEmail = {
    to,
    fromName: context.workspace_name,
    ...(context.gmail_email !== null && context.gmail_refresh_token !== null
      ? {
          gmail: {
            email: context.gmail_email,
            refreshTokenEncrypted: context.gmail_refresh_token,
          },
        }
      : { replyTo: parseEmail(context.owner_email) }),
    ...content,
    messageKey: job.id,
  };
  await repo.updateProgress(job.id, workerId, 70);
  signal.throwIfAborted();

  let messageId: string;
  try {
    messageId = await send(email);
  } catch (error: unknown) {
    if (job.attempts >= job.max_attempts) {
      await repo.recordContactResult(payload, {
        event: 'email_failed',
        metadata: { reason: sanitizeJobError(error) },
        title: 'Email gagal terkirim',
        body: `Email untuk draf "${context.title}" gagal terkirim setelah ${job.attempts} kali percobaan. ${error instanceof GmailReconnectError ? error.message : 'Draf tetap tersimpan.'}`,
      });
    }
    throw error;
  }

  await recordAfterSend(() =>
    repo.recordContactResult(payload, {
      event: 'email_sent',
      metadata: { message_id: messageId },
      title: 'Email terkirim',
      body: `Email untuk draf "${context.title}" sudah terkirim ke ${context.contact_name ?? to}.`,
    }),
  );
}

async function sendOwnerEmail(
  { job, workerId, signal }: JobHandlerContext,
  payload: SendEmailJobPayload,
  repo: SendEmailRepository,
  send: SendEmail,
): Promise<void> {
  const context = await repo.findOwnerEmail(payload);
  const to = parseEmail(context?.owner_email ?? null);
  if (context === null || to === undefined || !context.notify_email || context.already_sent) return;

  await repo.updateProgress(job.id, workerId, 70);
  signal.throwIfAborted();
  const messageId = await send({
    to,
    fromName: 'Artha',
    subject: context.title,
    text: context.body,
    messageKey: job.id,
  });
  await recordAfterSend(() => repo.recordOwnerEmailSent(payload, messageId));
}

export function createSendEmailJobHandler(
  repo: SendEmailRepository = createPostgresSendEmailRepository(),
  send: SendEmail = sendEmail,
): JobHandler {
  return async (context) => {
    const parsed = payloadSchema.safeParse(context.job.payload);
    if (!parsed.success) {
      throw new Error('Invalid send_email job payload.');
    }

    await repo.updateProgress(context.job.id, context.workerId, 30);
    const deliver = parsed.data.notification_id === undefined ? sendContactEmail : sendOwnerEmail;
    await deliver(context, parsed.data, repo, send);
  };
}
