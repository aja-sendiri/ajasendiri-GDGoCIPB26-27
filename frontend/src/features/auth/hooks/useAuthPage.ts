import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useQueryState } from 'nuqs';
import { useOptimisticSearchParams } from 'nuqs/adapters/react-router/v8';
import { useAuth } from '@/context/auth-context';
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
  type AuthStep,
  type PendingOtpEntry,
} from '@/lib/url-state/pending-otp-storage';

export type PendingAuthAction = 'idle' | 'google' | 'email' | 'otp';

export interface UseAuthPageResult {
  readonly isSupabaseReady: boolean;
  readonly activeStep: AuthStep;
  readonly activeEmail: string;
  readonly email: string;
  readonly setEmail: (value: string) => void;
  readonly pendingAction: PendingAuthAction;
  readonly isSubmitting: boolean;
  readonly errorMessage: string | null;
  readonly displayedNotice: string | null;
  readonly handleSendOtp: (event: FormEvent<HTMLFormElement>) => Promise<void>;
  readonly handleResendOtp: () => Promise<boolean>;
  readonly handleVerifyOtp: (token: string) => Promise<void>;
  readonly handleGoogleSignIn: () => Promise<void>;
  readonly handleClearError: () => void;
  readonly handleChangeEmail: () => void;
}

export function useAuthPage(): UseAuthPageResult {
  const { isConfigured } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [urlStep, setUrlStep] = useQueryState('step', authStepParser);
  const optimisticSearchParams = useOptimisticSearchParams();

  const [pendingOtp, setPendingOtp] = useState<PendingOtpEntry | null>(() => readPendingOtp());
  const [email, setEmail] = useState('');
  const [pendingAction, setPendingAction] = useState<PendingAuthAction>('idle');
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

  useEffect(() => {
    const handlePageShow = () => {
      setPendingAction((current) => (current === 'google' ? 'idle' : current));
    };

    window.addEventListener('pageshow', handlePageShow);
    return () => {
      window.removeEventListener('pageshow', handlePageShow);
    };
  }, []);

  const isSupabaseReady = isConfigured && supabase !== null;
  const isSubmitting = pendingAction !== 'idle';
  const normalizedEmail = email.trim();
  const activeStep = stepState.activeStep;
  const activeEmail = stepState.activeEmail;
  const displayedNotice =
    noticeMessage ??
    (expiredNoticeActive && activeStep === 'email' ? OTP_SESSION_EXPIRED_NOTICE : null);

  const handleSendOtp = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPendingAction('email');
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
      const fallbackMessage = 'Email verifikasi gagal terkirim. Coba lagi.';
      setErrorMessage(
        error instanceof Error && error.message !== '' ? error.message : fallbackMessage,
      );
    } finally {
      setPendingAction('idle');
    }
  };

  const handleResendOtp = async (): Promise<boolean> => {
    setPendingAction('otp');
    setErrorMessage(null);
    setNoticeMessage(null);

    try {
      const { error } = await sendEmailOtp(activeEmail, safeNext);
      if (error !== null) {
        setErrorMessage(error.message);
        return false;
      }

      setPendingOtp(savePendingOtp(activeEmail, safeNext));
      setNoticeMessage('Kode verifikasi baru sudah dikirim.');
      return true;
    } catch (error: unknown) {
      const fallbackMessage = 'Kode verifikasi gagal dikirim ulang. Coba lagi.';
      setErrorMessage(
        error instanceof Error && error.message !== '' ? error.message : fallbackMessage,
      );
      return false;
    } finally {
      setPendingAction('idle');
    }
  };

  const handleVerifyOtp = async (token: string) => {
    setPendingAction('otp');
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

      setErrorMessage('Verifikasi berhasil, tetapi sesi masuk belum aktif. Coba lagi.');
    } catch (error: unknown) {
      const fallbackMessage = 'Kode verifikasi salah atau sudah kedaluwarsa.';
      setErrorMessage(
        error instanceof Error && error.message !== '' ? error.message : fallbackMessage,
      );
    } finally {
      setPendingAction('idle');
    }
  };

  const handleGoogleSignIn = async () => {
    setPendingAction('google');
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
        setPendingAction('idle');
      }
    } catch (error: unknown) {
      const fallbackMessage = 'Gagal membuka halaman masuk Google. Coba lagi.';
      setErrorMessage(
        error instanceof Error && error.message !== '' ? error.message : fallbackMessage,
      );
      setPendingAction('idle');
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

  return {
    isSupabaseReady,
    activeStep,
    activeEmail,
    email,
    setEmail,
    pendingAction,
    isSubmitting,
    errorMessage,
    displayedNotice,
    handleSendOtp,
    handleResendOtp,
    handleVerifyOtp,
    handleGoogleSignIn,
    handleClearError,
    handleChangeEmail,
  };
}
