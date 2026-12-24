import { useEffect, useRef, useState, type FormEvent, type RefObject } from 'react';

export const OTP_LENGTH = 6;
const RESEND_COOLDOWN_SECONDS = 60;

export interface UseAuthOtpStepOptions {
  readonly submitting: boolean;
  readonly errorMessage: string | null;
  readonly onVerify: (token: string) => Promise<void>;
  readonly onResend: () => Promise<boolean>;
  readonly onClearError: () => void;
}

export interface UseAuthOtpStepResult {
  readonly code: string;
  readonly cooldown: number;
  readonly inputRef: RefObject<HTMLInputElement | null>;
  readonly isCodeReady: boolean;
  readonly handleCodeChange: (nextValue: string) => void;
  readonly handleComplete: (completedCode: string) => void;
  readonly handleSubmit: (event: FormEvent<HTMLFormElement>) => void;
  readonly handleResend: () => Promise<void>;
}

export function useAuthOtpStep({
  submitting,
  errorMessage,
  onVerify,
  onResend,
  onClearError,
}: UseAuthOtpStepOptions): UseAuthOtpStepResult {
  const [code, setCode] = useState('');
  const [cooldown, setCooldown] = useState(RESEND_COOLDOWN_SECONDS);
  const inputRef = useRef<HTMLInputElement>(null);
  const lastAutoSubmittedRef = useRef<string | null>(null);

  useEffect(() => {
    if (cooldown <= 0) {
      return;
    }

    const timerId = window.setTimeout(() => {
      setCooldown((current) => (current > 0 ? current - 1 : 0));
    }, 1000);

    return () => {
      window.clearTimeout(timerId);
    };
  }, [cooldown]);

  const handleCodeChange = (nextValue: string) => {
    const digitsOnly = nextValue.replace(/\D/g, '').slice(0, OTP_LENGTH);
    setCode(digitsOnly);
    if (digitsOnly.length < OTP_LENGTH) {
      lastAutoSubmittedRef.current = null;
    }
    if (errorMessage !== null) {
      onClearError();
    }
  };

  const handleComplete = (completedCode: string) => {
    if (submitting || completedCode.length !== OTP_LENGTH) {
      return;
    }
    if (lastAutoSubmittedRef.current === completedCode) {
      return;
    }
    lastAutoSubmittedRef.current = completedCode;
    void onVerify(completedCode);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting || code.length !== OTP_LENGTH) {
      return;
    }
    lastAutoSubmittedRef.current = code;
    void onVerify(code);
  };

  const handleResend = async () => {
    const sent = await onResend();
    if (sent) {
      setCode('');
      lastAutoSubmittedRef.current = null;
      setCooldown(RESEND_COOLDOWN_SECONDS);
      inputRef.current?.focus();
    }
  };

  return {
    code,
    cooldown,
    inputRef,
    isCodeReady: code.length === OTP_LENGTH,
    handleCodeChange,
    handleComplete,
    handleSubmit,
    handleResend,
  };
}
