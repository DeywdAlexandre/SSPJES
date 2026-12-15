import { createHash, timingSafeEqual } from 'node:crypto';
import type { McpDataStore } from './domain/firestoreData.js';
import { McpActorContext, McpTokenScope } from './types.js';

export const CORS_HEADERS: Record<string, string> = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers':
        'Content-Type, Authorization, x-api-key, mcp-session-id, Accept',
};

export function sha256Hex(value: string): string {
    return createHash('sha256').update(value).digest('hex');
}

function safeEqual(a: string, b: string): boolean {
    const hashA = createHash('sha256').update(a).digest();
    const hashB = createHash('sha256').update(b).digest();
    return timingSafeEqual(hashA, hashB);
}

export function isAuthTokenConfigured(): boolean {
    return Boolean((process.env.MCP_API_TOKEN || '').trim());
}

function sanitizeExtractedToken(raw: string): string {
    return String(raw || '')
        .trim()
        // Remove prefixos "Bearer " repetidos caso o usuário tenha colado "Bearer <token>" em campo que já envia Bearer
        .replace(/^(?:Bearer\s+)+/i, '')
        // Remove crases/aspas acidentais de cópia do WhatsApp/Markdown
        .replace(/^[`'"\s]+|[`'"\s]+$/g, '')
        // Remove quebras de linha e espaços internos causados por colagem quebrada no celular
        .replace(/\s+/g, '');
}

export function extractBearerOrQueryToken(request: Request): string {
    const authHeader = request.headers.get('authorization') || '';
    const bearerMatch = authHeader.match(/^Bearer\s+([\s\S]+)$/i);
    const apiKeyHeader = (request.headers.get('x-api-key') || '').trim();

    let queryToken = '';
    try {
        const url = new URL(request.url);
        queryToken = (url.searchParams.get('token') || '').trim();
    } catch {
        queryToken = '';
    }

    const raw = bearerMatch?.[1] || apiKeyHeader || queryToken || '';
    return sanitizeExtractedToken(raw);
}

export function createMasterEnvActor(): McpActorContext {
    return {
        kind: 'master_env',
        tokenId: 'master_env',
        adminId: 'mcp-master',
        adminName: 'MCP / IA (Master 9ª CIPM)',
        scopes: new Set<McpTokenScope>(['read', 'tropa_read', 'pjes_write', 'pjes_modalities']),
    };
}

export async function authenticateMcpRequest(
    request: Request,
    store: McpDataStore
): Promise<{
    ok: boolean;
    status: number;
    actor?: McpActorContext;
    error?: string;
}> {
    const provided = extractBearerOrQueryToken(request);
    if (!provided) {
        return {
            ok: false,
            status: 401,
            error: 'Autenticação obrigatória. Envie Authorization: Bearer <token>, x-api-key ou ?token=.',
        };
    }

    const masterToken = (process.env.MCP_API_TOKEN || '').trim();
    if (masterToken && safeEqual(provided, masterToken)) {
        return {
            ok: true,
            status: 200,
            actor: createMasterEnvActor(),
        };
    }

    try {
        const tokenHash = sha256Hex(provided);
        const tokenDoc = await store.findActiveMcpTokenByHash(tokenHash);
        if (!tokenDoc || !tokenDoc.is_active) {
            return {
                ok: false,
                status: 401,
                error: 'Token MCP inválido ou revogado.',
            };
        }

        // Atualiza métricas de uso sem bloquear a requisição se falhar
        store.touchMcpTokenUsage(tokenDoc.id).catch((err) => {
            console.warn('Falha ao atualizar last_used_at do token MCP:', err);
        });

        const validScopes = new Set<McpTokenScope>();
        for (const s of tokenDoc.scopes || []) {
            if (s === 'read' || s === 'tropa_read' || s === 'pjes_write' || s === 'pjes_modalities') {
                validScopes.add(s);
            }
        }
        if (validScopes.size === 0) {
            validScopes.add('tropa_read');
        }

        return {
            ok: true,
            status: 200,
            actor: {
                kind: 'user_token',
                tokenId: tokenDoc.id,
                adminId: `mcp:${tokenDoc.user_uid || tokenDoc.id}`,
                adminName: `MCP / IA — ${tokenDoc.user_name}`,
                userUid: tokenDoc.user_uid,
                userEmail: tokenDoc.user_email,
                scopes: validScopes,
            },
        };
    } catch (err) {
        console.error('Erro ao validar token MCP no Firestore:', err);
        return {
            ok: false,
            status: 500,
            error: 'Erro interno ao validar credencial MCP.',
        };
    }
}
