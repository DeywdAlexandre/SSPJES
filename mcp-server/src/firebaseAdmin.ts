import { App, ServiceAccount, cert, getApps, initializeApp } from 'firebase-admin/app';
import { Firestore, getFirestore } from 'firebase-admin/firestore';

let cachedApp: App | null = null;
let cachedDb: Firestore | null = null;

function parseServiceAccountFromEnv(): ServiceAccount | null {
    const rawJson = (process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '').trim();
    if (rawJson) {
        let decoded = rawJson;
        if (!rawJson.startsWith('{')) {
            decoded = Buffer.from(rawJson, 'base64').toString('utf8').trim();
        }
        const parsed = JSON.parse(decoded) as Record<string, unknown>;
        const projectId = String(parsed.project_id || parsed.projectId || '');
        const clientEmail = String(parsed.client_email || parsed.clientEmail || '');
        const privateKey = String(parsed.private_key || parsed.privateKey || '').replace(
            /\\n/g,
            '\n'
        );

        if (!projectId || !clientEmail || !privateKey) {
            throw new Error(
                'FIREBASE_SERVICE_ACCOUNT_JSON inválido: campos project_id, client_email ou private_key ausentes.'
            );
        }
        return { projectId, clientEmail, privateKey };
    }

    const projectId = (process.env.FIREBASE_PROJECT_ID || '').trim();
    const clientEmail = (process.env.FIREBASE_CLIENT_EMAIL || '').trim();
    const privateKey = (process.env.FIREBASE_PRIVATE_KEY || '').replace(/\\n/g, '\n').trim();

    if (projectId && clientEmail && privateKey) {
        return { projectId, clientEmail, privateKey };
    }

    return null;
}

export function isFirebaseAdminConfigured(): boolean {
    try {
        return parseServiceAccountFromEnv() !== null;
    } catch {
        return false;
    }
}

export function getAdminFirestore(): Firestore {
    if (cachedDb) return cachedDb;

    if (!cachedApp) {
        const existing = getApps();
        if (existing.length > 0) {
            cachedApp = existing[0];
        } else {
            const sa = parseServiceAccountFromEnv();
            if (!sa) {
                throw new Error(
                    'Credenciais do Firebase Admin não configuradas. Defina FIREBASE_SERVICE_ACCOUNT_JSON (ou FIREBASE_PROJECT_ID / FIREBASE_CLIENT_EMAIL / FIREBASE_PRIVATE_KEY).'
                );
            }
            cachedApp = initializeApp({
                credential: cert(sa),
                projectId: sa.projectId,
            });
        }
    }

    cachedDb = getFirestore(cachedApp);
    return cachedDb;
}
