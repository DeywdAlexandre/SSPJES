import {
    collection,
    deleteDoc,
    doc,
    getDoc,
    getDocs,
    setDoc,
    updateDoc,
} from 'firebase/firestore';
import { auth, db, isFirebaseConfigured, requireDb, stripUndefined } from '../lib/firebase';
import {
    ALL_MCP_SCOPES,
    McpTokenRecord,
    McpTokenScope,
    TROPA_COLLECTIVE_UID,
} from '../types';
import { recordFirestoreAuditLog } from './firestoreAudit';
import { STORAGE_KEYS, generateId, readStore, recordAuditLog, writeStore } from './storage';

const ALPHANUMERIC_CHARS =
    'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

export function generateRawMcpToken(): string {
    // 100% alfanumérico (sem _ ou -) para o WhatsApp nunca quebrar linha nem transformar em itálico
    const length = 44;
    const out: string[] = [];
    const maxValid = 256 - (256 % ALPHANUMERIC_CHARS.length);
    const buf = new Uint8Array(64);

    while (out.length < length) {
        crypto.getRandomValues(buf);
        for (let i = 0; i < buf.length && out.length < length; i++) {
            if (buf[i] < maxValid) {
                out.push(ALPHANUMERIC_CHARS[buf[i] % ALPHANUMERIC_CHARS.length]);
            }
        }
    }

    return `mcp9${out.join('')}`;
}

export async function sha256Hex(value: string): Promise<string> {
    const data = new TextEncoder().encode(value);
    const digest = await crypto.subtle.digest('SHA-256', data);
    const arr = Array.from(new Uint8Array(digest));
    return arr.map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function buildTokenPreview(rawToken: string): string {
    const clean = String(rawToken || '');
    if (clean.length <= 14) return clean;
    return `${clean.slice(0, 8)}...${clean.slice(-6)}`;
}

const ALL_VALID_MCP_SCOPES: McpTokenScope[] = [
    'read',
    'tropa_read',
    'pjes_write',
    'pjes_modalities',
];

export function sanitizeMcpScopes(scopes: unknown): McpTokenScope[] {
    const set = new Set<McpTokenScope>();
    if (Array.isArray(scopes)) {
        for (const s of scopes) {
            if (ALL_VALID_MCP_SCOPES.includes(s as McpTokenScope)) {
                set.add(s as McpTokenScope);
            }
        }
    }
    if (set.size === 0) {
        return ['read'];
    }
    if (set.has('tropa_read') && set.size === 1) {
        return ['tropa_read'];
    }
    set.delete('tropa_read');
    return Array.from(set).filter((s) => ALL_MCP_SCOPES.includes(s));
}

export function suggestMcpScopesForUser(user: any): McpTokenScope[] {
    if (!user) return ['read'];
    if (user.is_master) return ['read', 'pjes_write', 'pjes_modalities'];

    const perms = user.permissions && typeof user.permissions === 'object' ? user.permissions : null;
    const scopes = new Set<McpTokenScope>(['read']);

    if (perms) {
        if (perms['pjes-grade'] === 'edit' || perms['pjes-volunteers'] === 'edit') {
            scopes.add('pjes_write');
        }
        if (perms['pjes-modalities'] === 'edit') {
            scopes.add('pjes_modalities');
        }
    } else if (user.module_pjes) {
        scopes.add('pjes_write');
        scopes.add('pjes_modalities');
    }

    return Array.from(scopes);
}

const mapTokenRecord = (id: string, d: Record<string, any>): McpTokenRecord => ({
    id: String(id),
    user_uid: String(d.user_uid || ''),
    user_name: String(d.user_name || ''),
    user_email: String(d.user_email || ''),
    label: String(d.label || 'Meta Muse / IA'),
    token_hash: String(d.token_hash || ''),
    token_preview: String(d.token_preview || ''),
    scopes: sanitizeMcpScopes(d.scopes),
    is_active: d.is_active !== false,
    created_at: String(d.created_at || ''),
    created_by: String(d.created_by || ''),
    revoked_at: d.revoked_at ? String(d.revoked_at) : null,
    last_used_at: d.last_used_at ? String(d.last_used_at) : null,
    usage_count: Number(d.usage_count) || 0,
});

export const mcpTokenService = {
    async getAll(): Promise<McpTokenRecord[]> {
        const records =
            isFirebaseConfigured && db
                ? (await getDocs(collection(db, 'mcp_tokens'))).docs.map((d) =>
                      mapTokenRecord(d.id, d.data())
                  )
                : readStore<any[]>(STORAGE_KEYS.MCP_TOKENS, []).map((r) =>
                      mapTokenRecord(String(r.id), r)
                  );

        return [...records].sort((a, b) => b.created_at.localeCompare(a.created_at));
    },

    async createToken(params: {
        user_uid: string;
        user_name: string;
        user_email: string;
        label: string;
        scopes: McpTokenScope[];
    }): Promise<{ record: McpTokenRecord; rawToken: string }> {
        const id = generateId('mcp');
        const rawToken = generateRawMcpToken();
        const tokenHash = await sha256Hex(rawToken);
        const tokenPreview = buildTokenPreview(rawToken);
        const nowIso = new Date().toISOString();
        const createdBy =
            auth?.currentUser?.uid || auth?.currentUser?.email || 'master_admin';

        const payload = {
            user_uid: String(params.user_uid).trim().slice(0, 128),
            user_name: String(params.user_name).trim().slice(0, 120),
            user_email: String(params.user_email).trim().slice(0, 120),
            label: String(params.label || 'Meta Muse / IA').trim().slice(0, 80) || 'Meta Muse / IA',
            token_hash: tokenHash,
            token_preview: tokenPreview,
            scopes: sanitizeMcpScopes(params.scopes),
            is_active: true,
            created_at: nowIso,
            created_by: String(createdBy).slice(0, 128),
            revoked_at: null,
            last_used_at: null,
            usage_count: 0,
        };

        if (isFirebaseConfigured) {
            const firestore = requireDb();
            await setDoc(doc(firestore, 'mcp_tokens', id), stripUndefined(payload));
            const record: McpTokenRecord = { id, ...payload };
            await recordFirestoreAuditLog(
                'mcp_tokens',
                id,
                'create',
                null,
                { ...record, token_hash: '[REDACTED]' }
            );
            return { record, rawToken };
        }

        const records = readStore<any[]>(STORAGE_KEYS.MCP_TOKENS, []);
        const created: McpTokenRecord = { id, ...payload };
        records.push(created);
        writeStore(STORAGE_KEYS.MCP_TOKENS, records);
        recordAuditLog('mcp_tokens', id, 'create', null, { ...created, token_hash: '[REDACTED]' });
        return { record: created, rawToken };
    },

    async createCollectiveTropaToken(): Promise<{ record: McpTokenRecord; rawToken: string }> {
        return mcpTokenService.createToken({
            user_uid: TROPA_COLLECTIVE_UID,
            user_name: 'Tropa Geral — 9ª CIPM',
            user_email: 'tropa@9cipm.pm.pe.gov.br',
            label: 'Token Coletivo da Tropa (Meta Muse)',
            scopes: ['tropa_read'],
        });
    },

    async regenerateToken(id: string): Promise<{ record: McpTokenRecord; rawToken: string }> {
        const rawToken = generateRawMcpToken();
        const tokenHash = await sha256Hex(rawToken);
        const tokenPreview = buildTokenPreview(rawToken);

        if (isFirebaseConfigured) {
            const firestore = requireDb();
            const ref = doc(firestore, 'mcp_tokens', id);
            const snap = await getDoc(ref);
            if (!snap.exists()) throw new Error('Integração MCP não encontrada.');
            const oldRecord = mapTokenRecord(snap.id, snap.data());
            const patch = {
                token_hash: tokenHash,
                token_preview: tokenPreview,
                is_active: true,
                revoked_at: null,
            };
            await updateDoc(ref, patch);
            const updated: McpTokenRecord = { ...oldRecord, ...patch };
            await recordFirestoreAuditLog(
                'mcp_tokens',
                id,
                'update',
                { ...oldRecord, token_hash: '[REDACTED]' },
                { ...updated, token_hash: '[REDACTED]' }
            );
            return { record: updated, rawToken };
        }

        const records = readStore<any[]>(STORAGE_KEYS.MCP_TOKENS, []);
        const idx = records.findIndex((r) => String(r.id) === String(id));
        if (idx === -1) throw new Error('Integração MCP não encontrada.');
        const oldRecord = mapTokenRecord(String(records[idx].id), records[idx]);
        const updated: McpTokenRecord = {
            ...oldRecord,
            token_hash: tokenHash,
            token_preview: tokenPreview,
            is_active: true,
            revoked_at: null,
        };
        records[idx] = updated;
        writeStore(STORAGE_KEYS.MCP_TOKENS, records);
        return { record: updated, rawToken };
    },

    async updateScopes(id: string, scopes: McpTokenScope[]): Promise<McpTokenRecord | null> {
        const cleanScopes = sanitizeMcpScopes(scopes);

        if (isFirebaseConfigured) {
            const firestore = requireDb();
            const ref = doc(firestore, 'mcp_tokens', id);
            const snap = await getDoc(ref);
            if (!snap.exists()) return null;
            const oldRecord = mapTokenRecord(snap.id, snap.data());
            await updateDoc(ref, { scopes: cleanScopes });
            const updated: McpTokenRecord = { ...oldRecord, scopes: cleanScopes };
            await recordFirestoreAuditLog(
                'mcp_tokens',
                id,
                'update',
                { ...oldRecord, token_hash: '[REDACTED]' },
                { ...updated, token_hash: '[REDACTED]' }
            );
            return updated;
        }

        const records = readStore<any[]>(STORAGE_KEYS.MCP_TOKENS, []);
        const idx = records.findIndex((r) => String(r.id) === String(id));
        if (idx === -1) return null;
        records[idx] = { ...records[idx], scopes: cleanScopes };
        writeStore(STORAGE_KEYS.MCP_TOKENS, records);
        return mapTokenRecord(String(records[idx].id), records[idx]);
    },

    async toggleActive(id: string, isActive: boolean): Promise<McpTokenRecord | null> {
        const patch = {
            is_active: isActive,
            revoked_at: isActive ? null : new Date().toISOString(),
        };

        if (isFirebaseConfigured) {
            const firestore = requireDb();
            const ref = doc(firestore, 'mcp_tokens', id);
            const snap = await getDoc(ref);
            if (!snap.exists()) return null;
            const oldRecord = mapTokenRecord(snap.id, snap.data());
            await updateDoc(ref, patch);
            const updated: McpTokenRecord = { ...oldRecord, ...patch };
            await recordFirestoreAuditLog(
                'mcp_tokens',
                id,
                'update',
                { ...oldRecord, token_hash: '[REDACTED]' },
                { ...updated, token_hash: '[REDACTED]' }
            );
            return updated;
        }

        const records = readStore<any[]>(STORAGE_KEYS.MCP_TOKENS, []);
        const idx = records.findIndex((r) => String(r.id) === String(id));
        if (idx === -1) return null;
        records[idx] = { ...records[idx], ...patch };
        writeStore(STORAGE_KEYS.MCP_TOKENS, records);
        return mapTokenRecord(String(records[idx].id), records[idx]);
    },

    async deleteToken(id: string): Promise<void> {
        if (isFirebaseConfigured) {
            const firestore = requireDb();
            const ref = doc(firestore, 'mcp_tokens', id);
            const snap = await getDoc(ref);
            const oldRecord = snap.exists() ? mapTokenRecord(snap.id, snap.data()) : null;
            await deleteDoc(ref);
            if (oldRecord) {
                await recordFirestoreAuditLog(
                    'mcp_tokens',
                    id,
                    'delete',
                    { ...oldRecord, token_hash: '[REDACTED]' },
                    null
                );
            }
            return;
        }

        const records = readStore<any[]>(STORAGE_KEYS.MCP_TOKENS, []);
        writeStore(
            STORAGE_KEYS.MCP_TOKENS,
            records.filter((r) => String(r.id) !== String(id))
        );
    },
};
