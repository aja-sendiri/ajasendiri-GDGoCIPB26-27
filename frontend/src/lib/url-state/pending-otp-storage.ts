import { parseAsStringLiteral } from 'nuqs';
import { getSafeRedirectPath } from '@/lib/auth-redirect';

export const PENDING_OTP_STORAGE_KEY = 'artha:pending-otp:v1';
export const PENDING_OTP_STORAGE_VERSION = 1;
export const PENDING_OTP_TTL_MS = 10 * 60 * 1000;
export const OTP_SESSION_EXPIRED_NOTICE =
  'Sesi verifikasi sudah berakhir. Silakan masukkan ulang email Anda.';

export const AUTH_STEPS = ['email', 'otp'] as const;
export type AuthStep = (typeof AUTH_STEPS)[number];

export const authStepParser = parseAsStringLiteral(AUTH_STEPS)
  .withDefault('email')
  .withOptions({ clearOnDefault: true, history: 'replace' });

export interface PendingOtpEntry {
  readonly version: typeof PENDING_OTP_STORAGE_VERSION;
  readonly email: string;
  readonly expiresAt: number;
  readonly nextPath: string;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface ResolvedAuthStepState {
  readonly activeStep: AuthStep;
  readonly activeEmail: string;
  readonly shouldClearStepParam: boolean;
  readonly expiredNotice: string | null;
}

const BASIC_EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isValidEmail(value: string): boolean {
  return value.length > 0 && value.length <= 254 && BASIC_EMAIL_PATTERN.test(value);
}

function resolveStorage(override?: StorageLike | null): StorageLike | null {
  if (override !== undefined) {
    return override;
  }
  try {
    if (typeof window === 'undefined') {
      return null;
    }
    return window.sessionStorage;
  } catch {
    return null;
  }
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function clearPendingOtp(storageOverride?: StorageLike | null): void {
  const storage = resolveStorage(storageOverride);
  if (storage === null) {
    return;
  }
  try {
    storage.removeItem(PENDING_OTP_STORAGE_KEY);
  } catch {
    return;
  }
}

export function savePendingOtp(
  email: string,
  nextPath: string,
  now: number = Date.now(),
  storageOverride?: StorageLike | null,
): PendingOtpEntry | null {
  const normalizedEmail = email.trim();
  if (!isValidEmail(normalizedEmail) || !Number.isFinite(now)) {
    return null;
  }

  const entry: PendingOtpEntry = {
    version: PENDING_OTP_STORAGE_VERSION,
    email: normalizedEmail,
    expiresAt: now + PENDING_OTP_TTL_MS,
    nextPath: getSafeRedirectPath(nextPath, '/'),
  };

  const storage = resolveStorage(storageOverride);
  if (storage === null) {
    return null;
  }

  try {
    storage.setItem(PENDING_OTP_STORAGE_KEY, JSON.stringify(entry));
    return entry;
  } catch {
    return null;
  }
}

export function readPendingOtp(
  now: number = Date.now(),
  storageOverride?: StorageLike | null,
): PendingOtpEntry | null {
  if (!Number.isFinite(now)) {
    return null;
  }

  const storage = resolveStorage(storageOverride);
  if (storage === null) {
    return null;
  }

  let raw: string | null;
  try {
    raw = storage.getItem(PENDING_OTP_STORAGE_KEY);
  } catch {
    return null;
  }

  if (raw === null || raw === '') {
    return null;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    clearPendingOtp(storage);
    return null;
  }

  if (!isPlainRecord(parsed)) {
    clearPendingOtp(storage);
    return null;
  }

  const version = parsed.version;
  const email = parsed.email;
  const expiresAt = parsed.expiresAt;
  const nextPath = parsed.nextPath;

  if (
    version !== PENDING_OTP_STORAGE_VERSION ||
    typeof email !== 'string' ||
    typeof expiresAt !== 'number' ||
    !Number.isFinite(expiresAt)
  ) {
    clearPendingOtp(storage);
    return null;
  }

  const normalizedEmail = email.trim();
  if (!isValidEmail(normalizedEmail)) {
    clearPendingOtp(storage);
    return null;
  }

  if (expiresAt <= now) {
    clearPendingOtp(storage);
    return null;
  }

  return {
    version: PENDING_OTP_STORAGE_VERSION,
    email: normalizedEmail,
    expiresAt,
    nextPath: getSafeRedirectPath(nextPath, '/'),
  };
}

export function resolveAuthStepState(
  urlStep: AuthStep,
  pendingOtp: PendingOtpEntry | null,
  localEmail = '',
): ResolvedAuthStepState {
  if (urlStep !== 'otp') {
    return {
      activeStep: 'email',
      activeEmail: localEmail.trim(),
      shouldClearStepParam: false,
      expiredNotice: null,
    };
  }

  if (pendingOtp !== null) {
    return {
      activeStep: 'otp',
      activeEmail: pendingOtp.email,
      shouldClearStepParam: false,
      expiredNotice: null,
    };
  }

  const trimmedLocalEmail = localEmail.trim();
  if (isValidEmail(trimmedLocalEmail)) {
    return {
      activeStep: 'otp',
      activeEmail: trimmedLocalEmail,
      shouldClearStepParam: false,
      expiredNotice: null,
    };
  }

  return {
    activeStep: 'email',
    activeEmail: '',
    shouldClearStepParam: true,
    expiredNotice: OTP_SESSION_EXPIRED_NOTICE,
  };
}
