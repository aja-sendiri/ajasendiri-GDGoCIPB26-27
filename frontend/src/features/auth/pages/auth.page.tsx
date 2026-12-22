import { useMemo, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { AlertCircleIcon, MoonIcon, ShieldCheckIcon, SunIcon } from 'lucide-react';
import { SupabaseConfigNotice } from '@/components/auth/SupabaseConfigNotice';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { useAuth } from '@/context/auth-context';
import type { ThemeMode } from '@/hooks/useTheme';
import { sendEmailOtp, signInWithGoogle, verifyEmailOtp } from '@/lib/auth-actions';
import { getSafeRedirectPath } from '@/lib/auth-redirect';
import { supabase } from '@/lib/supabase';
import authHero from '@/assets/auth-hero.jpg';
import { AuthOtpStep } from '../components/auth-otp-step';
import { AuthVisualPanel } from '../components/auth-visual-panel';

type AuthStep = 'email' | 'otp';

export interface AuthPageProps {
  readonly theme?: ThemeMode;
  readonly onToggleTheme?: () => void;
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="size-4 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09Z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23Z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09A6.97 6.97 0 0 1 5.48 12c0-.72.13-1.43.36-2.09V7.07H2.18A11 11 0 0 0 1 12c0 1.78.43 3.45 1.18 4.93l3.66-2.84Z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38Z"
      />
    </svg>
  );
}

export function AuthPage({ theme, onToggleTheme }: AuthPageProps) {
  const { isConfigured } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [step, setStep] = useState<AuthStep>('email');
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);

  const safeNext = useMemo(() => {
    const fromState = getSafeRedirectPath(location.state, '');
    if (fromState !== '') {
      return fromState;
    }

    const queryNext = new URLSearchParams(location.search).get('next');
    return getSafeRedirectPath(queryNext, '/');
  }, [location.search, location.state]);

  if (!isConfigured || supabase === null) {
    return <SupabaseConfigNotice />;
  }

  const isDark = theme === 'dark';
  const normalizedEmail = email.trim();

  const handleSendOtp = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitting(true);
    setErrorMessage(null);
    setNoticeMessage(null);

    try {
      const { error } = await sendEmailOtp(normalizedEmail, safeNext);
      if (error !== null) {
        setErrorMessage(error.message);
        return;
      }

      setStep('otp');
    } catch (error: unknown) {
      const fallbackMessage = 'Could not send verification email. Please try again.';
      setErrorMessage(
        error instanceof Error && error.message !== '' ? error.message : fallbackMessage,
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendOtp = async (): Promise<boolean> => {
    setSubmitting(true);
    setErrorMessage(null);
    setNoticeMessage(null);

    try {
      const { error } = await sendEmailOtp(normalizedEmail, safeNext);
      if (error !== null) {
        setErrorMessage(error.message);
        return false;
      }

      setNoticeMessage('A new verification code has been sent.');
      return true;
    } catch (error: unknown) {
      const fallbackMessage = 'Could not resend verification code. Please try again.';
      setErrorMessage(
        error instanceof Error && error.message !== '' ? error.message : fallbackMessage,
      );
      return false;
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = async (token: string) => {
    setSubmitting(true);
    setErrorMessage(null);
    setNoticeMessage(null);

    try {
      const { data, error } = await verifyEmailOtp(normalizedEmail, token);
      if (error !== null) {
        setErrorMessage(error.message);
        return;
      }

      if (data.session !== null) {
        navigate(safeNext, { replace: true });
        return;
      }

      setErrorMessage('Verification succeeded, but no session was created. Please try again.');
    } catch (error: unknown) {
      const fallbackMessage = 'Invalid or expired verification code.';
      setErrorMessage(
        error instanceof Error && error.message !== '' ? error.message : fallbackMessage,
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setSubmitting(true);
    setErrorMessage(null);
    setNoticeMessage(null);

    try {
      const { error } = await signInWithGoogle(safeNext);
      if (error !== null) {
        setErrorMessage(error.message);
        setSubmitting(false);
      }
    } catch (error: unknown) {
      const fallbackMessage = 'Could not start Google sign-in. Please try again.';
      setErrorMessage(
        error instanceof Error && error.message !== '' ? error.message : fallbackMessage,
      );
      setSubmitting(false);
    }
  };

  const handleClearError = () => {
    setErrorMessage(null);
  };

  const handleChangeEmail = () => {
    setStep('email');
    setErrorMessage(null);
    setNoticeMessage(null);
  };

  return (
    <div className="min-h-svh w-full bg-background">
      <div className="mx-auto flex min-h-svh w-full max-w-[1440px] flex-col px-6 sm:px-8 lg:px-10">
        <header className="flex h-16 w-full shrink-0 items-center justify-between">
          <Link
            to="/auth"
            className="inline-flex items-center gap-2.5 rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <ShieldCheckIcon className="size-4" />
            </span>
            <span className="font-heading text-lg font-semibold tracking-tight text-foreground">
              Artha
            </span>
          </Link>

          {onToggleTheme !== undefined ? (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-11 sm:size-9"
              onClick={onToggleTheme}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              aria-pressed={isDark}
            >
              {isDark ? <SunIcon /> : <MoonIcon />}
            </Button>
          ) : null}
        </header>

        <main className="grid flex-1 grid-cols-1 items-center gap-8 pb-8 lg:grid-cols-2 lg:gap-12 lg:pb-10">
          <div className="order-2 lg:order-1">
            <AuthVisualPanel imageSrc={authHero} />
          </div>

          <section
            aria-label={step === 'email' ? 'Sign in form' : 'Email verification form'}
            className="order-1 flex flex-col items-center justify-center py-6 lg:order-2 lg:py-0"
          >
            {step === 'otp' ? (
              <AuthOtpStep
                email={normalizedEmail}
                submitting={submitting}
                errorMessage={errorMessage}
                noticeMessage={noticeMessage}
                onVerify={handleVerifyOtp}
                onResend={handleResendOtp}
                onChangeEmail={handleChangeEmail}
                onClearError={handleClearError}
              />
            ) : (
              <div className="flex w-full max-w-sm flex-col gap-6">
                <div className="space-y-2 text-center">
                  <h1 className="font-heading text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
                    Sign in to Artha
                  </h1>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    Your calm workspace for reviewing and approving SMB operations.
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

                <div className="flex flex-col gap-4">
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    className="h-11 w-full"
                    disabled={submitting}
                    onClick={() => {
                      void handleGoogleSignIn();
                    }}
                  >
                    <GoogleMark />
                    <span>Continue with Google</span>
                  </Button>

                  <div className="flex items-center gap-3 text-xs font-medium tracking-wider text-muted-foreground uppercase">
                    <Separator className="flex-1" />
                    <span>or</span>
                    <Separator className="flex-1" />
                  </div>

                  <form
                    className="flex flex-col gap-3.5"
                    onSubmit={(event) => {
                      void handleSendOtp(event);
                    }}
                  >
                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="auth-email" className="sr-only">
                        Email
                      </label>
                      <Input
                        id="auth-email"
                        type="email"
                        autoComplete="email"
                        placeholder="Enter your email"
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                        disabled={submitting}
                        className="h-11"
                        required
                      />
                    </div>

                    <Button
                      type="submit"
                      size="lg"
                      className="mt-1 h-11 w-full"
                      disabled={submitting}
                    >
                      {submitting ? 'Sending code...' : 'Continue with email'}
                    </Button>
                  </form>
                </div>

                <p className="text-center text-xs leading-relaxed text-muted-foreground">
                  We will send a 6-digit verification code to your email.
                </p>
              </div>
            )}
          </section>
        </main>
      </div>
    </div>
  );
}
