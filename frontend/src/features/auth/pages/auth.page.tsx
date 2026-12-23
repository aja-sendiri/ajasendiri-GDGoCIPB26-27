import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { useQueryState } from 'nuqs';
import { useOptimisticSearchParams } from 'nuqs/adapters/react-router/v8';
import { AlertCircleIcon, MoonIcon, ShieldCheckIcon, SunIcon } from 'lucide-react';
import { SupabaseConfigNotice } from '@/components/auth/SupabaseConfigNotice';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { useAuth } from '@/context/auth-context';
import type { ThemeMode } from '@/hooks/useTheme';
import { sendEmailOtp, signInWithGoogle, verifyEmailOtp } from '@/lib/auth-actions';
import { getSafeRedirectPath, resolvePublicRedirectTarget } from '@/lib/auth-redirect';
import { supabase } from '@/lib/supabase';
import {
  OTP_SESSION_EXPIRED_NOTICE,
  authStepParser,
  clearPendingOtp,
  readPendingOtp,
  resolveAuthStepState,
  savePendingOtp,
  type PendingOtpEntry,
} from '@/lib/url-state/pending-otp-storage';
import authHero from '@/assets/auth-hero.jpg';
import { AuthOtpStep } from '../components/auth-otp-step';
import { AuthVisualPanel } from '../components/auth-visual-panel';
import { GoogleMark } from '../components/google-mark';

export interface AuthPageProps {
  readonly theme?: ThemeMode;
  readonly onToggleTheme?: () => void;
}

export function AuthPage({ theme, onToggleTheme }: AuthPageProps) {
  const { isConfigured } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [urlStep, setUrlStep] = useQueryState('step', authStepParser);
  const optimisticSearchParams = useOptimisticSearchParams();

  const [pendingOtp, setPendingOtp] = useState<PendingOtpEntry | null>(() => readPendingOtp());
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);
  const [expiredNoticeActive, setExpiredNoticeActive] = useState<boolean>(
    () => urlStep === 'otp' && pendingOtp === null,
  );
  const [prevUrlStep, setPrevUrlStep] = useState(urlStep);

  const queryNext = optimisticSearchParams.get('next');
  const safeNext = useMemo(() => {
    const pendingFallback =
      pendingOtp !== null ? getSafeRedirectPath(pendingOtp.nextPath, '/') : '/';
    return resolvePublicRedirectTarget(location.state, queryNext, pendingFallback);
  }, [location.state, pendingOtp, queryNext]);

  const stepState = resolveAuthStepState(urlStep, pendingOtp, email);

  if (urlStep !== prevUrlStep) {
    setPrevUrlStep(urlStep);
    if (stepState.shouldClearStepParam) {
      setExpiredNoticeActive(true);
    }
  }

  useEffect(() => {
    if (stepState.shouldClearStepParam) {
      void setUrlStep(null, { history: 'replace' });
    }
  }, [setUrlStep, stepState.shouldClearStepParam]);

  if (!isConfigured || supabase === null) {
    return <SupabaseConfigNotice />;
  }

  const isDark = theme === 'dark';
  const normalizedEmail = email.trim();
  const activeStep = stepState.activeStep;
  const activeEmail = stepState.activeEmail;
  const displayedNotice =
    noticeMessage ??
    (expiredNoticeActive && activeStep === 'email' ? OTP_SESSION_EXPIRED_NOTICE : null);

  const handleSendOtp = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitting(true);
    setExpiredNoticeActive(false);
    setErrorMessage(null);
    setNoticeMessage(null);

    try {
      const { error } = await sendEmailOtp(normalizedEmail, safeNext);
      if (error !== null) {
        setErrorMessage(error.message);
        return;
      }

      setEmail(normalizedEmail);
      setPendingOtp(savePendingOtp(normalizedEmail, safeNext));
      void setUrlStep('otp', { history: 'replace' });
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
      const { error } = await sendEmailOtp(activeEmail, safeNext);
      if (error !== null) {
        setErrorMessage(error.message);
        return false;
      }

      setPendingOtp(savePendingOtp(activeEmail, safeNext));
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
      const { data, error } = await verifyEmailOtp(activeEmail, token);
      if (error !== null) {
        setErrorMessage(error.message);
        return;
      }

      if (data.session !== null) {
        clearPendingOtp();
        setPendingOtp(null);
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
    setExpiredNoticeActive(false);
    setErrorMessage(null);
    setNoticeMessage(null);
    clearPendingOtp();
    setPendingOtp(null);
    if (urlStep === 'otp') {
      void setUrlStep(null, { history: 'replace' });
    }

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
    clearPendingOtp();
    setPendingOtp(null);
    setExpiredNoticeActive(false);
    setErrorMessage(null);
    setNoticeMessage(null);
    void setUrlStep(null, { history: 'replace' });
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
            aria-label={activeStep === 'email' ? 'Sign in form' : 'Email verification form'}
            className="order-1 flex flex-col items-center justify-center py-6 lg:order-2 lg:py-0"
          >
            {activeStep === 'otp' ? (
              <AuthOtpStep
                email={activeEmail}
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

                {displayedNotice !== null ? (
                  <Alert role="status" aria-live="polite">
                    <AlertDescription>{displayedNotice}</AlertDescription>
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
