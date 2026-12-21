import type { AuthOtpResponse, AuthResponse, OAuthResponse } from '@supabase/supabase-js';
import { buildOAuthCallbackUrl } from '@/lib/auth-redirect';
import { supabase } from '@/lib/supabase';

export type GoogleSignInResult = OAuthResponse | { readonly error: Error };
export type EmailOtpSendResult = AuthOtpResponse | { readonly data: { readonly user: null; readonly session: null }; readonly error: Error };
export type EmailOtpVerifyResult = AuthResponse | { readonly data: { readonly user: null; readonly session: null }; readonly error: Error };

function unconfiguredAuthError(): { readonly data: { readonly user: null; readonly session: null }; readonly error: Error } {
  return {
    data: { user: null, session: null },
    error: new Error('Supabase authentication is not configured.'),
  };
}

export async function signInWithGoogle(nextPath?: string): Promise<GoogleSignInResult> {
  if (supabase === null) {
    return { error: new Error('Supabase authentication is not configured.') };
  }

  return supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: buildOAuthCallbackUrl(nextPath),
    },
  });
}

export async function sendEmailOtp(email: string, nextPath?: string): Promise<EmailOtpSendResult> {
  if (supabase === null) {
    return unconfiguredAuthError();
  }

  return supabase.auth.signInWithOtp({
    email: email.trim(),
    options: {
      shouldCreateUser: true,
      emailRedirectTo: buildOAuthCallbackUrl(nextPath),
    },
  });
}

export async function verifyEmailOtp(email: string, token: string): Promise<EmailOtpVerifyResult> {
  if (supabase === null) {
    return unconfiguredAuthError();
  }

  return supabase.auth.verifyOtp({
    email: email.trim(),
    token: token.trim(),
    type: 'email',
  });
}
