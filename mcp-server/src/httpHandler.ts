import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { CORS_HEADERS, authenticateMcpRequest } from './auth.js';
import { FirestoreDataStore, McpDataStore } from './domain/firestoreData.js';
import { createMcp9CipmServer } from './mcpFactory.js';

function withCorsHeaders(response: Response): Response {
    const headers = new Headers(response.headers);
    for (const [key, value] of Object.entries(CORS_HEADERS)) {
        headers.set(key, value);
    }
    return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers,
    });
}

function jsonError(status: number, message: string): Response {
    return new Response(JSON.stringify({ error: message }), {
        status,
        headers: {
            'Content-Type': 'application/json; charset=utf-8',
            ...CORS_HEADERS,
        },
    });
}

export function createMcpHttpHandler(store?: McpDataStore) {
    const effectiveStore = store ?? new FirestoreDataStore();

    return async function handleMcpRequest(request: Request): Promise<Response> {
        if (request.method === 'OPTIONS') {
            return new Response(null, { status: 204, headers: CORS_HEADERS });
        }

        const auth = await authenticateMcpRequest(request, effectiveStore);
        if (!auth.ok || !auth.actor) {
            return jsonError(auth.status, auth.error || 'Não autorizado');
        }

        const server = createMcp9CipmServer(effectiveStore, auth.actor);
        const transport = new WebStandardStreamableHTTPServerTransport({
            sessionIdGenerator: undefined,
            enableJsonResponse: true,
        });

        try {
            await server.connect(transport);
            const rawResponse = await transport.handleRequest(request);
            return withCorsHeaders(rawResponse);
        } catch (err) {
            console.error('Erro ao processar requisição MCP:', err);
            return jsonError(500, 'Erro interno ao processar requisição MCP.');
        } finally {
            await Promise.allSettled([transport.close(), server.close()]);
        }
    };
}
