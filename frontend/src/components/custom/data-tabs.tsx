import type { ReactNode } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

export interface DataTabItem<T extends string> {
  readonly value: T;
  readonly label: string;
  readonly count?: number;
}

export interface DataTabsProps<T extends string> {
  readonly value: T;
  readonly onValueChange: (value: T) => void;
  readonly tabs: readonly DataTabItem<T>[];
  readonly children: ReactNode;
}

export function DataTabs<T extends string>({
  value,
  onValueChange,
  tabs,
  children,
}: DataTabsProps<T>) {
  function handleValueChange(nextValue: string): void {
    const matched = tabs.find((tab) => tab.value === nextValue);
    if (matched !== undefined) {
      onValueChange(matched.value);
    }
  }

  return (
    <Tabs value={value} onValueChange={handleValueChange} className="min-w-0 gap-4">
      <div className="w-full overflow-x-auto overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <TabsList className="h-auto w-fit min-w-full p-1 group-data-horizontal/tabs:h-auto sm:min-w-0">
          {tabs.map((tab) => (
            <TabsTrigger
              key={tab.value}
              value={tab.value}
              className="min-h-10 shrink-0 px-3 sm:min-h-8"
            >
              <span>{tab.label}</span>
              {tab.count !== undefined && (
                <span className="font-mono text-xs text-muted-foreground tabular-nums">
                  {tab.count}
                </span>
              )}
            </TabsTrigger>
          ))}
        </TabsList>
      </div>
      <TabsContent value={value} className="min-w-0">{children}</TabsContent>
    </Tabs>
  );
}
