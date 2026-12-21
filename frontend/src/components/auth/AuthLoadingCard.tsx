import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

export interface AuthLoadingCardProps {
  readonly title?: string;
  readonly description?: string;
}

export function AuthLoadingCard({
  title = 'Checking session',
  description = 'Please wait while we verify your account.',
}: AuthLoadingCardProps) {
  return (
    <div className="flex min-h-svh w-full items-center justify-center bg-background p-4">
      <Card role="status" aria-live="polite" className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-9 w-full" />
        </CardContent>
      </Card>
    </div>
  );
}
