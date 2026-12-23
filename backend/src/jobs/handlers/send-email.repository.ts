import { z } from 'zod';
import { approvalActionTypeSchema } from '../../modules/approvals/approvals.request.js';
import { getJobSqlClient } from '../job-queue.js';
import { createBunSqlExecutor, createPostgresJobQueue } from '../postgres-job-queue.js';
import type { SendEmailRepository } from './send-email.dto.js';

const contactEmailRowSchema = z.object({
  action_type: approvalActionTypeSchema,
  title: z.string(),
  payload: z.record(z.string(), z.unknown()),
  total_amount: z.coerce.number().nullable(),
  workspace_name: z.string(),
  contact_name: z.string().nullable(),
  contact_email: z.string().nullable(),
  owner_email: z.string().nullable(),
  gmail_email: z.string().nullable(),
  gmail_refresh_token: z.string().nullable(),
  already_handled: z.boolean(),
});

const ownerEmailRowSchema = z.object({
  title: z.string(),
  body: z.string(),
  owner_email: z.string().nullable(),
  notify_email: z.boolean(),
  already_sent: z.boolean(),
});

const idRowSchema = z.object({ id: z.string() });

export function createPostgresSendEmailRepository(): SendEmailRepository {
  return {
    async findContactEmail(job) {
      const rows = await createBunSqlExecutor(getJobSqlClient()).query(
        `select d.action_type, d.title, d.payload, d.total_amount,
                w.name as workspace_name,
                c.name as contact_name, c.email as contact_email,
                u.email as owner_email,
                g.email as gmail_email,
                g.refresh_token_encrypted as gmail_refresh_token,
                exists (
                  select 1 from public.audit_logs a
                  where a.user_id = d.user_id
                    and a.workspace_id = d.workspace_id
                    and a.entity_id = d.id
                    and a.event in ('email_sent', 'email_skipped')
                ) as already_handled
         from public.action_drafts d
         join public.workspaces w on w.id = d.workspace_id and w.owner_id = d.user_id
         join auth.users u on u.id = d.user_id
         left join public.gmail_connections g on g.user_id = d.user_id
         left join public.contacts c
           on c.id = d.contact_id and c.user_id = d.user_id and c.workspace_id = d.workspace_id
         where d.id = $1
           and d.user_id = $2
           and d.workspace_id = $3
           and d.status = 'executed'`,
        [job.draft_id, job.user_id, job.workspace_id],
      );
      return rows[0] === undefined ? null : contactEmailRowSchema.parse(rows[0]);
    },

    async findOwnerEmail(job) {
      const rows = await createBunSqlExecutor(getJobSqlClient()).query(
        `select n.title, n.body, u.email as owner_email,
                coalesce(p.notify_email, false) as notify_email,
                n.email_message_id is not null as already_sent
         from public.notifications n
         join auth.users u on u.id = n.user_id
         left join public.profiles p on p.id = n.user_id
         where n.id = $1
           and n.user_id = $2
           and n.workspace_id = $3`,
        [job.notification_id, job.user_id, job.workspace_id],
      );
      return rows[0] === undefined ? null : ownerEmailRowSchema.parse(rows[0]);
    },

    async recordContactResult(job, result) {
      await getJobSqlClient().begin(async (sql) => {
        const tx = createBunSqlExecutor(sql);
        await tx.query(
          `insert into public.audit_logs (user_id, workspace_id, entity_type, entity_id, event, metadata)
           values ($1, $2, 'action_draft', $3, $4, $5::jsonb)`,
          [job.user_id, job.workspace_id, job.draft_id, result.event, JSON.stringify(result.metadata)],
        );
        const rows = await tx.query(
          `insert into public.notifications (user_id, workspace_id, action_draft_id, channel, title, body)
           values ($1, $2, $3, 'in_app', $4, $5)
           returning id`,
          [job.user_id, job.workspace_id, job.draft_id, result.title, result.body],
        );
        if (result.event === 'email_sent') {
          await createPostgresJobQueue(tx).enqueueSendEmail({
            draft_id: job.draft_id,
            user_id: job.user_id,
            workspace_id: job.workspace_id,
            notification_id: idRowSchema.parse(rows[0]).id,
          });
        }
      });
    },

    async recordOwnerEmailSent(job, messageId) {
      await createBunSqlExecutor(getJobSqlClient()).query(
        `update public.notifications
         set channel = 'both', email_message_id = $4, sent_at = now()
         where id = $1
           and user_id = $2
           and workspace_id = $3`,
        [job.notification_id, job.user_id, job.workspace_id, messageId],
      );
    },

    async updateProgress(jobId, workerId, progress) {
      await createPostgresJobQueue(createBunSqlExecutor(getJobSqlClient())).updateProgress(
        jobId,
        workerId,
        progress,
      );
    },
  };
}
