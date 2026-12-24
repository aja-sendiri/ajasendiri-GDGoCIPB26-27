import { REGEXP_ONLY_DIGITS } from 'input-otp';
import { AlertCircleIcon } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { InputOTP } from '@/components/ui/input-otp';
import { OTP_LENGTH, useAuthOtpStep } from '../hooks/useAuthOtpStep';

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
  const {
    code,
    cooldown,
    inputRef,
    isCodeReady,
    handleCodeChange,
    handleComplete,
    handleSubmit,
    handleResend,
  } = useAuthOtpStep({
    submitting,
    errorMessage,
    onVerify,
    onResend,
    onClearError,
  });

  return (
    <div className="flex w-full max-w-sm flex-col gap-6">
      <div className="space-y-2 text-center">
        <h1 className="font-heading text-3xl font-normal tracking-tight text-foreground sm:text-4xl">
          Cek email Anda
        </h1>
        <p className="text-sm leading-relaxed text-muted-foreground">
          Masukkan kode 6 digit yang dikirim ke{' '}
          <span className="font-medium text-foreground">{email}</span>.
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
            Kode verifikasi 6 digit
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
          {submitting ? 'Mengecek kode...' : 'Verifikasi kode'}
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
          {cooldown > 0 ? `Kirim ulang dalam ${cooldown} detik` : 'Kirim ulang kode'}
        </Button>

        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-11 px-4 sm:h-9"
          disabled={submitting}
          onClick={onChangeEmail}
        >
          Ganti email
        </Button>
      </div>
    </div>
  );
}
