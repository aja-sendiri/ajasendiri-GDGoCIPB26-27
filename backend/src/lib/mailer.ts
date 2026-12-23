import { createTransport, type SendMailOptions } from 'nodemailer';
import { env } from '../config/env.js';
import { decryptSecret } from './crypto.js';
import { sendGmailApiMessage } from './google-oauth.js';

const SMTP_TIMEOUT_MS = 30_000;

export interface ConnectedGmail {
  readonly email: string;
  readonly refreshTokenEncrypted: string;
}

export interface OutgoingEmail {
  readonly to: string;
  readonly fromName: string;
  readonly replyTo?: string | undefined;
  readonly subject: string;
  readonly text: string;
  readonly messageKey: string;
  readonly gmail?: ConnectedGmail | undefined;
}

export type SendEmail = (email: OutgoingEmail) => Promise<string>;

function toMessage(email: OutgoingEmail, address: string): SendMailOptions {
  return {
    from: { name: email.fromName, address },
    to: { name: '', address: email.to },
    ...(email.replyTo === undefined ? {} : { replyTo: email.replyTo }),
    subject: email.subject,
    text: email.text,
    messageId: `<${email.messageKey}@${address.split('@').at(-1)}>`,
    disableFileAccess: true,
    disableUrlAccess: true,
  };
}

async function sendFromConnectedGmail(email: OutgoingEmail, gmail: ConnectedGmail): Promise<string> {
  const composer = createTransport({ streamTransport: true, buffer: true, newline: 'windows' });
  const { message } = await composer.sendMail(toMessage(email, gmail.email));
  if (!Buffer.isBuffer(message)) throw new Error('Email message could not be composed.');
  return sendGmailApiMessage(decryptSecret(gmail.refreshTokenEncrypted), message);
}

async function sendFromArtha(email: OutgoingEmail): Promise<string> {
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
  const info = await transport.sendMail(toMessage(email, env.gmailUser));
  return info.messageId;
}

export const sendEmail: SendEmail = (email) =>
  email.gmail === undefined ? sendFromArtha(email) : sendFromConnectedGmail(email, email.gmail);
