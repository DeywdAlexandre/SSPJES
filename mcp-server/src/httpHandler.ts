import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { CORS_HEADERS, authenticateMcpRequest } from './auth.js';
import { FirestoreDataStore, McpDataStore } from './domain/firestoreData.js';
import { createMcp9CipmServer } from './mcpFactory.js';
import {
    SlidingWindowRateLimiter,
    defaultMcpRateLimiter,
    resolveTokenRateLimit,
} from './rateLimit.js';

export interface McpHttpHandlerOptions {
    rateLimitPerMin?: number;
    rateLimiter?: SlidingWindowRateLimiter;
}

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

function jsonError(
    status: number,
    message: string,
    extraHeaders?: Record<string, string>,
    extraBody?: Record<string, unknown>
): Response {
    return new Response(JSON.stringify({ error: message, ...extraBody }), {
        status,
        headers: {
            'Content-Type': 'application/json; charset=utf-8',
            ...CORS_HEADERS,
            ...extraHeaders,
        },
    });
}

export function createMcpHttpHandler(
    store?: McpDataStore,
    options?: McpHttpHandlerOptions
) {
    const effectiveStore = store ?? new FirestoreDataStore();
    const rateLimiter = options?.rateLimiter ?? defaultMcpRateLimiter;

    return async function handleMcpRequest(request: Request): Promise<Response> {
        if (request.method === 'OPTIONS') {
            return new Response(null, { status: 204, headers: CORS_HEADERS });
        }

        const auth = await authenticateMcpRequest(request, effectiveStore);
        if (!auth.ok || !auth.actor) {
            return jsonError(auth.status, auth.error || 'Não autorizado');
        }

        const limit = resolveTokenRateLimit(auth.actor, options?.rateLimitPerMin);
        const rateCheck = rateLimiter.check(auth.actor.tokenId, limit);
        if (!rateCheck.allowed) {
            return jsonError(
                429,
                `Limite de requisições por minuto atingido para este token (${limit}/min). Aguarde ${rateCheck.retryAfterSeconds}s antes de continuar.`,
                { 'Retry-After': String(rateCheck.retryAfterSeconds) },
                { retry_after_seconds: rateCheck.retryAfterSeconds, limit_per_min: limit }
            );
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
