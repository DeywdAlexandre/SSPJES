import { CORS_HEADERS, isAuthTokenConfigured } from '../src/auth.js';
import { isFirebaseAdminConfigured } from '../src/firebaseAdmin.js';

export async function GET(): Promise<Response> {
    try {
        const firebaseConfigured = isFirebaseAdminConfigured();
        const tokenConfigured = isAuthTokenConfigured();

        return new Response(
            JSON.stringify({
                ok: firebaseConfigured && tokenConfigured,
                service: 'mcp-9cipm',
                protocol: 'MCP Streamable HTTP',
                endpoint: '/mcp',
                firebaseConfigured,
                tokenConfigured,
                timestamp: new Date().toISOString(),
            }),
            {
                status: 200,
                headers: {
                    'Content-Type': 'application/json; charset=utf-8',
                    ...CORS_HEADERS,
                },
            }
        );
    } catch (err) {
        console.error('Erro em /api/health:', err);
        return new Response(JSON.stringify({ ok: false, error: 'Erro interno' }), {
            status: 500,
            headers: {
                'Content-Type': 'application/json; charset=utf-8',
                ...CORS_HEADERS,
            },
        });
    }
}
