import { AlertTriangleIcon } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export function SupabaseConfigNotice() {
  return (
    <div className="flex min-h-svh w-full items-center justify-center bg-background p-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>Authentication configuration incomplete</CardTitle>
          <CardDescription>
            A Supabase connection is required to sign in to Artha.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Alert variant="destructive">
            <AlertTriangleIcon />
            <AlertTitle>Environment variables missing</AlertTitle>
            <AlertDescription>
              Set <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> in{' '}
              <code>frontend/.env</code>, then reload the app.
            </AlertDescription>
          </Alert>
        </CardContent>
      </Card>
    </div>
  );
}
