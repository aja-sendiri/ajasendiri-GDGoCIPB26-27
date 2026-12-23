import { describe, expect, test } from 'bun:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { DataTabs, type DataTabItem } from '../src/components/custom/data-tabs';

type SampleTab = 'pending_review' | 'approved' | 'failed';

const SAMPLE_TABS: readonly DataTabItem<SampleTab>[] = [
  { value: 'pending_review', label: 'Menunggu', count: 12 },
  { value: 'approved', label: 'Disetujui', count: 3 },
  { value: 'failed', label: 'Gagal', count: 0 },
];

describe('DataTabs SSR rendering', () => {
  test('renders tablist, tabs, counts, and hidden sliding pill safely without DOM APIs', () => {
    const html = renderToStaticMarkup(
      createElement(
        DataTabs<SampleTab>,
        {
          value: 'failed',
          onValueChange: () => {},
          tabs: SAMPLE_TABS,
        },
        createElement('div', null, 'Isi panel'),
      ),
    );

    expect(html).toContain('role="tablist"');
    expect(html).toContain('role="tab"');
    expect(html).toContain('aria-selected="true"');
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain('data-ready="false"');
    expect(html).toContain('data-animated="false"');
    expect(html).toContain('data-[animated=true]:motion-reduce:transition-none');
    expect(html).toContain('data-[animated=true]:motion-reduce:duration-0');
    expect(html).toContain('motion-reduce:transition-none');
    expect(html).toContain('Menunggu');
    expect(html).toContain('12');
    expect(html).toContain('Disetujui');
    expect(html).toContain('3');
    expect(html).toContain('Gagal');
    expect(html).toContain('0');
    expect(html).toContain('Isi panel');
    expect(html).not.toContain('font-mono');
    expect(html).toContain('rounded-full');
    expect(html).toContain('tabular-nums');
    expect(html).toContain('bg-muted');
    expect(html).toContain('text-foreground/85');
    expect(html).toContain('bg-background/80');
    expect(html).toContain('text-muted-foreground');
  });
});
