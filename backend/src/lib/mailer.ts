import { createTransport } from 'nodemailer';
import { env } from '../config/env.js';

const SMTP_TIMEOUT_MS = 30_000;

export interface OutgoingEmail {
  readonly to: string;
  readonly fromName: string;
  readonly replyTo?: string | undefined;
  readonly subject: string;
  readonly text: string;
  readonly messageKey: string;
}

export type SendEmail = (email: OutgoingEmail) => Promise<string>;

export const sendGmail: SendEmail = async (email) => {
  if (env.gmailUser === '' || env.gmailAppPassword === '') {
    throw new Error('Layanan email belum dikonfigurasi di server.');
  }

  const transport = createTransport({
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    auth: { user: env.gmailUser, pass: env.gmailAppPassword },
    connectionTimeout: SMTP_TIMEOUT_MS,
    greetingTimeout: SMTP_TIMEOUT_MS,
    socketTimeout: SMTP_TIMEOUT_MS,
  });

  const info = await transport.sendMail({
    from: { name: email.fromName, address: env.gmailUser },
    to: { name: '', address: email.to },
    ...(email.replyTo === undefined ? {} : { replyTo: email.replyTo }),
    subject: email.subject,
    text: email.text,
    messageId: `<${email.messageKey}@${env.gmailUser.split('@').at(-1)}>`,
    disableFileAccess: true,
    disableUrlAccess: true,
  });
  return info.messageId;
};
