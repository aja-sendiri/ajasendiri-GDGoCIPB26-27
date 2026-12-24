import { useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { connectGmail } from '@/features/settings/api/gmail-api';
import { ApiError } from '@/lib/api-client';

export function GmailCallbackPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const startedRef = useRef(false);

  useEffect(() => {
    if (startedRef.current) {
      return;
    }
    startedRef.current = true;

    const finish = async () => {
      const code = params.get('code');
      const state = params.get('state');
      if (code === null || state === null) {
        toast.info('Gmail tidak jadi dihubungkan.');
      } else {
        try {
          const { email } = await connectGmail(code, state);
          toast.success('Gmail terhubung', { description: email });
        } catch (err: unknown) {
          toast.error(err instanceof ApiError ? err.message : 'Gagal menghubungkan Gmail.');
        }
      }
      await navigate('/settings', { replace: true });
    };
    void finish();
  }, [navigate, params]);

  return (
    <p role="status" className="text-sm text-muted-foreground">
      Menghubungkan Gmail...
    </p>
  );
}
