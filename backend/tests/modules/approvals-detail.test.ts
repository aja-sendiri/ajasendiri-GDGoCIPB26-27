import { describe, expect, test } from 'bun:test';
import {
  CONTEXT_SIGNED_URL_TTL_SECONDS,
  resolveApprovalDetailRelations,
  type ApprovalDetailRepository,
} from '../../src/modules/approvals/approvals.detail.js';
import { toApprovalDetailResource } from '../../src/modules/approvals/approvals.resource.js';
import type { ActionDraftRowDto } from '../../src/modules/approvals/approvals.dto.js';

const OWNER_ID = '22222222-2222-4222-8222-222222222222';
const WS_A = 'aaaaaaa1-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const WS_B = 'bbbbbbb2-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const DRAFT_ID = '11111111-1111-4111-8111-111111111111';
const CONTACT_ID = '33333333-3333-4333-8333-333333333333';
const FILE_ID = '44444444-4444-4444-8444-444444444444';

function makeDraftRow(overrides: Partial<ActionDraftRowDto> = {}): ActionDraftRowDto {
  return {
    id: DRAFT_ID,
    user_id: OWNER_ID,
    workspace_id: WS_A,
    action_type: 'purchase_order_draft',
    title: 'PO Arabika',
    summary: 'Ringkasan PO',
    payload: { reference_no: 'PO-01' },
    confidence_score: 92,
    total_amount: 500000,
    status: 'pending_review',
    idempotency_key: 'idem-detail-1',
    duplicate_warning: null,
    reviewed_at: null,
    executed_at: null,
    created_at: '2026-12-23T01:00:00.000Z',
    updated_at: '2026-12-23T01:00:00.000Z',
    contact_id: CONTACT_ID,
    context_file_id: FILE_ID,
    agent_run_id: '55555555-5555-4555-8555-555555555555',
    ...overrides,
  };
}

function makeDetailRepo(options: {
  storagePath?: string | null;
  signedUrlResult?: string | null;
  throwOnSign?: boolean;
  contactWorkspace?: string;
  fileWorkspace?: string;
}) {
  const signedCalls: Array<{ path: string; ttl: number }> = [];
  const repo: ApprovalDetailRepository = {
    async findContact(contactId, userId, workspaceId) {
      if (
        contactId !== CONTACT_ID ||
        userId !== OWNER_ID ||
        workspaceId !== (options.contactWorkspace ?? WS_A)
      ) {
        return null;
      }
      return {
        id: CONTACT_ID,
        name: 'PT Kopi Nusantara',
        phone: '081200000001',
        email: 'supplier@kopi.test',
        type: 'supplier',
      };
    },
    async findContextFile(contextFileId, userId, workspaceId) {
      if (
        contextFileId !== FILE_ID ||
        userId !== OWNER_ID ||
        workspaceId !== (options.fileWorkspace ?? WS_A)
      ) {
        return null;
      }
      return {
        id: FILE_ID,
        file_name: 'faktur-kopi.pdf',
        mime_type: 'application/pdf',
        file_size: 48210,
        source_type: 'pdf',
        storage_path:
          options.storagePath !== undefined
            ? options.storagePath
            : `${OWNER_ID}/${WS_A}/faktur-kopi.pdf`,
      };
    },
    async createContextSignedUrl(storagePath, expiresInSeconds) {
      signedCalls.push({ path: storagePath, ttl: expiresInSeconds });
      if (options.throwOnSign === true) {
        throw new Error('storage down');
      }
      return options.signedUrlResult !== undefined
        ? options.signedUrlResult
        : 'https://storage.example.test/signed/faktur-kopi.pdf?token=abc';
    },
    async listAuditTrail(draftId, userId, workspaceId) {
      if (draftId !== DRAFT_ID || userId !== OWNER_ID || workspaceId !== WS_A) {
        return [];
      }
      return [
        {
          id: 'audit-1',
          event: 'approval_rejected',
          metadata: {
            decision_note: 'Harga tidak cocok',
            secret: 'do-not-expose',
            storage_path: 'internal/path',
          },
          created_at: '2026-12-23T02:00:00.000Z',
        },
      ];
    },
  };
  return { repo, signedCalls };
}

describe('approvals detail enrichment', () => {
  test('returns contact, context_file with signed_url (no storage_path), and sanitized audit_trail', async () => {
    const { repo, signedCalls } = makeDetailRepo({});
    const row = makeDraftRow();
    const relations = await resolveApprovalDetailRelations(row, OWNER_ID, WS_A, { repo });
    const resource = toApprovalDetailResource(row, relations);

    expect(signedCalls).toEqual([
      { path: `${OWNER_ID}/${WS_A}/faktur-kopi.pdf`, ttl: CONTEXT_SIGNED_URL_TTL_SECONDS },
    ]);
    expect(resource.contact?.name).toBe('PT Kopi Nusantara');
    expect(resource.context_file).toEqual({
      id: FILE_ID,
      file_name: 'faktur-kopi.pdf',
      mime_type: 'application/pdf',
      file_size: 48210,
      source_type: 'pdf',
      signed_url: 'https://storage.example.test/signed/faktur-kopi.pdf?token=abc',
    });
    expect('storage_path' in (resource.context_file ?? {})).toBe(false);
    expect(resource.audit_trail[0]?.metadata).toEqual({ decision_note: 'Harga tidak cocok' });
  });

  test('omits cross-workspace relations and tolerates createSignedUrl failure gracefully', async () => {
    const originalConsoleError = console.error;
    console.error = () => {};
    try {
      const crossWs = makeDetailRepo({ contactWorkspace: WS_B, fileWorkspace: WS_B });
      const crossRelations = await resolveApprovalDetailRelations(
        makeDraftRow(),
        OWNER_ID,
        WS_A,
        { repo: crossWs.repo },
      );
      expect(crossRelations.contact).toBeNull();
      expect(crossRelations.context_file).toBeNull();
      expect(crossWs.signedCalls).toEqual([]);

      const signFail = makeDetailRepo({ throwOnSign: true });
      const failRelations = await resolveApprovalDetailRelations(
        makeDraftRow(),
        OWNER_ID,
        WS_A,
        { repo: signFail.repo },
      );
      expect(failRelations.context_file?.signed_url).toBeNull();
      expect(failRelations.context_file?.file_name).toBe('faktur-kopi.pdf');
    } finally {
      console.error = originalConsoleError;
    }
  });

  test('blocks traversal and legacy default paths on non-default workspaces while allowing on default', async () => {
    const traversal = makeDetailRepo({ storagePath: `${OWNER_ID}/${WS_A}/../secret.pdf` });
    const traversalRel = await resolveApprovalDetailRelations(makeDraftRow(), OWNER_ID, WS_A, {
      repo: traversal.repo,
      isDefaultWorkspace: true,
    });
    expect(traversal.signedCalls).toEqual([]);
    expect(traversalRel.context_file?.signed_url).toBeNull();

    const legacyNonDefault = makeDetailRepo({
      storagePath: `${OWNER_ID}/default/legacy-faktur.pdf`,
    });
    const nonDefaultRel = await resolveApprovalDetailRelations(makeDraftRow(), OWNER_ID, WS_A, {
      repo: legacyNonDefault.repo,
      isDefaultWorkspace: false,
    });
    expect(legacyNonDefault.signedCalls).toEqual([]);
    expect(nonDefaultRel.context_file?.signed_url).toBeNull();

    const legacyDefault = makeDetailRepo({
      storagePath: `${OWNER_ID}/default/legacy-faktur.pdf`,
    });
    const defaultRel = await resolveApprovalDetailRelations(makeDraftRow(), OWNER_ID, WS_A, {
      repo: legacyDefault.repo,
      isDefaultWorkspace: true,
    });
    expect(legacyDefault.signedCalls).toEqual([
      { path: `${OWNER_ID}/default/legacy-faktur.pdf`, ttl: CONTEXT_SIGNED_URL_TTL_SECONDS },
    ]);
    expect(defaultRel.context_file?.signed_url).not.toBeNull();
  });
});
