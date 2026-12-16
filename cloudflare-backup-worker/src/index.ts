import { verifyPrimaryMasterRequest } from './firebaseAuth';
import {
    BACKUP_KEY_REGEX,
    DAILY_RETENTION,
    MONTHLY_RETENTION,
    gunzipToText,
    listBackupsFromR2,
    runBackupToR2,
} from './backupRunner';
import { BackupEnv } from './types';

function resolveCorsHeaders(request: Request, env: BackupEnv): Record<string, string> {
    const origin = request.headers.get('Origin') || '';
    const allowed = String(env.ALLOWED_ORIGINS || 'https://9cipm.web.app,https://cipm-c5bae.web.app,http://localhost:5173')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

    const matchedOrigin = allowed.includes(origin) ? origin : allowed[0] || 'https://9cipm.web.app';
    return {
        'Access-Control-Allow-Origin': matchedOrigin,
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Authorization, Content-Type',
        'Access-Control-Max-Age': '86400',
        Vary: 'Origin',
    };
}

function jsonResponse(
    data: unknown,
    status: number,
    corsHeaders: Record<string, string>
): Response {
    return new Response(JSON.stringify(data, null, 2), {
        status,
        headers: {
            'Content-Type': 'application/json; charset=utf-8',
            ...corsHeaders,
        },
    });
}

export default {
    async scheduled(
        controller: ScheduledController,
        env: BackupEnv,
        ctx: ExecutionContext
    ): Promise<void> {
        const job = (async () => {
            try {
                const result = await runBackupToR2(env, 'cron');
                console.log(
                    JSON.stringify({
                        event: 'cloudflare_backup_completed',
                        cron: controller.cron,
                        dailyKey: result.dailyKey,
                        monthlyKey: result.monthlyKey,
                        totalDocuments: result.totalDocuments,
                        compressedBytes: result.compressedBytes,
                        prunedCount: result.prunedKeys.length,
                    })
                );
            } catch (err) {
                console.error(
                    JSON.stringify({
                        event: 'cloudflare_backup_failed',
                        cron: controller.cron,
                        error: err instanceof Error ? err.message : String(err),
                    })
                );
                throw err;
            }
        })();

        ctx.waitUntil(job);
    },

    async fetch(request: Request, env: BackupEnv): Promise<Response> {
        const corsHeaders = resolveCorsHeaders(request, env);

        if (request.method === 'OPTIONS') {
            return new Response(null, { status: 204, headers: corsHeaders });
        }

        const url = new URL(request.url);
        const path = url.pathname.replace(/\/+$/, '') || '/';

        if (request.method === 'GET' && path === '/health') {
            return jsonResponse(
                {
                    ok: true,
                    service: 'backup-9cipm',
                    storage: 'cloudflare-r2',
                    schedule: '03:00 America/Recife (06:00 UTC)',
                    retention: { daily: DAILY_RETENTION, monthly: MONTHLY_RETENTION },
                    timestamp: new Date().toISOString(),
                },
                200,
                corsHeaders
            );
        }

        const authResult = await verifyPrimaryMasterRequest(request, env);
        if (!authResult.ok) {
            return jsonResponse({ error: authResult.error }, authResult.status, corsHeaders);
        }

        try {
            if (request.method === 'GET' && path === '/backups') {
                const data = await listBackupsFromR2(env.BACKUP_BUCKET);
                return jsonResponse(data, 200, corsHeaders);
            }

            if (request.method === 'POST' && path === '/backups/run') {
                const summary = await runBackupToR2(env, 'manual');
                return jsonResponse(summary, 200, corsHeaders);
            }

            if (request.method === 'GET' && path === '/backups/download') {
                const key = (url.searchParams.get('key') || '').trim();
                if (!BACKUP_KEY_REGEX.test(key)) {
                    return jsonResponse({ error: 'Chave de backup inválida.' }, 400, corsHeaders);
                }
                const obj = await env.BACKUP_BUCKET.get(key);
                if (!obj || !obj.body) {
                    return jsonResponse({ error: 'Backup não encontrado no R2.' }, 404, corsHeaders);
                }

                const jsonText = await gunzipToText(obj.body);
                const fileName = key.split('/').pop()?.replace(/\.gz$/, '') || 'backup_9cipm.json';

                return new Response(jsonText, {
                    status: 200,
                    headers: {
                        'Content-Type': 'application/json; charset=utf-8',
                        'Content-Disposition': `attachment; filename="${fileName}"`,
                        ...corsHeaders,
                    },
                });
            }

            return jsonResponse({ error: 'Rota não encontrada.' }, 404, corsHeaders);
        } catch (err) {
            return jsonResponse(
                { error: err instanceof Error ? err.message : String(err) },
                500,
                corsHeaders
            );
        }
    },
};
