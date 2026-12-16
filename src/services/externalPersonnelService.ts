import { collection, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { Person } from '../types';
import { db, isFirebaseConfigured, requireDb, stripUndefined } from '../lib/firebase';
import { DEFAULT_SERVICE_CACHE_TTL_MS, getCached, invalidateCache } from './memoryCache';
import { STORAGE_KEYS, generateId, readStore, writeStore } from './storage';

const mapExternalToPerson = (r: any): Person => ({
    id: String(r?.id ?? ''),
    id_number: String(r?.id_number || ''),
    rank: String(r?.rank || 'SD'),
    war_name: String(r?.war_name || ''),
    full_name: String(r?.full_name || ''),
    role: r?.origin_ome ? `EXTERNO (${r.origin_ome})` : 'EXTERNO',
    is_volunteer: 0,
    quota_limit: 0,
    is_diaria_volunteer: 0,
    diaria_quota_limit: 0,
    current_status: 'ATIVO',
    status_start_date: null,
    status_end_date: null,
    status_obs: null,
    is_driver: r?.is_driver ? 1 : 0,
    cnh_number: null,
    cnh_category: r?.cnh_category ? String(r.cnh_category) : null,
    cnh_validity: null,
    is_active: r?.is_active !== false,
    is_external: true,
    origin_ome: String(r?.origin_ome || ''),
    phone: r?.phone ? String(r.phone) : null,
    notes: r?.notes ? String(r.notes) : null,
});

const buildExternalPayload = (data: Partial<Person>) => ({
    id_number: String(data.id_number || '').trim().slice(0, 40),
    rank: String(data.rank || 'SD').trim().slice(0, 30) || 'SD',
    war_name: String(data.war_name || '').trim().toUpperCase().slice(0, 80),
    full_name: String(data.full_name || '').trim().slice(0, 160),
    origin_ome: String(data.origin_ome || '').trim().toUpperCase().slice(0, 80),
    phone: String(data.phone || '').trim().slice(0, 40),
    is_driver: data.is_driver ? 1 : 0,
    cnh_category: String(data.cnh_category || '').trim().toUpperCase().slice(0, 10),
    notes: String(data.notes || '').trim().slice(0, 300),
    is_active: data.is_active !== false,
});

/**
 * Serviço independente para policiais de outras OMEs que atuam em PJES & Diárias.
 * Coleção isolada `external_personnel`, sem contaminar `personnel` (Pecúlio / P1).
 */
export const externalPersonnelService = {
    async getAll(includeInactive = false): Promise<Person[]> {
        const records =
            isFirebaseConfigured && db
                ? await getCached('external_personnel:raw', DEFAULT_SERVICE_CACHE_TTL_MS, async () => {
                      const snap = await getDocs(collection(db!, 'external_personnel'));
                      return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
                  })
                : readStore<any[]>(STORAGE_KEYS.EXTERNAL_PERSONNEL, []);

        const filtered = includeInactive ? records : records.filter((r: any) => r.is_active !== false);
        return filtered
            .map((r) => mapExternalToPerson(r))
            .sort((a, b) => `${a.rank} ${a.war_name}`.localeCompare(`${b.rank} ${b.war_name}`, 'pt-BR'));
    },

    async create(data: Partial<Person>): Promise<Person> {
        const id = data.id && String(data.id).startsWith('ext_') ? String(data.id) : generateId('ext');
        const payload = buildExternalPayload(data);

        if (isFirebaseConfigured) {
            const firestore = requireDb();
            await setDoc(
                doc(firestore, 'external_personnel', id),
                stripUndefined({
                    id,
                    ...payload,
                    created_at: serverTimestamp(),
                    updated_at: serverTimestamp(),
                })
            );
            invalidateCache('external_personnel:raw');
            return mapExternalToPerson({ id, ...payload });
        }

        const records = readStore<any[]>(STORAGE_KEYS.EXTERNAL_PERSONNEL, []);
        const record = { id, ...payload, created_at: new Date().toISOString() };
        records.push(record);
        writeStore(STORAGE_KEYS.EXTERNAL_PERSONNEL, records);
        return mapExternalToPerson(record);
    },

    async update(id: string, data: Partial<Person>): Promise<Person | null> {
        const patch: Record<string, any> = {};
        if (data.id_number !== undefined) patch.id_number = String(data.id_number || '').trim().slice(0, 40);
        if (data.rank !== undefined) patch.rank = String(data.rank || 'SD').trim().slice(0, 30) || 'SD';
        if (data.war_name !== undefined) patch.war_name = String(data.war_name || '').trim().toUpperCase().slice(0, 80);
        if (data.full_name !== undefined) patch.full_name = String(data.full_name || '').trim().slice(0, 160);
        if (data.origin_ome !== undefined) patch.origin_ome = String(data.origin_ome || '').trim().toUpperCase().slice(0, 80);
        if (data.phone !== undefined) patch.phone = String(data.phone || '').trim().slice(0, 40);
        if (data.is_driver !== undefined) patch.is_driver = data.is_driver ? 1 : 0;
        if (data.cnh_category !== undefined) patch.cnh_category = String(data.cnh_category || '').trim().toUpperCase().slice(0, 10);
        if (data.notes !== undefined) patch.notes = String(data.notes || '').trim().slice(0, 300);
        if (data.is_active !== undefined) patch.is_active = Boolean(data.is_active);

        if (isFirebaseConfigured) {
            const firestore = requireDb();
            const ref = doc(firestore, 'external_personnel', id);
            const snap = await getDoc(ref);
            if (!snap.exists()) return null;
            await updateDoc(ref, stripUndefined({ ...patch, updated_at: serverTimestamp() }));
            invalidateCache('external_personnel:raw');
            return mapExternalToPerson({ id: snap.id, ...snap.data(), ...patch });
        }

        const records = readStore<any[]>(STORAGE_KEYS.EXTERNAL_PERSONNEL, []);
        const idx = records.findIndex((r) => String(r.id) === String(id));
        if (idx === -1) return null;
        records[idx] = { ...records[idx], ...patch, updated_at: new Date().toISOString() };
        writeStore(STORAGE_KEYS.EXTERNAL_PERSONNEL, records);
        return mapExternalToPerson(records[idx]);
    },

    async delete(id: string): Promise<void> {
        if (isFirebaseConfigured) {
            const firestore = requireDb();
            await deleteDoc(doc(firestore, 'external_personnel', id));
            invalidateCache('external_personnel:raw');
            return;
        }

        const records = readStore<any[]>(STORAGE_KEYS.EXTERNAL_PERSONNEL, []);
        writeStore(
            STORAGE_KEYS.EXTERNAL_PERSONNEL,
            records.filter((r) => String(r.id) !== String(id))
        );
    },
};
