import { FirebaseApp, getApp, getApps, initializeApp } from 'firebase/app';
import { Auth, GoogleAuthProvider, getAuth } from 'firebase/auth';
import {
    Firestore,
    collection,
    doc,
    getDoc,
    getDocs,
    getFirestore,
    initializeFirestore,
    limit,
    persistentLocalCache,
    persistentMultipleTabManager,
    query,
    writeBatch,
    setDoc,
} from 'firebase/firestore';

export const BOOTSTRAP_MASTER_EMAIL = 'deywd12@gmail.com';

export function isPrimaryMasterEmail(email?: string | null): boolean {
    return String(email || '').trim().toLowerCase() === BOOTSTRAP_MASTER_EMAIL.toLowerCase();
}

const firebaseConfig = {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY || '',
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '',
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || '',
    storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '',
    messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
    appId: import.meta.env.VITE_FIREBASE_APP_ID || '',
};

export const firebaseProjectId = firebaseConfig.projectId;
export const isFirebaseConfigured = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;
let googleProvider: GoogleAuthProvider | null = null;

if (isFirebaseConfigured) {
    app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
    auth = getAuth(app);
    try {
        db = initializeFirestore(app, {
            localCache: persistentLocalCache({
                tabManager: persistentMultipleTabManager(),
            }),
        });
    } catch {
        db = getFirestore(app);
    }
    googleProvider = new GoogleAuthProvider();
    googleProvider.setCustomParameters({ prompt: 'select_account' });
}

export { app, auth, db, googleProvider };

export function requireDb(): Firestore {
    if (!db) {
        throw new Error('Firebase Firestore não configurado.');
    }
    return db;
}

export function requireAuth(): Auth {
    if (!auth) {
        throw new Error('Firebase Auth não configurado.');
    }
    return auth;
}

/**
 * Instância secundária usada exclusivamente para o Master criar contas
 * com E-mail/Senha sem substituir sua própria sessão autenticada.
 */
export function getSecondaryAuth(): Auth {
    if (!isFirebaseConfigured) {
        throw new Error('Firebase não configurado.');
    }
    const existing = getApps().find((item) => item.name === 'secondary-user-creator');
    const secondaryApp = existing || initializeApp(firebaseConfig, 'secondary-user-creator');
    return getAuth(secondaryApp);
}

/**
 * Remove propriedades `undefined` recursivamente para evitar rejeição de escrita no Firestore.
 */
export function stripUndefined<T>(value: T): T {
    if (Array.isArray(value)) {
        return value.map((item) => stripUndefined(item)) as unknown as T;
    }
    if (value !== null && typeof value === 'object') {
        const result: Record<string, unknown> = {};
        Object.entries(value as Record<string, unknown>).forEach(([key, val]) => {
            if (val !== undefined) {
                result[key] = stripUndefined(val);
            }
        });
        return result as T;
    }
    return value;
}

const DEFAULT_SHIFT_TYPES = [
    {
        id: 'st_default_mp',
        month_iso: '2026-12',
        name: 'MINISTÉRIO PÚBLICO',
        abbreviation: 'MP',
        start_time: '07:00',
        end_time: '19:00',
        color: '#4ec9b0',
        personnel_count: 1,
        requires_driver: 0,
        days_mask: '1,2,3,4,5',
        specific_days: '',
        custom_quota_limit: 0,
    },
    {
        id: 'st_default_rur',
        month_iso: '2026-12',
        name: 'RURAL',
        abbreviation: 'RUR',
        start_time: '07:00',
        end_time: '19:00',
        color: '#4ec9b0',
        personnel_count: 1,
        requires_driver: 0,
        days_mask: '0,1,2,3,4,5,6',
        specific_days: '',
        custom_quota_limit: 0,
    },
    {
        id: 'st_default_ops',
        month_iso: '2026-12',
        name: 'OPERACIONAL',
        abbreviation: 'OPS',
        start_time: '07:00',
        end_time: '19:00',
        color: '#4ec9b0',
        personnel_count: 1,
        requires_driver: 0,
        days_mask: '0,1,2,3,4,5,6',
        specific_days: '',
        custom_quota_limit: 0,
    },
];

let seedChecked = false;

/**
 * Garante as modalidades iniciais e o valor padrão da cota quando o banco sobe vazio.
 */
export async function ensureFirestoreSeed(): Promise<void> {
    if (!db || seedChecked) return;
    seedChecked = true;

    try {
        const shiftSnap = await getDocs(query(collection(db, 'shift_types'), limit(1)));
        if (shiftSnap.empty) {
            const batch = writeBatch(db);
            for (const item of DEFAULT_SHIFT_TYPES) {
                batch.set(doc(db, 'shift_types', item.id), item);
            }
            await batch.commit();
        }

        const quotaRef = doc(db, 'robot_settings', 'pjes_quota_value');
        const quotaSnap = await getDoc(quotaRef);
        if (!quotaSnap.exists()) {
            await setDoc(quotaRef, { value: JSON.stringify(200) });
        }
    } catch (error) {
        seedChecked = false;
        console.warn('Não foi possível executar o seed inicial no Firestore:', error);
    }
}
