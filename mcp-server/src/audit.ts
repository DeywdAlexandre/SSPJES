import { AuditLogPayload, McpActorContext } from './types.js';

export function buildMcpAuditPayload(
    collectionName: string,
    recordId: string,
    action: 'create' | 'update' | 'delete',
    oldData: unknown,
    newData: unknown,
    note?: string,
    actor?: McpActorContext
): AuditLogPayload {
    const adminId = actor?.adminId || 'mcp-9cipm';
    const adminName = actor?.adminName || 'MCP / IA (9ª CIPM)';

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
        admin_id: adminId,
        admin_name: adminName,
        expand: { admin_id: { name: adminName } },
        created: new Date().toISOString(),
    };
}
