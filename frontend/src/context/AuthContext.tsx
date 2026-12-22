import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { AuthContext, type AuthContextValue } from '@/context/auth-context';
import { supabase } from '@/lib/supabase';

export interface AuthProviderProps {
  readonly children: ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps) {
  const isConfigured = supabase !== null;
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState<boolean>(isConfigured);
  const [authEvent, setAuthEvent] = useState<AuthChangeEvent | null>(null);

  useEffect(() => {
    const client = supabase;
    if (client === null) {
      return;
    }

    let active = true;
    let resolvedByEvent = false;

    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((event, nextSession) => {
      if (!active) {
        return;
      }

      resolvedByEvent = true;
      setAuthEvent(event);
      setSession(nextSession);
      setLoading(false);
    });

    client.auth
      .getSession()
      .then(({ data }) => {
        if (!active || resolvedByEvent) {
          return;
        }

        setSession(data.session);
        setLoading(false);
      })
      .catch(() => {
        if (!active || resolvedByEvent) {
          return;
        }

        setSession(null);
        setLoading(false);
      });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const signOut = useCallback(async (): Promise<void> => {
    const client = supabase;
    if (client === null) {
      return;
    }

    try {
      const { error } = await client.auth.signOut();
      if (error !== null) {
        await client.auth.signOut({ scope: 'local' }).catch(() => undefined);
        setSession(null);
      }
    } catch {
      await client.auth.signOut({ scope: 'local' }).catch(() => undefined);
      setSession(null);
    }
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      loading,
      isConfigured,
      authEvent,
      isRecoveryMode: authEvent === 'PASSWORD_RECOVERY',
      signOut,
    }),
    [session, loading, isConfigured, authEvent, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
