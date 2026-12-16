import {
    collection,
    deleteDoc,
    doc,
    getDoc,
    getDocs,
    query,
    setDoc,
    updateDoc,
    where,
} from 'firebase/firestore';
import { db, isFirebaseConfigured, requireDb, stripUndefined } from '../lib/firebase';
import {
    normalizeDriverRequirement,
    normalizeTargetGroup,
    normalizeTargetGroupMode,
    normalizeTargetServiceTitles,
} from '../types';
import { commitInChunks } from './firestoreAudit';
import { DEFAULT_SERVICE_CACHE_TTL_MS, getCached, invalidateCache } from './memoryCache';
import { scheduleService, shiftTypeService } from './pjesService';
import { STORAGE_KEYS, generateId, readStore, writeStore } from './storage';

const mapDiariaType = (r: any) => ({
    id: String(r.id),
    name: r.name || '',
    abbreviation: r.abbreviation || '',
    color: r.color || '#f59e0b',
    start_time: r.start_time || '00:00',
    end_time: r.end_time || '23:59',
    value: Number(r.value) || 180,
    personnel_count: Number(r.personnel_count) || 1,
    requires_driver: normalizeDriverRequirement(r.requires_driver),
    days_mask: r.days_mask || '0,1,2,3,4,5,6',
    specific_days: r.specific_days || '',
    custom_quota_limit: Number(r.custom_quota_limit) || 0,
    target_group_mode: normalizeTargetGroupMode(r.target_group_mode),
    target_group: normalizeTargetGroup(r.target_group),
    target_service_titles: normalizeTargetServiceTitles(r.target_service_titles),
});

/**
 * Serviços de Diárias e Apuração Financeira.
 * Usa Cloud Firestore (`diaria_types`, `diaria_schedules`) quando configurado.
 */
export const diariaTypeService = {
    async getAll(): Promise<any[]> {
        if (isFirebaseConfigured && db) {
            return getCached('diaria_types', DEFAULT_SERVICE_CACHE_TTL_MS, async () => {
                const snap = await getDocs(collection(db!, 'diaria_types'));
                return snap.docs.map((d) => mapDiariaType({ id: d.id, ...d.data() }));
            });
        }

        const records = readStore<any[]>(STORAGE_KEYS.DIARIA_TYPES, []);
        return records.map(mapDiariaType);
    },

    async create(data: any) {
        const id = data.id || generateId('dt');
        const payload = {
            name: data.name || '',
            abbreviation: data.abbreviation || '',
            color: data.color || '#f59e0b',
            start_time: data.start_time || '00:00',
            end_time: data.end_time || '23:59',
            value: Number(data.value) || 180,
            personnel_count: Number(data.personnel_count) || 1,
            requires_driver: normalizeDriverRequirement(data.requires_driver),
            days_mask: data.days_mask || '0,1,2,3,4,5,6',
            specific_days: data.specific_days || '',
            custom_quota_limit: Number(data.custom_quota_limit) || 0,
            target_group_mode: normalizeTargetGroupMode(data.target_group_mode),
            target_group: normalizeTargetGroup(data.target_group),
            target_service_titles: normalizeTargetServiceTitles(data.target_service_titles),
        };

        if (isFirebaseConfigured) {
            const firestore = requireDb();
            await setDoc(doc(firestore, 'diaria_types', id), stripUndefined(payload));
            invalidateCache('diaria_types');
            return { id, ...payload };
        }

        const records = readStore<any[]>(STORAGE_KEYS.DIARIA_TYPES, []);
        const record = { id, ...payload };
        records.push(record);
        writeStore(STORAGE_KEYS.DIARIA_TYPES, records);
        return record;
    },

    async update(id: string, data: any) {
        if (isFirebaseConfigured) {
            const firestore = requireDb();
            const ref = doc(firestore, 'diaria_types', id);
            const snap = await getDoc(ref);
            if (!snap.exists()) return null;
            const patch = stripUndefined({ ...data }) as Record<string, any>;
            delete patch.id;
            if (patch.requires_driver !== undefined) patch.requires_driver = normalizeDriverRequirement(patch.requires_driver);
            if (patch.personnel_count !== undefined) {
                patch.personnel_count = Math.max(0, Math.min(200, Math.trunc(Number(patch.personnel_count) || 0)));
            }
            if (patch.custom_quota_limit !== undefined) {
                patch.custom_quota_limit = Math.max(0, Math.min(100, Math.trunc(Number(patch.custom_quota_limit) || 0)));
            }
            if (patch.value !== undefined) patch.value = Math.max(0, Number(patch.value) || 0);
            if (patch.target_group_mode !== undefined) {
                patch.target_group_mode = normalizeTargetGroupMode(patch.target_group_mode);
            }
            if (patch.target_group !== undefined) {
                patch.target_group = normalizeTargetGroup(patch.target_group);
            }
            if (patch.target_service_titles !== undefined) {
                patch.target_service_titles = normalizeTargetServiceTitles(patch.target_service_titles);
            }
            await updateDoc(ref, patch);
            invalidateCache('diaria_types');
            return { id: snap.id, ...snap.data(), ...patch };
        }

        const records = readStore<any[]>(STORAGE_KEYS.DIARIA_TYPES, []);
        const idx = records.findIndex(r => String(r.id) === String(id));
        if (idx === -1) return null;
        records[idx] = { ...records[idx], ...data, id: records[idx].id };
        writeStore(STORAGE_KEYS.DIARIA_TYPES, records);
        return records[idx];
    },

    async delete(id: string) {
        if (isFirebaseConfigured) {
            const firestore = requireDb();
            await deleteDoc(doc(firestore, 'diaria_types', id));
            invalidateCache('diaria_types');
            return;
        }

        const records = readStore<any[]>(STORAGE_KEYS.DIARIA_TYPES, []);
        writeStore(
            STORAGE_KEYS.DIARIA_TYPES,
            records.filter(r => String(r.id) !== String(id))
        );
    },
};

export const diariaScheduleService = {
    async getByMonth(monthIso: string): Promise<any[]> {
        const start = `${monthIso}-01`;
        const end = `${monthIso}-31`;

        const [rawRecords, types] = await Promise.all([
            (async () => {
                if (isFirebaseConfigured && db) {
                    const q = query(
                        collection(db, 'diaria_schedules'),
                        where('date_iso', '>=', start),
                        where('date_iso', '<=', end)
                    );
                    const snap = await getDocs(q);
                    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
                }
                return readStore<any[]>(STORAGE_KEYS.DIARIA_SCHEDULES, []).filter(
                    r => r.date_iso >= start && r.date_iso <= end
                );
            })(),
            diariaTypeService.getAll(),
        ]);

        const typeMap = new Map(types.map(t => [t.id, t]));

        return rawRecords
            .sort((a: any, b: any) => String(a.date_iso).localeCompare(String(b.date_iso)))
            .map((r: any) => ({
                id: String(r.id),
                personnel: r.personnel,
                date_iso: r.date_iso,
                diaria_type: r.diaria_type,
                expand: {
                    diaria_type: typeMap.get(String(r.diaria_type)),
                },
            }));
    },

    async updateOrCreate(personnelId: string, dateIso: string, typeId: string | null) {
        if (isFirebaseConfigured) {
            const firestore = requireDb();
            const docId = `${personnelId}_${dateIso}`;
            const ref = doc(firestore, 'diaria_schedules', docId);

            if (typeId === null) {
                await deleteDoc(ref);
                return;
            }

            const payload = {
                personnel: personnelId,
                date_iso: dateIso,
                diaria_type: typeId,
            };
            await setDoc(ref, payload);
            return { id: docId, ...payload };
        }

        const records = readStore<any[]>(STORAGE_KEYS.DIARIA_SCHEDULES, []);
        const idx = records.findIndex(
            r => String(r.personnel) === String(personnelId) && r.date_iso === dateIso
        );

        if (typeId === null) {
            if (idx !== -1) {
                records.splice(idx, 1);
                writeStore(STORAGE_KEYS.DIARIA_SCHEDULES, records);
            }
            return;
        }

        if (idx !== -1) {
            records[idx] = { ...records[idx], diaria_type: typeId };
            writeStore(STORAGE_KEYS.DIARIA_SCHEDULES, records);
            return records[idx];
        }

        const created = {
            id: generateId('ds'),
            personnel: personnelId,
            date_iso: dateIso,
            diaria_type: typeId,
        };
        records.push(created);
        writeStore(STORAGE_KEYS.DIARIA_SCHEDULES, records);
        return created;
    },

    async clearMonth(monthIso: string, diariaTypeIds?: string[]) {
        const start = `${monthIso}-01`;
        const end = `${monthIso}-31`;
        const typeSet = diariaTypeIds
            ? new Set(diariaTypeIds.map(id => String(id || '').trim()).filter(Boolean))
            : null;

        if (typeSet && typeSet.size === 0) return;

        if (isFirebaseConfigured) {
            const firestore = requireDb();
            const q = query(
                collection(firestore, 'diaria_schedules'),
                where('date_iso', '>=', start),
                where('date_iso', '<=', end)
            );
            const snap = await getDocs(q);
            const docsToDelete = typeSet
                ? snap.docs.filter((d) =>
                    typeSet.has(String(d.data().diaria_type || '').trim())
                )
                : snap.docs;

            await commitInChunks(
                docsToDelete.map((d) => (batch) => {
                    batch.delete(d.ref);
                })
            );
            return;
        }

        const records = readStore<any[]>(STORAGE_KEYS.DIARIA_SCHEDULES, []);
        const remaining = records.filter(r => {
            if (r.date_iso < start || r.date_iso > end) return true;
            if (!typeSet) return false;
            return !typeSet.has(String(r.diaria_type || '').trim());
        });
        writeStore(STORAGE_KEYS.DIARIA_SCHEDULES, remaining);
    },
};

export const financeService = {
    async getRecords(monthIso: string) {
        const [schedules, diariaSchedules, types, shiftTypes] = await Promise.all([
            scheduleService.getByMonth(monthIso),
            diariaScheduleService.getByMonth(monthIso),
            diariaTypeService.getAll(),
            shiftTypeService.getAll(),
        ]);
        return { schedules, diariaSchedules, types, shiftTypes };
    },
};
