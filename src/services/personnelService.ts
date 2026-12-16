import { collection, doc, getDoc, getDocs, setDoc, updateDoc } from 'firebase/firestore';
import { Person } from '../types';
import { db, isFirebaseConfigured, requireDb, stripUndefined } from '../lib/firebase';
import { commitInChunks, recordFirestoreAuditLog } from './firestoreAudit';
import { DEFAULT_SERVICE_CACHE_TTL_MS, getCached, invalidateCache } from './memoryCache';
import { STORAGE_KEYS, generateId, readStore, writeStore, recordAuditLog } from './storage';

const mapRecordToPerson = (r: any): Person => ({
    id: String(r?.id ?? ''),
    id_number: r?.id_number || '',
    rank: r?.rank || '',
    war_name: r?.war_name || '',
    full_name: r?.full_name || '',
    role: r?.role || '',
    is_volunteer: r?.is_volunteer ? 1 : 0,
    quota_limit: Number(r?.quota_limit) || 0,
    is_diaria_volunteer: r?.is_diaria_volunteer ? 1 : 0,
    diaria_quota_limit: Number(r?.diaria_quota_limit) || 0,
    current_status: r?.current_status || 'ATIVO',
    status_start_date: r?.status_start_date || '',
    status_end_date: r?.status_end_date || '',
    status_obs: r?.status_obs || '',
    is_driver: r?.is_driver ? 1 : 0,
    cnh_number: r?.cnh_number || '',
    cnh_category: r?.cnh_category || '',
    cnh_validity: r?.cnh_validity || '',
    driver_bi_designation: r?.driver_bi_designation || '',
    ccve_status: r?.ccve_status || '',
    ccve_validity: r?.ccve_validity || '',
    is_active: r?.is_active !== false,
});

const buildPersonnelPayload = (data: Partial<Person>) => ({
    id_number: String(data.id_number || '').slice(0, 40),
    rank: String(data.rank || 'SD').slice(0, 30) || 'SD',
    war_name: String(data.war_name || '').slice(0, 80),
    full_name: String(data.full_name || '').slice(0, 160),
    role: String(data.role || '').slice(0, 120),
    is_volunteer: data.is_volunteer ? 1 : 0,
    quota_limit: Math.max(0, Math.min(100, Math.trunc(Number(data.quota_limit) || 0))),
    is_diaria_volunteer: data.is_diaria_volunteer ? 1 : 0,
    diaria_quota_limit: Math.max(0, Math.min(100, Math.trunc(Number(data.diaria_quota_limit) || 0))),
    current_status: String(data.current_status || 'ATIVO').slice(0, 40) || 'ATIVO',
    status_start_date: String(data.status_start_date || '').slice(0, 20),
    status_end_date: String(data.status_end_date || '').slice(0, 20),
    status_obs: String(data.status_obs || '').slice(0, 500),
    is_driver: data.is_driver ? 1 : 0,
    cnh_number: String(data.cnh_number || '').slice(0, 30),
    cnh_category: String(data.cnh_category || '').slice(0, 10),
    cnh_validity: String(data.cnh_validity || '').slice(0, 20),
    driver_bi_designation: String(data.driver_bi_designation || '').trim().slice(0, 80),
    ccve_status: String(data.ccve_status || '').trim().toUpperCase().slice(0, 20),
    ccve_validity: String(data.ccve_validity || '').trim().slice(0, 20),
    is_active: data.is_active !== false,
});

const normalizePersonnelPatch = (data: Partial<Person>): Record<string, any> => {
    const patch: Record<string, any> = {};
    if (data.id_number !== undefined) patch.id_number = String(data.id_number || '').slice(0, 40);
    if (data.rank !== undefined) patch.rank = String(data.rank || 'SD').slice(0, 30) || 'SD';
    if (data.war_name !== undefined) patch.war_name = String(data.war_name || '').slice(0, 80);
    if (data.full_name !== undefined) patch.full_name = String(data.full_name || '').slice(0, 160);
    if (data.role !== undefined) patch.role = String(data.role || '').slice(0, 120);
    if (data.is_volunteer !== undefined) patch.is_volunteer = data.is_volunteer ? 1 : 0;
    if (data.quota_limit !== undefined) {
        patch.quota_limit = Math.max(0, Math.min(100, Math.trunc(Number(data.quota_limit) || 0)));
    }
    if (data.is_diaria_volunteer !== undefined) {
        patch.is_diaria_volunteer = data.is_diaria_volunteer ? 1 : 0;
    }
    if (data.diaria_quota_limit !== undefined) {
        patch.diaria_quota_limit = Math.max(0, Math.min(100, Math.trunc(Number(data.diaria_quota_limit) || 0)));
    }
    if (data.current_status !== undefined) {
        patch.current_status = String(data.current_status || 'ATIVO').slice(0, 40) || 'ATIVO';
    }
    if (data.status_start_date !== undefined) patch.status_start_date = String(data.status_start_date || '').slice(0, 20);
    if (data.status_end_date !== undefined) patch.status_end_date = String(data.status_end_date || '').slice(0, 20);
    if (data.status_obs !== undefined) patch.status_obs = String(data.status_obs || '').slice(0, 500);
    if (data.is_driver !== undefined) patch.is_driver = data.is_driver ? 1 : 0;
    if (data.cnh_number !== undefined) patch.cnh_number = String(data.cnh_number || '').slice(0, 30);
    if (data.cnh_category !== undefined) patch.cnh_category = String(data.cnh_category || '').slice(0, 10);
    if (data.cnh_validity !== undefined) patch.cnh_validity = String(data.cnh_validity || '').slice(0, 20);
    if (data.driver_bi_designation !== undefined) {
        patch.driver_bi_designation = String(data.driver_bi_designation || '').trim().slice(0, 80);
    }
    if (data.ccve_status !== undefined) {
        patch.ccve_status = String(data.ccve_status || '').trim().toUpperCase().slice(0, 20);
    }
    if (data.ccve_validity !== undefined) {
        patch.ccve_validity = String(data.ccve_validity || '').trim().slice(0, 20);
    }
    if (data.is_active !== undefined) patch.is_active = Boolean(data.is_active);
    return patch;
};

/**
 * Serviço de gestão do efetivo (Pecúlio / RH).
 * Usa Cloud Firestore (`personnel`) quando configurado ou `localStorage` em fallback.
 */
export const personnelService = {
    async getAll(includeDeleted = false): Promise<Person[]> {
        const records =
            isFirebaseConfigured && db
                ? await getCached('personnel:raw', DEFAULT_SERVICE_CACHE_TTL_MS, async () => {
                      const snap = await getDocs(collection(db!, 'personnel'));
                      return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
                  })
                : readStore<any[]>(STORAGE_KEYS.PERSONNEL, []);

        const filtered = includeDeleted ? records : records.filter((r: any) => r.is_active !== false);
        return filtered
            .map((r) => mapRecordToPerson(r))
            .sort((a, b) => `${a.rank} ${a.war_name}`.localeCompare(`${b.rank} ${b.war_name}`));
    },

    async create(data: Partial<Person>) {
        if (isFirebaseConfigured) {
            const firestore = requireDb();
            const id = data.id || generateId('p');
            const payload = stripUndefined(buildPersonnelPayload(data));
            await setDoc(doc(firestore, 'personnel', id), payload);
            invalidateCache('personnel:raw');
            return mapRecordToPerson({ id, ...payload });
        }

        const records = readStore<any[]>(STORAGE_KEYS.PERSONNEL, []);
        const id = data.id || generateId('p');
        const record = { id, ...buildPersonnelPayload(data) };
        records.push(record);
        writeStore(STORAGE_KEYS.PERSONNEL, records);
        return mapRecordToPerson(record);
    },

    async update(id: string, data: Partial<Person>) {
        if (isFirebaseConfigured) {
            const firestore = requireDb();
            const ref = doc(firestore, 'personnel', id);
            const snap = await getDoc(ref);
            if (!snap.exists()) return null;

            const oldRecord = { id: snap.id, ...snap.data() } as Record<string, any>;
            const cleanPatch = stripUndefined(normalizePersonnelPatch(data));

            await updateDoc(ref, cleanPatch);
            invalidateCache('personnel:raw');
            const updatedRecord = { ...oldRecord, ...cleanPatch, id: snap.id } as Record<string, any>;

            const isSoftDelete = oldRecord.is_active !== false && updatedRecord.is_active === false;
            await recordFirestoreAuditLog(
                'personnel',
                id,
                isSoftDelete ? 'delete' : 'update',
                oldRecord,
                updatedRecord
            );

            return mapRecordToPerson(updatedRecord);
        }

        const records = readStore<any[]>(STORAGE_KEYS.PERSONNEL, []);
        const index = records.findIndex(r => String(r.id) === String(id));
        if (index === -1) return null;

        const oldRecord = { ...records[index] };
        const updatedRecord = {
            ...records[index],
            ...data,
            id: records[index].id,
        };
        records[index] = updatedRecord;
        writeStore(STORAGE_KEYS.PERSONNEL, records);

        const isSoftDelete = oldRecord.is_active !== false && updatedRecord.is_active === false;
        recordAuditLog('personnel', id, isSoftDelete ? 'delete' : 'update', oldRecord, updatedRecord);

        return mapRecordToPerson(updatedRecord);
    },

    async delete(id: string) {
        return this.update(id, { is_active: false });
    },

    /**
     * Grava ou atualiza vários registros em lote (otimizado para importação CSV).
     */
    async bulkUpsert(items: Array<{ id?: string; data: Partial<Person>; isNew?: boolean }>): Promise<void> {
        if (items.length === 0) return;

        if (isFirebaseConfigured) {
            const firestore = requireDb();
            const ops = items.map((item) => {
                const id = item.id || generateId('p');
                const payload = item.isNew
                    ? stripUndefined(buildPersonnelPayload(item.data))
                    : stripUndefined(normalizePersonnelPatch(item.data));
                return (batch: any) => {
                    batch.set(doc(firestore, 'personnel', id), payload, { merge: true });
                };
            });
            await commitInChunks(ops);
            invalidateCache('personnel:raw');
            return;
        }

        for (const item of items) {
            if (item.id && !item.isNew) {
                await this.update(item.id, item.data);
            } else {
                await this.create({ id: item.id, ...item.data });
            }
        }
    },

    mapRecordToPerson,
};
