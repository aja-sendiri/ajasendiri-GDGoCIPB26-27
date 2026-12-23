import { describe, expect, test } from 'bun:test';
import {
  saveAssistantMessageWithClient,
  type AssistantMessageClient,
} from '../../../src/modules/chat/agent/agent.repository.js';

const USER_ID = '11111111-1111-4111-8111-111111111111';
const WORKSPACE_ID = 'aaaaaaa1-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const CONV_ID = '22222222-2222-4222-8222-222222222222';
const MSG_ID = '33333333-3333-4333-8333-333333333333';

function makeMessageRow(content: string) {
  return {
    id: MSG_ID,
    conversation_id: CONV_ID,
    user_id: USER_ID,
    workspace_id: WORKSPACE_ID,
    role: 'assistant' as const,
    content,
    parts: [{ type: 'text', text: content }],
    metadata: {},
    idempotency_key: 'assistant:run-1',
    created_at: '2026-12-22T07:00:00.000Z',
  };
}

describe('saveAssistantMessageWithClient', () => {
  test('uses insert instead of upsert and returns inserted row', async () => {
    let insertCalled = false;
    let selectCalled = false;

    const client: AssistantMessageClient = {
      from() {
        return {
          insert() {
            insertCalled = true;
            return {
              select() {
                return {
                  async single() {
                    return { data: makeMessageRow('Halo'), error: null };
                  },
                };
              },
            };
          },
          select() {
            selectCalled = true;
            return {
              eq() {
                return {
                  eq() {
                    return {
                      eq() {
                        return {
                          async single() {
                            return { data: null, error: null };
                          },
                        };
                      },
                    };
                  },
                };
              },
            };
          },
        };
      },
    };

    const saved = await saveAssistantMessageWithClient(client, {
      conversation_id: CONV_ID,
      user_id: USER_ID,
      workspace_id: WORKSPACE_ID,
      content: 'Halo',
      parts: [{ type: 'text', text: 'Halo' }],
      metadata: {},
      idempotency_key: 'assistant:run-1',
    });

    expect(insertCalled).toBe(true);
    expect(selectCalled).toBe(false);
    expect(saved.id).toBe(MSG_ID);
    expect(saved.workspace_id).toBe(WORKSPACE_ID);
  });

  test('falls back to select filtered by user_id, workspace_id, and idempotency_key on 23505 conflict', async () => {
    const filters: Array<[string, string]> = [];

    const client: AssistantMessageClient = {
      from() {
        return {
          insert() {
            return {
              select() {
                return {
                  async single() {
                    return { data: null, error: { code: '23505' } };
                  },
                };
              },
            };
          },
          select() {
            return {
              eq(col, val) {
                filters.push([col, val]);
                return {
                  eq(col2, val2) {
                    filters.push([col2, val2]);
                    return {
                      eq(col3, val3) {
                        filters.push([col3, val3]);
                        return {
                          async single() {
                            return { data: makeMessageRow('Existing assistant reply'), error: null };
                          },
                        };
                      },
                    };
                  },
                };
              },
            };
          },
        };
      },
    };

    const saved = await saveAssistantMessageWithClient(client, {
      conversation_id: CONV_ID,
      user_id: USER_ID,
      workspace_id: WORKSPACE_ID,
      content: 'Duplicate attempt',
      parts: [{ type: 'text', text: 'Duplicate attempt' }],
      metadata: {},
      idempotency_key: 'assistant:run-1',
    });

    expect(saved.content).toBe('Existing assistant reply');
    expect(filters).toEqual([
      ['user_id', USER_ID],
      ['workspace_id', WORKSPACE_ID],
      ['idempotency_key', 'assistant:run-1'],
    ]);
  });
});
