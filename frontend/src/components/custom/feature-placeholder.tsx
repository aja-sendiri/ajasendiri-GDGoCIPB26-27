import type { LucideIcon } from 'lucide-react';
import { ArrowLeftIcon, CheckSquareIcon } from 'lucide-react';
import { Link } from 'react-router';
import { PageHeader } from '@/components/custom/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';

export interface FeaturePlaceholderProps {
  readonly title: string;
  readonly description: string;
  readonly icon: LucideIcon;
  readonly issueLabel: string;
  readonly moduleSummary: string;
  readonly plannedItems: readonly string[];
}

export function FeaturePlaceholder({
  title,
  description,
  icon: Icon,
  issueLabel,
  moduleSummary,
  plannedItems,
}: FeaturePlaceholderProps) {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={title}
        description={description}
        trailing={<Badge variant="secondary">Placeholder {issueLabel}</Badge>}
      />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Icon className="size-4 text-primary" />
            <span>Modul belum aktif</span>
          </CardTitle>
          <CardDescription>{moduleSummary}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          <Empty className="border border-border bg-muted/30">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Icon />
              </EmptyMedia>
              <EmptyTitle>Menunggu pengembangan {issueLabel}</EmptyTitle>
              <EmptyDescription>
                Halaman ini disiapkan agar navigasi <em>sidebar</em> tetap lengkap sambil menunggu
                integrasi modul terkait.
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <ul className="flex w-full flex-col gap-2 text-left text-xs text-muted-foreground">
                {plannedItems.map((item) => (
                  <li
                    key={item}
                    className="rounded-lg border border-border bg-card px-3 py-2"
                  >
                    {item}
                  </li>
                ))}
              </ul>
              <div className="flex w-full flex-col gap-2 pt-2 sm:w-auto sm:flex-row">
                <Button asChild variant="default" className="min-h-11 cursor-pointer sm:min-h-9">
                  <Link to="/">
                    <ArrowLeftIcon data-icon="inline-start" />
                    Kembali ke Dashboard
                  </Link>
                </Button>
                <Button asChild variant="outline" className="min-h-11 cursor-pointer sm:min-h-9">
                  <Link to="/approvals">
                    <CheckSquareIcon data-icon="inline-start" />
                    Buka Approval
                  </Link>
                </Button>
              </div>
            </EmptyContent>
          </Empty>
        </CardContent>
      </Card>
    </div>
  );
}
