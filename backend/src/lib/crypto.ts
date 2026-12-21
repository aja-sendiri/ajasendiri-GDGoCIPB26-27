import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { env } from '../config/env.js';

const ENCRYPTION_VERSION = 'v1';
const ALGORITHM = 'aes-256-gcm';
const KEY_BYTES = 32;
const IV_BYTES = 12;
const TAG_BYTES = 16;
const HEX_KEY_PATTERN = /^[0-9a-fA-F]{64}$/;
const BASE64_KEY_PATTERN = /^[A-Za-z0-9+/]+={0,2}$/;
const BASE64URL_PATTERN = /^[A-Za-z0-9_-]+$/;

export function parseEncryptionKey(raw: string): Buffer {
  const trimmed = raw.trim();
  if (HEX_KEY_PATTERN.test(trimmed)) {
    return Buffer.from(trimmed, 'hex');
  }

  if (!BASE64_KEY_PATTERN.test(trimmed)) {
    throw new Error(
      'APP_ENCRYPTION_KEY must decode to exactly 32 bytes from 64-char hex or canonical base64.',
    );
  }

  const decoded = Buffer.from(trimmed, 'base64');
  if (decoded.length !== KEY_BYTES || decoded.toString('base64') !== trimmed) {
    throw new Error(
      'APP_ENCRYPTION_KEY must decode to exactly 32 bytes from 64-char hex or canonical base64.',
    );
  }

  return decoded;
}

function resolveKey(keyRaw: string | undefined): Buffer {
  const raw = keyRaw ?? env.appEncryptionKey;
  if (raw.trim() === '') {
    throw new Error('APP_ENCRYPTION_KEY is not configured.');
  }
  return parseEncryptionKey(raw);
}

function decodeCanonicalBase64Url(segment: string, label: string, allowEmpty: boolean): Buffer {
  if (segment === '') {
    if (allowEmpty) {
      return Buffer.alloc(0);
    }
    throw new Error(`Invalid encrypted secret ${label}.`);
  }

  if (!BASE64URL_PATTERN.test(segment)) {
    throw new Error(`Invalid encrypted secret ${label}.`);
  }

  const decoded = Buffer.from(segment, 'base64url');
  if (decoded.toString('base64url') !== segment) {
    throw new Error(`Invalid encrypted secret ${label}.`);
  }

  return decoded;
}

export function encryptSecret(plaintext: string, keyRaw?: string): string {
  const key = resolveKey(keyRaw);
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, key, iv, { authTagLength: TAG_BYTES });
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();

  return [
    ENCRYPTION_VERSION,
    iv.toString('base64url'),
    tag.toString('base64url'),
    ciphertext.toString('base64url'),
  ].join(':');
}

export function decryptSecret(encoded: string, keyRaw?: string): string {
  const parts = encoded.split(':');
  if (parts.length !== 4) {
    throw new Error('Invalid encrypted secret format.');
  }

  const [version, ivPart, tagPart, cipherPart] = parts;
  if (
    version !== ENCRYPTION_VERSION ||
    ivPart === undefined ||
    tagPart === undefined ||
    cipherPart === undefined
  ) {
    throw new Error('Invalid encrypted secret version or structure.');
  }

  const iv = decodeCanonicalBase64Url(ivPart, 'IV', false);
  if (iv.length !== IV_BYTES) {
    throw new Error('Invalid encrypted secret IV length.');
  }

  const tag = decodeCanonicalBase64Url(tagPart, 'auth tag', false);
  if (tag.length !== TAG_BYTES) {
    throw new Error('Invalid encrypted secret auth tag length.');
  }

  const ciphertext = decodeCanonicalBase64Url(cipherPart, 'ciphertext', true);
  const key = resolveKey(keyRaw);
  const decipher = createDecipheriv(ALGORITHM, key, iv, { authTagLength: TAG_BYTES });
  decipher.setAuthTag(tag);

  const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return plaintext.toString('utf8');
}

export function sha256Hex(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

export function safeTokenEqual(a: string, b: string): boolean {
  const digestA = createHash('sha256').update(a, 'utf8').digest();
  const digestB = createHash('sha256').update(b, 'utf8').digest();
  return timingSafeEqual(digestA, digestB);
}
