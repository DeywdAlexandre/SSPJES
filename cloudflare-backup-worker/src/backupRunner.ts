import { getGoogleAccessToken } from './firebaseAuth';
import { exportAllFirestoreCollections } from './firestoreExport';
import { BackupEnv, BackupListItem, BackupManifest, BackupRunSummary } from './types';

export const DAILY_RETENTION = 30;
export const MONTHLY_RETENTION = 12;
export const BACKUP_KEY_REGEX = /^(daily|monthly)\/backup_9cipm_\d{4}-\d{2}(?:-\d{2})?\.json\.gz$/;

export function getRecifeDateParts(nowMs: number = Date.now()): {
    dateTag: string;
    monthTag: string;
    dayOfMonth: string;
} {
    const recifeIso = new Date(nowMs - 3 * 60 * 60 * 1000).toISOString();
    const dateTag = recifeIso.slice(0, 10);
    return {
        dateTag,
        monthTag: dateTag.slice(0, 7),
        dayOfMonth: dateTag.slice(8, 10),
    };
}

export async function gzipText(text: string): Promise<Uint8Array> {
    const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'));
    const buffer = await new Response(stream).arrayBuffer();
    return new Uint8Array(buffer);
}

export async function gunzipToText(stream: ReadableStream<Uint8Array>): Promise<string> {
    const ds = new DecompressionStream('gzip');
    const writer = ds.writable.getWriter();
    const reader = stream.getReader();
    const pump = (async () => {
        try {
            while (true) {
                const { done, value } = await reader.read();
                if (done) break;
                await writer.write(new Uint8Array(value));
            }
            await writer.close();
        } catch (err) {
            await writer.abort(err);
        }
    })();
    const text = await new Response(ds.readable).text();
    await pump;
    return text;
}

export async function sha256Hex(text: string): Promise<string> {
    const data = new TextEncoder().encode(text);
    const digest = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
}

async function listAllR2Objects(bucket: R2Bucket, prefix: string): Promise<R2Object[]> {
    const items: R2Object[] = [];
    let cursor: string | undefined;
    do {
        const listed = await bucket.list({ prefix, cursor, include: ['customMetadata'] });
        items.push(...listed.objects);
        cursor = listed.truncated ? listed.cursor : undefined;
    } while (cursor);
    return items;
}

export async function applyRetentionPolicy(
    bucket: R2Bucket,
    dailyKeep: number = DAILY_RETENTION,
    monthlyKeep: number = MONTHLY_RETENTION
): Promise<string[]> {
    const pruned: string[] = [];

    const prunePrefix = async (prefix: string, keep: number) => {
        const objs = (await listAllR2Objects(bucket, prefix)).sort((a, b) =>
            b.key.localeCompare(a.key)
        );
        const toDelete = objs.slice(keep).map((o) => o.key);
        if (toDelete.length > 0) {
            await bucket.delete(toDelete);
            pruned.push(...toDelete);
        }
    };

    await Promise.all([
        prunePrefix('daily/', dailyKeep),
        prunePrefix('monthly/', monthlyKeep),
    ]);

    return pruned;
}

export async function runBackupToR2(
    env: BackupEnv,
    trigger: 'cron' | 'manual'
): Promise<BackupRunSummary> {
    const projectId = env.FIREBASE_PROJECT_ID || 'cipm-c5bae';
    const accessToken = await getGoogleAccessToken(env.FIREBASE_SERVICE_ACCOUNT_JSON);
    const exported = await exportAllFirestoreCollections(projectId, accessToken);

    const compressed = await gzipText(exported.jsonText);
    const uncompressedBytes = new TextEncoder().encode(exported.jsonText).byteLength;
    const hash = await sha256Hex(exported.jsonText);

    const { dateTag, monthTag, dayOfMonth } = getRecifeDateParts();
    const dailyKey = `daily/backup_9cipm_${dateTag}.json.gz`;
    const monthlyCandidateKey = `monthly/backup_9cipm_${monthTag}.json.gz`;

    const customMetadata: Record<string, string> = {
        createdAt: exported.exportedAt,
        trigger,
        totalDocuments: String(exported.totalDocuments),
        uncompressedBytes: String(uncompressedBytes),
        compressedBytes: String(compressed.byteLength),
        sha256: hash,
    };

    const httpMetadata: R2HTTPMetadata = {
        contentType: 'application/json; charset=utf-8',
        contentEncoding: 'gzip',
    };

    await env.BACKUP_BUCKET.put(dailyKey, compressed, {
        httpMetadata,
        customMetadata,
    });

    let monthlyKey: string | null = null;
    const existingMonthly = dayOfMonth === '01' ? null : await env.BACKUP_BUCKET.head(monthlyCandidateKey);
    if (dayOfMonth === '01' || !existingMonthly) {
        await env.BACKUP_BUCKET.put(monthlyCandidateKey, compressed, {
            httpMetadata,
            customMetadata,
        });
        monthlyKey = monthlyCandidateKey;
    }

    const prunedKeys = await applyRetentionPolicy(
        env.BACKUP_BUCKET,
        DAILY_RETENTION,
        MONTHLY_RETENTION
    );

    const summary: BackupRunSummary = {
        ok: true,
        trigger,
        createdAt: exported.exportedAt,
        dateTag,
        dailyKey,
        monthlyKey,
        totalDocuments: exported.totalDocuments,
        counts: exported.counts,
        uncompressedBytes,
        compressedBytes: compressed.byteLength,
        sha256: hash,
        prunedKeys,
    };

    const manifest: BackupManifest = {
        updatedAt: exported.exportedAt,
        schedule: '03:00 America/Recife (06:00 UTC)',
        retention: { daily: DAILY_RETENTION, monthly: MONTHLY_RETENTION },
        lastBackup: summary,
    };

    await env.BACKUP_BUCKET.put('latest/manifest.json', JSON.stringify(manifest, null, 2), {
        httpMetadata: { contentType: 'application/json; charset=utf-8' },
    });

    return summary;
}

export async function listBackupsFromR2(bucket: R2Bucket): Promise<{
    manifest: BackupManifest | null;
    backups: BackupListItem[];
}> {
    const [dailyObjs, monthlyObjs, manifestObj] = await Promise.all([
        listAllR2Objects(bucket, 'daily/'),
        listAllR2Objects(bucket, 'monthly/'),
        bucket.get('latest/manifest.json'),
    ]);

    let manifest: BackupManifest | null = null;
    if (manifestObj) {
        try {
            manifest = (await manifestObj.json()) as BackupManifest;
        } catch {
            manifest = null;
        }
    }

    const mapObj = (obj: R2Object, kind: 'daily' | 'monthly'): BackupListItem => {
        const meta = obj.customMetadata || {};
        const dateMatch = obj.key.match(/backup_9cipm_(\d{4}-\d{2}(?:-\d{2})?)\.json\.gz$/);
        return {
            key: obj.key,
            kind,
            dateLabel: dateMatch ? dateMatch[1] : obj.key,
            sizeBytes: obj.size,
            uploadedAt: meta.createdAt || obj.uploaded.toISOString(),
            trigger: meta.trigger,
            totalDocuments: meta.totalDocuments ? Number(meta.totalDocuments) : undefined,
            uncompressedBytes: meta.uncompressedBytes ? Number(meta.uncompressedBytes) : undefined,
            sha256: meta.sha256,
        };
    };

    const backups = [
        ...dailyObjs.map((o) => mapObj(o, 'daily')),
        ...monthlyObjs.map((o) => mapObj(o, 'monthly')),
    ].sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));

    return { manifest, backups };
}
