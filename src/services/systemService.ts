import { STORAGE_KEYS, generateId, readStore, writeStore } from './storage';

/**
 * Serviços de Configurações, Auditoria e Usuários (Master).
 * Ponto de integração futuro: Firebase Firestore + Firebase Auth.
 */
export const settingsService = {
    async getAll(): Promise<Record<string, any>> {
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
        const rawMap = readStore<Record<string, string>>(STORAGE_KEYS.ROBOT_SETTINGS, {});
        const strValue = JSON.stringify(value);
        rawMap[key] = strValue;
        writeStore(STORAGE_KEYS.ROBOT_SETTINGS, rawMap);
        return { key, value: strValue };
    },
};

export const auditService = {
    async getLogs(): Promise<any[]> {
        const logs = readStore<any[]>(STORAGE_KEYS.AUDIT_LOGS, []);
        return [...logs].sort((a, b) =>
            String(b.created || '').localeCompare(String(a.created || ''))
        );
    },

    async rollback(log: any) {
        if (!log?.old_data || !log?.collection_name || !log?.record_id) {
            throw new Error('Dados insuficientes para rollback.');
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

        const parsedOld = typeof log.old_data === 'string' ? JSON.parse(log.old_data) : log.old_data;
        const records = readStore<any[]>(targetKey, []);
        const idx = records.findIndex(r => String(r.id) === String(log.record_id));
        if (idx === -1) {
            throw new Error('Registro original não encontrado.');
        }
        records[idx] = { ...records[idx], ...parsedOld, id: records[idx].id };
        writeStore(targetKey, records);
    },
};

export const usersService = {
    async getAll(): Promise<any[]> {
        const users = readStore<any[]>(STORAGE_KEYS.USERS, []);
        return [...users].sort((a, b) =>
            String(b.created || '').localeCompare(String(a.created || ''))
        );
    },

    async create(data: {
        email: string;
        name: string;
        is_master: boolean;
        module_p1: boolean;
        module_pjes: boolean;
        module_sstran: boolean;
    }) {
        const users = readStore<any[]>(STORAGE_KEYS.USERS, []);
        if (users.some(u => u.email.toLowerCase() === data.email.toLowerCase())) {
            throw new Error('Já existe um usuário com este e-mail.');
        }

        const autoUsername = data.email.split('@')[0] + Math.floor(Math.random() * 1000);
        const created = {
            id: generateId('usr'),
            email: data.email,
            name: data.name,
            username: autoUsername,
            is_master: data.is_master,
            module_p1: data.module_p1,
            module_pjes: data.module_pjes,
            module_sstran: data.module_sstran,
            created: new Date().toISOString(),
        };
        users.push(created);
        writeStore(STORAGE_KEYS.USERS, users);
        return created;
    },

    async update(id: string, data: Record<string, any>) {
        const users = readStore<any[]>(STORAGE_KEYS.USERS, []);
        const idx = users.findIndex(u => String(u.id) === String(id));
        if (idx === -1) return null;
        users[idx] = { ...users[idx], ...data, id: users[idx].id };
        writeStore(STORAGE_KEYS.USERS, users);
        return users[idx];
    },

    async delete(id: string) {
        const users = readStore<any[]>(STORAGE_KEYS.USERS, []);
        writeStore(
            STORAGE_KEYS.USERS,
            users.filter(u => String(u.id) !== String(id))
        );
    },
};
