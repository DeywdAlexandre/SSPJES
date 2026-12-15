import { createHash, timingSafeEqual } from 'node:crypto';

export const CORS_HEADERS: Record<string, string> = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers':
        'Content-Type, Authorization, x-api-key, mcp-session-id, Accept',
};

function safeEqual(a: string, b: string): boolean {
    const hashA = createHash('sha256').update(a).digest();
    const hashB = createHash('sha256').update(b).digest();
    return timingSafeEqual(hashA, hashB);
}

export function isAuthTokenConfigured(): boolean {
    return Boolean((process.env.MCP_API_TOKEN || '').trim());
}

export function verifyMcpAuth(request: Request): {
    ok: boolean;
    status: number;
    error?: string;
} {
    const expected = (process.env.MCP_API_TOKEN || '').trim();
    if (!expected) {
        return {
            ok: false,
            status: 500,
            error: 'MCP_API_TOKEN não configurado no ambiente do servidor.',
        };
    }

    const authHeader = request.headers.get('authorization') || '';
    const bearerMatch = authHeader.match(/^Bearer\s+(.+)$/i);
    const apiKeyHeader = (request.headers.get('x-api-key') || '').trim();

    let queryToken = '';
    try {
        const url = new URL(request.url);
        queryToken = (url.searchParams.get('token') || '').trim();
    } catch {
        queryToken = '';
    }

    const provided = (bearerMatch?.[1] || apiKeyHeader || queryToken || '').trim();
    if (!provided) {
        return {
            ok: false,
            status: 401,
            error: 'Autenticação obrigatória. Envie Authorization: Bearer <token>, x-api-key ou ?token=.',
        };
    }

    if (!safeEqual(provided, expected)) {
        return {
            ok: false,
            status: 401,
            error: 'Token MCP inválido.',
        };
    }

    return { ok: true, status: 200 };
}
