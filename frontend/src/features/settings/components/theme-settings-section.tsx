import { MonitorIcon, MoonIcon, SunIcon, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { useTheme, type ThemePreference } from '@/hooks/useTheme';
import { cn } from '@/lib/utils';

interface ThemeOptionConfig {
  readonly value: ThemePreference;
  readonly label: string;
  readonly icon: LucideIcon;
}

const THEME_OPTIONS: readonly ThemeOptionConfig[] = [
  { value: 'system', label: 'Ikuti Sistem', icon: MonitorIcon },
  { value: 'light', label: 'Terang', icon: SunIcon },
  { value: 'dark', label: 'Gelap', icon: MoonIcon },
];

export function ThemeSettingsSection() {
  const { preference, systemTheme, setThemePreference } = useTheme();
  const systemLabel = systemTheme === 'dark' ? 'Gelap' : 'Terang';

  return (
    <Card>
      <CardHeader>
        <CardTitle>Tampilan</CardTitle>
        <CardDescription>
          Sesuaikan tema aplikasi mengikuti sistem, mode terang, atau mode gelap.
        </CardDescription>
      </CardHeader>

      <CardContent>
        <div
          role="radiogroup"
          aria-label="Pilihan tema"
          className="grid grid-cols-1 gap-3 sm:grid-cols-3"
        >
          {THEME_OPTIONS.map((option) => {
            const Icon = option.icon;
            const selected = preference === option.value;
            const helperText =
              option.value === 'system'
                ? `Saat ini ${systemLabel.toLowerCase()}`
                : option.value === 'light'
                  ? 'Selalu mode terang'
                  : 'Selalu mode gelap';

            return (
              <Button
                key={option.value}
                type="button"
                variant="outline"
                role="radio"
                aria-checked={selected}
                onClick={() => setThemePreference(option.value)}
                className={cn(
                  'h-auto min-h-11 w-full cursor-pointer justify-start gap-3 rounded-lg border p-4 text-left whitespace-normal transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  selected
                    ? 'border-primary bg-primary/10 ring-1 ring-primary hover:bg-primary/10 dark:border-primary dark:bg-primary/15 dark:hover:bg-primary/15'
                    : 'border-border bg-card hover:bg-muted/60 dark:border-border dark:bg-card dark:hover:bg-muted/60',
                )}
              >
                <span
                  className={cn(
                    'flex size-9 shrink-0 items-center justify-center rounded-md border',
                    selected
                      ? 'border-primary/30 bg-primary text-primary-foreground'
                      : 'border-border bg-muted text-muted-foreground',
                  )}
                >
                  <Icon className="size-4" aria-hidden="true" />
                </span>
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-sm font-medium text-foreground">
                    {option.label}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {helperText}
                  </span>
                </span>
              </Button>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
