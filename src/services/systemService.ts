import { createUserWithEmailAndPassword, signOut, updateProfile } from 'firebase/auth';
import {
    collection,
    deleteDoc,
    doc,
    getDoc,
    getDocs,
    limit,
    orderBy,
    query,
    setDoc,
    updateDoc,
} from 'firebase/firestore';
import {
    db,
    getSecondaryAuth,
    isFirebaseConfigured,
    requireDb,
    stripUndefined,
} from '../lib/firebase';
import { TabPermissionsMap, deriveLegacyModules } from '../lib/permissions';
import { DEFAULT_SERVICE_CACHE_TTL_MS, getCached, invalidateCache } from './memoryCache';
import { STORAGE_KEYS, generateId, readStore, writeStore } from './storage';

/**
 * Serviços de Configurações, Auditoria e Usuários (Master).
 * Usa Cloud Firestore + Firebase Auth quando configurado.
 */
export const settingsService = {
    async getAll(): Promise<Record<string, any>> {
        if (isFirebaseConfigured && db) {
            return getCached('robot_settings', DEFAULT_SERVICE_CACHE_TTL_MS, async () => {
                const snap = await getDocs(collection(db!, 'robot_settings'));
                const settings: Record<string, any> = {};
                snap.docs.forEach((d) => {
                    const val = d.data()?.value;
                    try {
                        settings[d.id] = typeof val === 'string' ? JSON.parse(val) : val;
                    } catch {
                        settings[d.id] = val;
                    }
                });
                return settings;
            });
        }

        const rawMap = readStore<Record<string, string>>(STORAGE_KEYS.ROBOT_SETTINGS, {});
        const settings: Record<string, any> = {};
        Object.entries(rawMap).forEach(([key, val]) => {
            try {
                settings[key] = typeof val === 'string' ? JSON.parse(val) : val;
            } catch {
                settings[key] = val;
            }
        });
        return settings;
    },

    async save(key: string, value: any) {
        const strValue = JSON.stringify(value);

        if (isFirebaseConfigured) {
            const firestore = requireDb();
            await setDoc(doc(firestore, 'robot_settings', key), { value: strValue });
            invalidateCache('robot_settings');
            return { key, value: strValue };
        }

        const rawMap = readStore<Record<string, string>>(STORAGE_KEYS.ROBOT_SETTINGS, {});
        rawMap[key] = strValue;
        writeStore(STORAGE_KEYS.ROBOT_SETTINGS, rawMap);
        return { key, value: strValue };
    },
};

export const auditService = {
    async getLogs(): Promise<any[]> {
        if (isFirebaseConfigured && db) {
            const q = query(
                collection(db, 'audit_logs'),
                orderBy('created', 'desc'),
                limit(200)
            );
            const snap = await getDocs(q);
            return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        }

        const logs = readStore<any[]>(STORAGE_KEYS.AUDIT_LOGS, []);
        return [...logs].sort((a, b) =>
            String(b.created || '').localeCompare(String(a.created || ''))
        );
    },

    async rollback(log: any) {
        if (!log?.old_data || !log?.collection_name || !log?.record_id) {
            throw new Error('Dados insuficientes para rollback.');
        }

        const parsedOld = typeof log.old_data === 'string' ? JSON.parse(log.old_data) : log.old_data;

        if (isFirebaseConfigured) {
            const supported = new Set(['personnel', 'vehicles', 'shift_types', 'diaria_types']);
            if (!supported.has(String(log.collection_name))) {
                throw new Error(`Coleção "${log.collection_name}" não suporta rollback automático.`);
            }
            const firestore = requireDb();
            const restored = stripUndefined({ ...parsedOld });
            delete restored.id;
            await setDoc(
                doc(firestore, String(log.collection_name), String(log.record_id)),
                restored,
                { merge: true }
            );
            return;
        }

        const storageKeyMap: Record<string, string> = {
            personnel: STORAGE_KEYS.PERSONNEL,
            vehicles: STORAGE_KEYS.VEHICLES,
            shift_types: STORAGE_KEYS.SHIFT_TYPES,
            diaria_types: STORAGE_KEYS.DIARIA_TYPES,
        };

        const targetKey = storageKeyMap[log.collection_name];
        if (!targetKey) {
            throw new Error(`Coleção "${log.collection_name}" não suporta rollback local automático.`);
        }

        const records = readStore<any[]>(targetKey, []);
        const idx = records.findIndex(r => String(r.id) === String(log.record_id));
        if (idx === -1) {
            throw new Error('Registro original não encontrado.');
        }
        records[idx] = { ...records[idx], ...parsedOld, id: records[idx].id };
        writeStore(targetKey, records);
    },
};

const INVITE_PREFIX = 'invite:';

export const usersService = {
    async getAll(): Promise<any[]> {
        if (isFirebaseConfigured && db) {
            const [usersSnap, invitesSnap] = await Promise.all([
                getDocs(collection(db, 'users')),
                getDocs(collection(db, 'user_invites')),
            ]);

            const registered = usersSnap.docs.map((d) => ({
                id: d.id,
                ...d.data(),
                pending_invite: false,
            }));

            const invites = invitesSnap.docs.map((d) => ({
                id: `${INVITE_PREFIX}${d.id}`,
                ...d.data(),
                pending_invite: true,
            }));

            return [...invites, ...registered].sort((a: any, b: any) =>
                String(b.created || '').localeCompare(String(a.created || ''))
            );
        }

        const users = readStore<any[]>(STORAGE_KEYS.USERS, []);
        return [...users].sort((a, b) =>
            String(b.created || '').localeCompare(String(a.created || ''))
        );
    },

    async create(data: {
        email: string;
        name: string;
        password?: string;
        is_master: boolean;
        module_p1: boolean;
        module_pjes: boolean;
        module_sstran: boolean;
        permissions?: TabPermissionsMap;
    }) {
        const emailLower = data.email.trim().toLowerCase();
        if (!emailLower) {
            throw new Error('Informe um e-mail válido.');
        }

        const autoUsername = emailLower.split('@')[0];
        const derived = data.permissions ? deriveLegacyModules(data.permissions) : null;

        if (isFirebaseConfigured) {
            const firestore = requireDb();

            // Verificar duplicidade entre usuários ativos e convites pendentes
            const [existingUsers, existingInvite] = await Promise.all([
                getDocs(collection(firestore, 'users')),
                getDoc(doc(firestore, 'user_invites', emailLower)),
            ]);

            const emailExistsInUsers = existingUsers.docs.some(
                (d) => String(d.data()?.email || '').trim().toLowerCase() === emailLower
            );
            if (emailExistsInUsers || existingInvite.exists()) {
                throw new Error('Já existe um usuário ou convite cadastrado com este e-mail.');
            }

            const profilePayload: Record<string, any> = {
                email: emailLower,
                name: data.name.trim(),
                username: autoUsername,
                is_master: Boolean(data.is_master),
                module_p1: derived ? derived.module_p1 : Boolean(data.module_p1),
                module_pjes: derived ? derived.module_pjes : Boolean(data.module_pjes),
                module_sstran: derived ? derived.module_sstran : Boolean(data.module_sstran),
                created: new Date().toISOString(),
            };
            if (data.permissions) {
                profilePayload.permissions = data.permissions;
            }

            const password = (data.password || '').trim();
            if (password.length > 0) {
                if (password.length < 6) {
                    throw new Error('A senha precisa ter pelo menos 6 caracteres no Firebase Auth.');
                }

                const secAuth = getSecondaryAuth();
                const cred = await createUserWithEmailAndPassword(secAuth, emailLower, password);
                try {
                    if (profilePayload.name) {
                        await updateProfile(cred.user, { displayName: profilePayload.name });
                    }
                    await setDoc(doc(firestore, 'users', cred.user.uid), profilePayload);
                } finally {
                    await signOut(secAuth).catch(() => {});
                }

                return { id: cred.user.uid, ...profilePayload, pending_invite: false };
            }

            // Modo convite para login com Google (sem username para aderir às regras de user_invites)
            const invitePayload: Record<string, any> = {
                email: profilePayload.email,
                name: profilePayload.name,
                is_master: profilePayload.is_master,
                module_p1: profilePayload.module_p1,
                module_pjes: profilePayload.module_pjes,
                module_sstran: profilePayload.module_sstran,
                created: profilePayload.created,
            };
            if (data.permissions) {
                invitePayload.permissions = data.permissions;
            }
            await setDoc(doc(firestore, 'user_invites', emailLower), invitePayload);
            return {
                id: `${INVITE_PREFIX}${emailLower}`,
                ...invitePayload,
                pending_invite: true,
            };
        }

        const users = readStore<any[]>(STORAGE_KEYS.USERS, []);
        if (users.some(u => u.email.toLowerCase() === emailLower)) {
            throw new Error('Já existe um usuário com este e-mail.');
        }

        const created = {
            id: generateId('usr'),
            email: emailLower,
            name: data.name,
            username: `${autoUsername}${Math.floor(Math.random() * 1000)}`,
            is_master: data.is_master,
            module_p1: derived ? derived.module_p1 : data.module_p1,
            module_pjes: derived ? derived.module_pjes : data.module_pjes,
            module_sstran: derived ? derived.module_sstran : data.module_sstran,
            permissions: data.permissions,
            created: new Date().toISOString(),
        };
        users.push(created);
        writeStore(STORAGE_KEYS.USERS, users);
        return created;
    },

    async update(id: string, data: Record<string, any>) {
        if (isFirebaseConfigured) {
            const firestore = requireDb();
            const isInvite = String(id).startsWith(INVITE_PREFIX);
            const colName = isInvite ? 'user_invites' : 'users';
            const docId = isInvite ? String(id).slice(INVITE_PREFIX.length) : String(id);
            const ref = doc(firestore, colName, docId);

            const patch = stripUndefined({ ...data });
            delete patch.id;
            delete patch.pending_invite;
            await updateDoc(ref, patch);
            return { id, ...patch, pending_invite: isInvite };
        }

        const users = readStore<any[]>(STORAGE_KEYS.USERS, []);
        const idx = users.findIndex(u => String(u.id) === String(id));
        if (idx === -1) return null;
        users[idx] = { ...users[idx], ...data, id: users[idx].id };
        writeStore(STORAGE_KEYS.USERS, users);
        return users[idx];
    },

    async delete(id: string) {
        if (isFirebaseConfigured) {
            const firestore = requireDb();
            const isInvite = String(id).startsWith(INVITE_PREFIX);
            const colName = isInvite ? 'user_invites' : 'users';
            const docId = isInvite ? String(id).slice(INVITE_PREFIX.length) : String(id);
            await deleteDoc(doc(firestore, colName, docId));
            return;
        }

        const users = readStore<any[]>(STORAGE_KEYS.USERS, []);
        writeStore(
            STORAGE_KEYS.USERS,
            users.filter(u => String(u.id) !== String(id))
        );
    },
};
