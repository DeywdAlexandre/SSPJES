import { auth } from '../lib/firebase';

const DEFAULT_CLOUDFLARE_BACKUP_URL = 'https://backup-9cipm.deywd12.workers.dev';

export const CLOUDFLARE_BACKUP_URL: string =
    (import.meta.env.VITE_CLOUDFLARE_BACKUP_URL as string | undefined)?.trim() ||
    DEFAULT_CLOUDFLARE_BACKUP_URL;

export interface CloudBackupListItem {
    key: string;
    kind: 'daily' | 'monthly';
    dateLabel: string;
    sizeBytes: number;
    uploadedAt: string;
    trigger?: string;
    totalDocuments?: number;
    uncompressedBytes?: number;
    sha256?: string;
}

export interface CloudBackupManifest {
    updatedAt: string;
    schedule: string;
    retention: { daily: number; monthly: number };
    lastBackup: {
        createdAt: string;
        totalDocuments: number;
        compressedBytes: number;
        uncompressedBytes: number;
        dailyKey: string;
        monthlyKey: string | null;
        trigger: string;
    } | null;
}

async function authorizedFetch(path: string, init: RequestInit = {}): Promise<Response> {
    if (!CLOUDFLARE_BACKUP_URL) {
        throw new Error(
            'URL do Worker de Backup na Cloudflare ainda não configurada (VITE_CLOUDFLARE_BACKUP_URL).'
        );
    }
    const currentUser = auth?.currentUser;
    if (!currentUser) {
        throw new Error('Sessão Firebase não autenticada.');
    }

    const token = await currentUser.getIdToken();
    const base = CLOUDFLARE_BACKUP_URL.replace(/\/+$/, '');
    const resp = await fetch(`${base}${path}`, {
        ...init,
        headers: {
            ...(init.headers || {}),
            Authorization: `Bearer ${token}`,
        },
    });

    if (!resp.ok) {
        let message = `Erro ${resp.status}`;
        try {
            const errJson = await resp.json();
            if (errJson?.error) message = String(errJson.error);
        } catch {
            // fallback para mensagem de status
        }
        throw new Error(message);
    }

    return resp;
}

export const cloudBackupService = {
    isConfigured(): boolean {
        return Boolean(CLOUDFLARE_BACKUP_URL);
    },

    async listBackups(): Promise<{
        manifest: CloudBackupManifest | null;
        backups: CloudBackupListItem[];
    }> {
        const resp = await authorizedFetch('/backups', { method: 'GET' });
        return resp.json();
    },

    async triggerBackupNow(): Promise<{
        dailyKey: string;
        monthlyKey: string | null;
        totalDocuments: number;
        compressedBytes: number;
        uncompressedBytes: number;
    }> {
        const resp = await authorizedFetch('/backups/run', { method: 'POST' });
        return resp.json();
    },

    async downloadBackupJson(key: string): Promise<string> {
        const resp = await authorizedFetch(
            `/backups/download?key=${encodeURIComponent(key)}`,
            { method: 'GET' }
        );
        return resp.text();
    },
};
