import { useEffect, useRef, useState, type FormEvent } from 'react';
import { REGEXP_ONLY_DIGITS } from 'input-otp';
import { AlertCircleIcon } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { InputOTP } from '@/components/ui/input-otp';

const OTP_LENGTH = 6;
const RESEND_COOLDOWN_SECONDS = 60;

export interface AuthOtpStepProps {
  readonly email: string;
  readonly submitting: boolean;
  readonly errorMessage: string | null;
  readonly noticeMessage: string | null;
  readonly onVerify: (token: string) => Promise<void>;
  readonly onResend: () => Promise<boolean>;
  readonly onChangeEmail: () => void;
  readonly onClearError: () => void;
}

export function AuthOtpStep({
  email,
  submitting,
  errorMessage,
  noticeMessage,
  onVerify,
  onResend,
  onChangeEmail,
  onClearError,
}: AuthOtpStepProps) {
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

  const isCodeReady = code.length === OTP_LENGTH;

  return (
    <div className="flex w-full max-w-sm flex-col gap-6">
      <div className="space-y-2 text-center">
        <h1 className="font-heading text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
          Check your email
        </h1>
        <p className="text-sm leading-relaxed text-muted-foreground">
          Enter the 6-digit code sent to <span className="font-medium text-foreground">{email}</span>.
        </p>
      </div>

      {errorMessage !== null ? (
        <Alert variant="destructive">
          <AlertCircleIcon />
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>
      ) : null}

      {noticeMessage !== null ? (
        <Alert role="status" aria-live="polite">
          <AlertDescription>{noticeMessage}</AlertDescription>
        </Alert>
      ) : null}

      <form className="flex flex-col gap-5" onSubmit={handleSubmit}>
        <div className="flex flex-col items-center gap-2">
          <label htmlFor="auth-otp-code" className="sr-only">
            6-digit verification code
          </label>
          <InputOTP
            ref={inputRef}
            id="auth-otp-code"
            maxLength={OTP_LENGTH}
            pattern={REGEXP_ONLY_DIGITS}
            inputMode="numeric"
            autoComplete="one-time-code"
            value={code}
            onChange={handleCodeChange}
            onComplete={handleComplete}
            isInvalid={errorMessage !== null}
            isDisabled={submitting}
            autoFocus
            pushPasswordManagerStrategy="none"
          >
            <InputOTP.Group>
              <InputOTP.Slot index={0} />
              <InputOTP.Slot index={1} />
              <InputOTP.Slot index={2} />
            </InputOTP.Group>
            <InputOTP.Separator />
            <InputOTP.Group>
              <InputOTP.Slot index={3} />
              <InputOTP.Slot index={4} />
              <InputOTP.Slot index={5} />
            </InputOTP.Group>
          </InputOTP>
        </div>

        <Button
          type="submit"
          size="lg"
          className="h-11 w-full"
          disabled={submitting || !isCodeReady}
        >
          {submitting ? 'Verifying...' : 'Verify code'}
        </Button>
      </form>

      <div className="flex flex-col items-center gap-2 text-sm text-muted-foreground">
        <Button
          type="button"
          variant="link"
          className="h-auto p-0 font-medium"
          disabled={submitting || cooldown > 0}
          onClick={() => {
            void handleResend();
          }}
        >
          {cooldown > 0 ? `Resend code in ${cooldown}s` : 'Resend code'}
        </Button>

        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-11 px-4 sm:h-9"
          disabled={submitting}
          onClick={onChangeEmail}
        >
          Use a different email
        </Button>
      </div>
    </div>
  );
}
