import { AuditLogPayload } from './types.js';

export function buildMcpAuditPayload(
    collectionName: string,
    recordId: string,
    action: 'create' | 'update' | 'delete',
    oldData: unknown,
    newData: unknown,
    note?: string
): AuditLogPayload {
    const decoratedNew =
        note && newData && typeof newData === 'object'
            ? { ...(newData as Record<string, unknown>), mcp_note: note }
            : note && !newData
              ? { mcp_note: note }
              : newData ?? null;

    return {
        collection_name: collectionName,
        record_id: String(recordId),
        action,
        old_data: oldData ?? null,
        new_data: decoratedNew,
        admin_id: 'mcp-9cipm',
        admin_name: 'MCP / IA (9ª CIPM)',
        expand: { admin_id: { name: 'MCP / IA (9ª CIPM)' } },
        created: new Date().toISOString(),
    };
}
