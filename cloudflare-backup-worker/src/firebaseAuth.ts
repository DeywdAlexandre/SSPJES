import { BackupEnv } from './types';

interface ServiceAccountJson {
    client_email: string;
    private_key: string;
    project_id?: string;
}

interface JwkEntry extends JsonWebKey {
    kid?: string;
    alg?: string;
    use?: string;
}

let cachedGoogleToken: { token: string; expiresAtMs: number; clientEmail: string } | null = null;
let cachedJwks: { keys: JwkEntry[]; expiresAtMs: number } | null = null;

function toBase64Url(bytes: Uint8Array): string {
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
        binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(str: string): Uint8Array<ArrayBuffer> {
    const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
}

function pemToArrayBuffer(pem: string): ArrayBuffer {
    const cleaned = pem
        .replace(/-----BEGIN PRIVATE KEY-----/g, '')
        .replace(/-----END PRIVATE KEY-----/g, '')
        .replace(/\s+/g, '');
    const binary = atob(cleaned);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }
    return bytes.buffer;
}

export function parseServiceAccount(rawJson: string): ServiceAccountJson {
    if (!rawJson || !rawJson.trim()) {
        throw new Error('Secret FIREBASE_SERVICE_ACCOUNT_JSON não configurado no Worker.');
    }
    const parsed = JSON.parse(rawJson) as ServiceAccountJson;
    if (!parsed.client_email || !parsed.private_key) {
        throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON inválido: faltam client_email/private_key.');
    }
    return parsed;
}

export async function getGoogleAccessToken(serviceAccountJson: string): Promise<string> {
    const sa = parseServiceAccount(serviceAccountJson);
    const nowMs = Date.now();
    if (
        cachedGoogleToken &&
        cachedGoogleToken.clientEmail === sa.client_email &&
        cachedGoogleToken.expiresAtMs > nowMs + 120_000
    ) {
        return cachedGoogleToken.token;
    }

    const iat = Math.floor(nowMs / 1000);
    const exp = iat + 3600;
    const header = { alg: 'RS256', typ: 'JWT' };
    const claimSet = {
        iss: sa.client_email,
        scope: 'https://www.googleapis.com/auth/datastore',
        aud: 'https://oauth2.googleapis.com/token',
        exp,
        iat,
    };

    const enc = new TextEncoder();
    const signingInput = `${toBase64Url(enc.encode(JSON.stringify(header)))}.${toBase64Url(
        enc.encode(JSON.stringify(claimSet))
    )}`;

    const cryptoKey = await crypto.subtle.importKey(
        'pkcs8',
        pemToArrayBuffer(sa.private_key),
        { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
        false,
        ['sign']
    );

    const signatureBuf = await crypto.subtle.sign(
        'RSASSA-PKCS1-v1_5',
        cryptoKey,
        enc.encode(signingInput)
    );
    const jwt = `${signingInput}.${toBase64Url(new Uint8Array(signatureBuf))}`;

    const body = new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion: jwt,
    });

    const resp = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body.toString(),
    });

    if (!resp.ok) {
        const errText = await resp.text();
        throw new Error(`Falha OAuth2 Google (${resp.status}): ${errText}`);
    }

    const tokenData = (await resp.json()) as { access_token: string; expires_in?: number };
    const expiresInSec = Number(tokenData.expires_in) || 3600;
    cachedGoogleToken = {
        token: tokenData.access_token,
        expiresAtMs: Date.now() + expiresInSec * 1000,
        clientEmail: sa.client_email,
    };
    return tokenData.access_token;
}

async function fetchFirebaseJwks(forceRefresh = false): Promise<JwkEntry[]> {
    if (!forceRefresh && cachedJwks && cachedJwks.expiresAtMs > Date.now()) {
        return cachedJwks.keys;
    }

    const resp = await fetch(
        'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'
    );
    if (!resp.ok) {
        throw new Error(`Falha ao obter chaves públicas do Firebase Auth (${resp.status}).`);
    }
    const cacheControl = resp.headers.get('cache-control') || '';
    const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
    const ttlMs = maxAgeMatch ? Math.min(3600_000, Number(maxAgeMatch[1]) * 1000) : 1800_000;

    const json = (await resp.json()) as { keys?: JwkEntry[] };
    const keys = Array.isArray(json.keys) ? json.keys : [];
    cachedJwks = { keys, expiresAtMs: Date.now() + ttlMs };
    return keys;
}

export interface VerifiedMasterUser {
    uid: string;
    email: string;
}

export async function verifyPrimaryMasterRequest(
    request: Request,
    env: BackupEnv
): Promise<{ ok: true; user: VerifiedMasterUser } | { ok: false; status: number; error: string }> {
    const authHeader = request.headers.get('Authorization') || '';
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (!match) {
        return { ok: false, status: 401, error: 'Token Firebase (Authorization Bearer) ausente.' };
    }

    const token = match[1].trim();
    const parts = token.split('.');
    if (parts.length !== 3) {
        return { ok: false, status: 401, error: 'Token Firebase malformado.' };
    }

    let header: { alg?: string; kid?: string };
    let payload: Record<string, unknown>;
    try {
        const dec = new TextDecoder();
        header = JSON.parse(dec.decode(fromBase64Url(parts[0])));
        payload = JSON.parse(dec.decode(fromBase64Url(parts[1])));
    } catch {
        return { ok: false, status: 401, error: 'Falha ao decodificar token Firebase.' };
    }

    if (header.alg !== 'RS256' || !header.kid) {
        return { ok: false, status: 401, error: 'Cabeçalho JWT inválido.' };
    }

    let keys = await fetchFirebaseJwks(false);
    let jwk = keys.find((k) => k.kid === header.kid);
    if (!jwk) {
        keys = await fetchFirebaseJwks(true);
        jwk = keys.find((k) => k.kid === header.kid);
    }
    if (!jwk) {
        return { ok: false, status: 401, error: 'Chave de assinatura do token não encontrada.' };
    }

    const verifyKey = await crypto.subtle.importKey(
        'jwk',
        jwk,
        { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
        false,
        ['verify']
    );

    const enc = new TextEncoder();
    const signedBytes = enc.encode(`${parts[0]}.${parts[1]}`);
    const sigBytes = fromBase64Url(parts[2]);
    const sigValid = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', verifyKey, sigBytes, signedBytes);
    if (!sigValid) {
        return { ok: false, status: 401, error: 'Assinatura do token Firebase inválida.' };
    }

    const nowSec = Math.floor(Date.now() / 1000);
    const projectId = env.FIREBASE_PROJECT_ID || 'cipm-c5bae';
    const expectedIss = `https://securetoken.google.com/${projectId}`;

    if (
        payload.aud !== projectId ||
        payload.iss !== expectedIss ||
        typeof payload.sub !== 'string' ||
        payload.sub.length === 0 ||
        typeof payload.exp !== 'number' ||
        payload.exp <= nowSec ||
        typeof payload.iat !== 'number' ||
        payload.iat > nowSec + 300
    ) {
        return { ok: false, status: 401, error: 'Token Firebase expirado ou de projeto inválido.' };
    }

    const email = String(payload.email || '').trim().toLowerCase();
    const expectedEmail = String(env.PRIMARY_MASTER_EMAIL || 'deywd12@gmail.com')
        .trim()
        .toLowerCase();

    if (payload.email_verified !== true || email !== expectedEmail) {
        return {
            ok: false,
            status: 403,
            error: 'Acesso restrito ao Administrador Master Principal.',
        };
    }

    return {
        ok: true,
        user: {
            uid: payload.sub,
            email,
        },
    };
}
