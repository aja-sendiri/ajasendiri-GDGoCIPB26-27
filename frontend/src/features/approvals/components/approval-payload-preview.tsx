import { DetailGrid, DetailItem } from '@/components/custom/detail-item';
import { Badge } from '@/components/ui/badge';
import type { ActionDraft } from '@/features/approvals/types/schema';
import {
  formatRupiahId,
  parsePayloadPreview,
  type ParsedPayloadItem,
} from '@/features/approvals/utils/approval-formatters';

export interface ApprovalPayloadPreviewProps {
  readonly draft: ActionDraft;
}

function resolveItemTitle(item: ParsedPayloadItem, index: number): string {
  return (
    item.name ??
    item.product_name ??
    item.sku ??
    (item.product_id !== undefined && item.product_id !== null
      ? `Produk ${item.product_id.slice(0, 8)}`
      : `Item #${index + 1}`)
  );
}

function renderStockItems(items: readonly ParsedPayloadItem[]) {
  return (
    <ul className="divide-y divide-border rounded-lg border border-border">
      {items.map((item, index) => {
        const delta = item.delta_qty ?? item.qty ?? item.quantity ?? null;
        const deltaLabel =
          delta === null
            ? '-'
            : `${delta > 0 ? '+' : ''}${delta}${item.unit ? ` ${item.unit}` : ''}`;
        return (
          <li
            key={`${resolveItemTitle(item, index)}-${index}`}
            className="flex flex-col gap-1 p-3 text-sm sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0">
              <p className="font-medium text-foreground">{resolveItemTitle(item, index)}</p>
              {item.reason !== undefined && item.reason !== null && (
                <p className="text-xs text-muted-foreground">Alasan: {item.reason}</p>
              )}
            </div>
            <span className="shrink-0 text-xs font-medium text-foreground tabular-nums">
              {deltaLabel}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function renderLineItems(items: readonly ParsedPayloadItem[]) {
  return (
    <ul className="divide-y divide-border rounded-lg border border-border">
      {items.map((item, index) => {
        const qty = item.qty ?? item.quantity ?? null;
        const unitPrice = item.unit_price ?? item.price ?? null;
        const subtotal =
          item.subtotal ??
          item.total ??
          (qty !== null && unitPrice !== null ? qty * unitPrice : null);
        return (
          <li
            key={`${resolveItemTitle(item, index)}-${index}`}
            className="flex flex-col gap-1 p-3 text-sm sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0">
              <p className="font-medium text-foreground">{resolveItemTitle(item, index)}</p>
              <p className="text-xs text-muted-foreground tabular-nums">
                {qty !== null ? `${qty}${item.unit ? ` ${item.unit}` : ''}` : 'Jumlah tidak dicantumkan'}
                {unitPrice !== null ? ` × ${formatRupiahId(unitPrice)}` : ''}
              </p>
            </div>
            {subtotal !== null && (
              <span className="shrink-0 text-xs font-medium text-foreground tabular-nums">
                {formatRupiahId(subtotal)}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function ApprovalPayloadPreview({ draft }: ApprovalPayloadPreviewProps) {
  const parsed = parsePayloadPreview(draft.payload);

  if (draft.action_type === 'followup_message') {
    return (
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {parsed.channel !== null && <Badge variant="outline">Kanal: {parsed.channel}</Badge>}
          {parsed.recipient !== null && (
            <span className="text-xs text-muted-foreground">Kepada: {parsed.recipient}</span>
          )}
        </div>
        <div className="rounded-lg border border-border bg-muted/40 p-3 text-sm leading-relaxed text-foreground whitespace-pre-wrap break-words">
          {parsed.message ?? draft.summary ?? 'Isi pesan tindak lanjut belum tersedia.'}
        </div>
        {draft.details.length > 0 && (
          <DetailGrid>
            {draft.details.map((detail) => (
              <DetailItem
                key={`${draft.id}-${detail.label}`}
                label={detail.label}
                value={detail.value}
                mono={detail.mono ?? false}
                fullWidth={detail.fullWidth ?? false}
              />
            ))}
          </DetailGrid>
        )}
        {parsed.fallbackEntries.length > 0 && (
          <DetailGrid>
            {parsed.fallbackEntries.map((entry) => (
              <DetailItem key={entry.key} label={entry.key} value={entry.value} />
            ))}
          </DetailGrid>
        )}
      </div>
    );
  }

  const isStockAdjustment = draft.action_type === 'stock_adjustment';
  const hasMetadata =
    parsed.referenceNo !== null ||
    parsed.contactName !== null ||
    parsed.dueDate !== null ||
    draft.total_amount !== null;

  return (
    <div className="flex flex-col gap-3">
      {hasMetadata && (
        <DetailGrid>
          {parsed.referenceNo !== null && (
            <DetailItem label="No. Referensi" value={parsed.referenceNo} mono />
          )}
          {parsed.contactName !== null && (
            <DetailItem
              label={
                draft.action_type === 'record_purchase' ||
                draft.action_type === 'purchase_order_draft'
                  ? 'Pemasok'
                  : 'Pelanggan'
              }
              value={parsed.contactName}
            />
          )}
          {parsed.dueDate !== null && (
            <DetailItem label="Jatuh Tempo" value={parsed.dueDate} mono />
          )}
          {draft.total_amount !== null && !isStockAdjustment && (
            <DetailItem label="Total Nominal" value={formatRupiahId(draft.total_amount)} mono />
          )}
        </DetailGrid>
      )}

      {parsed.items.length > 0 &&
        (isStockAdjustment ? renderStockItems(parsed.items) : renderLineItems(parsed.items))}

      {draft.details.length > 0 && (
        <DetailGrid>
          {draft.details.map((detail) => (
            <DetailItem
              key={`${draft.id}-${detail.label}`}
              label={detail.label}
              value={detail.value}
              mono={detail.mono ?? false}
              fullWidth={detail.fullWidth ?? false}
            />
          ))}
        </DetailGrid>
      )}

      {parsed.fallbackEntries.length > 0 && (
        <DetailGrid>
          {parsed.fallbackEntries.map((entry) => (
            <DetailItem key={entry.key} label={entry.key} value={entry.value} />
          ))}
        </DetailGrid>
      )}

      {!hasMetadata &&
        parsed.items.length === 0 &&
        draft.details.length === 0 &&
        parsed.fallbackEntries.length === 0 && (
          <p className="rounded-lg border border-dashed border-border p-3 text-sm text-muted-foreground">
            Tidak ada rincian payload tambahan untuk draf ini.
          </p>
        )}
    </div>
  );
}
