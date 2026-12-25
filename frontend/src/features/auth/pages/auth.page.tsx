import { Link } from 'react-router';
import { AlertCircleIcon, ShieldCheckIcon } from 'lucide-react';
import { SupabaseConfigNotice } from '@/components/auth/SupabaseConfigNotice';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { AuthOtpStep } from '../components/auth-otp-step';
import { AuthVisualPanel } from '../components/auth-visual-panel';
import { GoogleMark } from '../components/google-mark';
import { useAuthPage } from '../hooks/useAuthPage';

const AUTH_HERO_IMAGE_URL =
  'https://images.unsplash.com/photo-1499750310107-5fef28a66643?q=80&w=1170&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=NHwxMjA3fDA%3D';

export function AuthPage() {
  const {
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
  } = useAuthPage();

  if (!isSupabaseReady) {
    return <SupabaseConfigNotice />;
  }

  return (
    <div className="min-h-svh w-full bg-background">
      <div className="mx-auto flex min-h-svh w-full max-w-[1440px] flex-col px-6 sm:px-8 lg:px-10">
        <header className="flex h-16 w-full shrink-0 items-center justify-between">
          <Link
            to="/auth"
            className="-ml-1 inline-flex min-h-11 items-center gap-2.5 rounded-lg px-1 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 sm:min-h-9"
          >
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <ShieldCheckIcon className="size-4" />
            </span>
            <span className="font-heading text-lg font-semibold tracking-tight text-foreground">
              Artha
            </span>
          </Link>
        </header>

        <main className="grid flex-1 grid-cols-1 items-center gap-8 pb-8 lg:grid-cols-2 lg:gap-12 lg:pb-10">
          <div className="order-2 lg:order-1">
            <AuthVisualPanel
              imageSrc={AUTH_HERO_IMAGE_URL}
              imageAlt="Meja kerja dengan laptop, buku catatan, dan secangkir kopi"
            />
          </div>

          <section
            aria-label={activeStep === 'email' ? 'Formulir masuk' : 'Formulir verifikasi email'}
            className="order-1 flex flex-col items-center justify-center py-6 lg:order-2 lg:py-0"
          >
            {activeStep === 'otp' ? (
              <AuthOtpStep
                email={activeEmail}
                submitting={isSubmitting}
                errorMessage={errorMessage}
                noticeMessage={displayedNotice}
                onVerify={handleVerifyOtp}
                onResend={handleResendOtp}
                onChangeEmail={handleChangeEmail}
                onClearError={handleClearError}
              />
            ) : (
              <div className="flex w-full flex-col items-center gap-6">
                <div className="w-full max-w-xl space-y-2 text-center">
                  <h1 className="font-heading text-[2rem] font-normal leading-tight tracking-tight text-foreground sm:text-[2.375rem]">
                    Cek setiap rencana sebelum jalan
                  </h1>
                  <p className="text-[0.9375rem] leading-relaxed text-muted-foreground">
                    Untuk pemilik usaha yang pegang kendali
                  </p>
                </div>

                {errorMessage !== null ? (
                  <Alert variant="destructive" className="w-full max-w-sm">
                    <AlertCircleIcon />
                    <AlertDescription>{errorMessage}</AlertDescription>
                  </Alert>
                ) : null}

                {displayedNotice !== null ? (
                  <Alert role="status" aria-live="polite" className="w-full max-w-sm">
                    <AlertDescription>{displayedNotice}</AlertDescription>
                  </Alert>
                ) : null}

                <div className="flex w-full max-w-sm flex-col gap-4">
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    className="h-11 w-full"
                    disabled={isSubmitting}
                    onClick={() => {
                      void handleGoogleSignIn();
                    }}
                  >
                    <GoogleMark />
                    <span>
                      {pendingAction === 'google' ? 'Membuka Google...' : 'Masuk dengan Google'}
                    </span>
                  </Button>

                  <div className="flex items-center gap-3 text-xs font-medium tracking-wider text-muted-foreground uppercase">
                    <Separator className="flex-1" />
                    <span>atau</span>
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
                        placeholder="Masukkan email"
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                        disabled={isSubmitting}
                        className="h-11"
                        required
                      />
                    </div>

                    <Button
                      type="submit"
                      size="lg"
                      className="mt-1 h-11 w-full"
                      disabled={isSubmitting}
                    >
                      {pendingAction === 'email' ? 'Mengirim kode...' : 'Masuk dengan email'}
                    </Button>
                  </form>
                </div>

                <p className="text-center text-xs leading-relaxed text-muted-foreground">
                  Dengan ini Anda menyetujui{' '}
                  <Link
                    to="/terms"
                    className="rounded-xs font-medium text-primary underline underline-offset-4 hover:text-primary/80 focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
                  >
                    Syarat dan kebijakan
                  </Link>{' '}
                  kami.
                </p>
              </div>
            )}
          </section>
        </main>
      </div>
    </div>
  );
}
