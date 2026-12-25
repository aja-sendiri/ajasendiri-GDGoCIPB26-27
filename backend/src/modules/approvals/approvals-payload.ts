import { z } from 'zod';
import type { ApprovalActionType } from './approvals.dto.js';

export const stockItemSchema = z.object({
  product_id: z.uuid('ID produk tidak valid.'),
  qty: z.number().finite().positive().optional(),
  delta_qty: z.number().finite().optional(),
  reason: z.string().trim().max(300).optional(),
});

export type ValidatedStockItem = z.infer<typeof stockItemSchema>;

export type StockActionPayloadValidationResult =
  | { readonly ok: true; readonly items: ValidatedStockItem[] }
  | {
      readonly ok: false;
      readonly executorError: string;
      readonly agentError: string;
    };

export function extractPayloadItems(
  payload: Record<string, unknown>,
): Record<string, unknown>[] {
  const rawItems = payload.items;
  if (!Array.isArray(rawItems)) {
    return [];
  }
  return rawItems.filter(
    (item): item is Record<string, unknown> => typeof item === 'object' && item !== null,
  );
}

export function validateStockActionPayload(
  actionType: ApprovalActionType,
  payload: Record<string, unknown>,
): StockActionPayloadValidationResult {
  if (
    actionType !== 'stock_adjustment' &&
    actionType !== 'record_purchase' &&
    actionType !== 'record_sale'
  ) {
    return { ok: true, items: [] };
  }

  const isAdjustment = actionType === 'stock_adjustment';
  const rawItems = extractPayloadItems(payload);

  if (isAdjustment && rawItems.length === 0) {
    return {
      ok: false,
      executorError: 'Penyesuaian stok memerlukan minimal satu item produk yang valid.',
      agentError:
        'Penyesuaian stok memerlukan items tidak kosong dengan product_id UUID valid dari read_products dan delta_qty bukan nol. Jangan membuat draf jika master produk kosong.',
    };
  }

  const items: ValidatedStockItem[] = [];
  for (const rawItem of rawItems) {
    if (!isAdjustment && rawItem.product_id === undefined) {
      continue;
    }

    const parsed = stockItemSchema.safeParse(rawItem);
    if (!parsed.success) {
      return {
        ok: false,
        executorError: 'Data item produk pada draf tidak valid.',
        agentError: isAdjustment
          ? 'Data item produk pada stock_adjustment tidak valid. Setiap item wajib memiliki product_id UUID valid dari read_products dan delta_qty berupa angka finite bukan nol. Jangan membuat draf jika master produk kosong.'
          : 'Data item produk tidak valid. Bila product_id disertakan, wajib berupa UUID valid dari read_products dan qty angka finite lebih besar dari nol.',
      };
    }

    if (isAdjustment) {
      if (parsed.data.delta_qty === undefined || parsed.data.delta_qty === 0) {
        return {
          ok: false,
          executorError: 'Nilai perubahan stok (delta_qty) tidak boleh nol atau kosong.',
          agentError:
            'Nilai perubahan stok (delta_qty) pada stock_adjustment wajib berupa angka finite bukan nol.',
        };
      }
    } else if (parsed.data.qty === undefined || parsed.data.qty <= 0) {
      return {
        ok: false,
        executorError: 'Jumlah item produk harus lebih besar dari nol.',
        agentError:
          'Jumlah item produk (qty) wajib berupa angka finite lebih besar dari nol bila product_id disertakan.',
      };
    }

    items.push(parsed.data);
  }

  return { ok: true, items };
}
