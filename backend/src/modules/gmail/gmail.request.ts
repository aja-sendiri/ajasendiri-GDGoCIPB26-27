import type { Context } from 'hono';
import { z } from 'zod';
import { AppException } from '../../exceptions/app-exception.js';
import type { ConnectGmailDto } from './gmail.dto.js';

const connectGmailSchema = z.object({
  code: z.string().min(1).max(2048),
  state: z.string().min(1).max(2048),
});

export async function parseConnectGmailRequest(c: Context): Promise<ConnectGmailDto> {
  const body: unknown = await c.req.json().catch(() => null);
  const parsed = connectGmailSchema.safeParse(body);
  if (!parsed.success) {
    throw new AppException(400, 'Data koneksi Gmail tidak valid.');
  }
  return parsed.data;
}
