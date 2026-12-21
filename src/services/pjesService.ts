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
import {
    ShiftType,
    normalizeDriverRequirement,
    normalizeTargetGroup,
    normalizeTargetGroupMode,
    normalizeTargetServiceTitles,
} from '../types';
import { db, isFirebaseConfigured, requireDb, stripUndefined } from '../lib/firebase';
import { commitInChunks } from './firestoreAudit';
import { DEFAULT_SERVICE_CACHE_TTL_MS, getCached, invalidateCachePrefix } from './memoryCache';
import { personnelService } from './personnelService';
import { externalPersonnelService } from './externalPersonnelService';
import { STORAGE_KEYS, generateId, readStore, writeStore } from './storage';
import { LEGACY_MODALITIES_MONTH, resolveModalityMonth } from '../logic/monthlyModalities';

const mapShiftType = (r: any): ShiftType => ({
    id: String(r.id),
    month_iso: resolveModalityMonth(r.month_iso),
    name: r.name || '',
    abbreviation: r.abbreviation || '',
    start_time: r.start_time || '07:00',
    end_time: r.end_time || '19:00',
    color: r.color || '#4ec9b0',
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
 * Serviços de PJES (Modalidades, Grade de Escalas e Voluntários).
 * Usa Cloud Firestore (`shift_types`, `schedules`, `pjes_volunteers`) quando configurado.
 */
export const shiftTypeService = {
    async getAll(monthIso?: string): Promise<ShiftType[]> {
        const cleanMonth = monthIso ? resolveModalityMonth(monthIso) : undefined;

        if (isFirebaseConfigured && db) {
            if (cleanMonth && cleanMonth !== LEGACY_MODALITIES_MONTH) {
                return getCached(`shift_types:${cleanMonth}`, DEFAULT_SERVICE_CACHE_TTL_MS, async () => {
                    const q = query(
                        collection(db!, 'shift_types'),
                        where('month_iso', '==', cleanMonth)
                    );
                    const snap = await getDocs(q);
                    return snap.docs.map((d) => mapShiftType({ id: d.id, ...d.data() }));
                });
            }

            const all = await getCached('shift_types:all', DEFAULT_SERVICE_CACHE_TTL_MS, async () => {
                const snap = await getDocs(collection(db!, 'shift_types'));
                return snap.docs.map((d) => mapShiftType({ id: d.id, ...d.data() }));
            });

            return cleanMonth ? all.filter((item) => resolveModalityMonth(item.month_iso) === cleanMonth) : all;
        }

        const records = readStore<any[]>(STORAGE_KEYS.SHIFT_TYPES, []).map(mapShiftType);
        return cleanMonth
            ? records.filter((item) => resolveModalityMonth(item.month_iso) === cleanMonth)
            : records;
    },

    async getAvailableMonths(): Promise<string[]> {
        const all = await this.getAll();
        const set = new Set<string>();
        for (const item of all) {
            set.add(resolveModalityMonth(item.month_iso));
        }
        return Array.from(set).sort((a, b) => b.localeCompare(a));
    },

    async create(data: Partial<ShiftType>) {
        const id = data.id || generateId('st');
        const payload = {
            month_iso: resolveModalityMonth(data.month_iso),
            name: data.name || '',
            abbreviation: data.abbreviation || '',
            start_time: data.start_time || '07:00',
            end_time: data.end_time || '19:00',
            color: data.color || '#4ec9b0',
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
            await setDoc(doc(firestore, 'shift_types', id), stripUndefined(payload));
            invalidateCachePrefix('shift_types');
            return { id, ...payload };
        }

        const records = readStore<any[]>(STORAGE_KEYS.SHIFT_TYPES, []);
        const record = { id, ...payload };
        records.push(record);
        writeStore(STORAGE_KEYS.SHIFT_TYPES, records);
        return record;
    },

    async cloneToMonth(
        targetMonthIso: string,
        items: Array<{ source: ShiftType; specific_days: string; days_mask?: string }>
    ): Promise<ShiftType[]> {
        if (items.length === 0) return [];
        const targetMonth = resolveModalityMonth(targetMonthIso);
        const created: ShiftType[] = items.map(({ source, specific_days, days_mask }) => ({
            id: generateId('st'),
            month_iso: targetMonth,
            name: source.name || '',
            abbreviation: source.abbreviation || '',
            start_time: source.start_time || '07:00',
            end_time: source.end_time || '19:00',
            color: source.color || '#4ec9b0',
            personnel_count: Number(source.personnel_count) || 1,
            requires_driver: normalizeDriverRequirement(source.requires_driver),
            days_mask: days_mask ?? source.days_mask ?? '0,1,2,3,4,5,6',
            specific_days: specific_days || '',
            custom_quota_limit: Number(source.custom_quota_limit) || 0,
            target_group_mode: normalizeTargetGroupMode(source.target_group_mode),
            target_group: normalizeTargetGroup(source.target_group),
            target_service_titles: normalizeTargetServiceTitles(source.target_service_titles),
        }));

        if (isFirebaseConfigured) {
            const firestore = requireDb();
            await commitInChunks(
                created.map((rec) => (batch) => {
                    const { id, ...payload } = rec;
                    batch.set(doc(firestore, 'shift_types', id), stripUndefined(payload));
                })
            );
            invalidateCachePrefix('shift_types');
            return created;
        }

        const records = readStore<any[]>(STORAGE_KEYS.SHIFT_TYPES, []);
        writeStore(STORAGE_KEYS.SHIFT_TYPES, [...records, ...created]);
        return created;
    },

    async update(id: string, data: Partial<ShiftType>) {
        if (isFirebaseConfigured) {
            const firestore = requireDb();
            const ref = doc(firestore, 'shift_types', id);
            const snap = await getDoc(ref);
            if (!snap.exists()) return null;
            const patch = stripUndefined({ ...data }) as Record<string, any>;
            delete patch.id;
            if (patch.month_iso !== undefined) {
                patch.month_iso = resolveModalityMonth(patch.month_iso);
            }
            if (patch.requires_driver !== undefined) patch.requires_driver = normalizeDriverRequirement(patch.requires_driver);
            if (patch.personnel_count !== undefined) {
                patch.personnel_count = Math.max(0, Math.min(200, Math.trunc(Number(patch.personnel_count) || 0)));
            }
            if (patch.custom_quota_limit !== undefined) {
                patch.custom_quota_limit = Math.max(0, Math.min(100, Math.trunc(Number(patch.custom_quota_limit) || 0)));
            }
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
            invalidateCachePrefix('shift_types');
            return { id: snap.id, ...snap.data(), ...patch };
        }

        const records = readStore<any[]>(STORAGE_KEYS.SHIFT_TYPES, []);
        const idx = records.findIndex(r => String(r.id) === String(id));
        if (idx === -1) return null;
        records[idx] = { ...records[idx], ...data, id: records[idx].id };
        writeStore(STORAGE_KEYS.SHIFT_TYPES, records);
        return records[idx];
    },

    async delete(id: string) {
        if (isFirebaseConfigured) {
            const firestore = requireDb();
            await deleteDoc(doc(firestore, 'shift_types', id));
            invalidateCachePrefix('shift_types');
            return;
        }

        const records = readStore<any[]>(STORAGE_KEYS.SHIFT_TYPES, []);
        writeStore(
            STORAGE_KEYS.SHIFT_TYPES,
            records.filter(r => String(r.id) !== String(id))
        );
    },
};

export const scheduleService = {
    async getByMonth(monthIso: string): Promise<any[]> {
        const start = `${monthIso}-01`;
        const end = `${monthIso}-31`;

        if (isFirebaseConfigured && db) {
            const q = query(
                collection(db, 'schedules'),
                where('date_iso', '>=', start),
                where('date_iso', '<=', end)
            );
            const snap = await getDocs(q);
            return snap.docs
                .map((d) => ({ id: d.id, ...d.data() }))
                .sort((a: any, b: any) => String(a.date_iso).localeCompare(String(b.date_iso)));
        }

        const records = readStore<any[]>(STORAGE_KEYS.SCHEDULES, []);
        return records
            .filter(r => r.date_iso >= start && r.date_iso <= end)
            .sort((a, b) => String(a.date_iso).localeCompare(String(b.date_iso)));
    },

    async updateOrCreate(personnelId: string, dateIso: string, shiftCode: string) {
        const cleanCode = (shiftCode || '').trim();

        if (isFirebaseConfigured) {
            const firestore = requireDb();
            const docId = `${personnelId}_${dateIso}`;
            const ref = doc(firestore, 'schedules', docId);

            if (!cleanCode) {
                await deleteDoc(ref);
                return;
            }

            const payload = {
                personnel: personnelId,
                date_iso: dateIso,
                shift_code: cleanCode.toUpperCase(),
            };
            await setDoc(ref, payload);
            return { id: docId, ...payload };
        }

        const records = readStore<any[]>(STORAGE_KEYS.SCHEDULES, []);
        const idx = records.findIndex(
            r => String(r.personnel) === String(personnelId) && r.date_iso === dateIso
        );

        if (!cleanCode) {
            if (idx !== -1) {
                records.splice(idx, 1);
                writeStore(STORAGE_KEYS.SCHEDULES, records);
            }
            return;
        }

        const upperCode = cleanCode.toUpperCase();
        if (idx !== -1) {
            records[idx] = { ...records[idx], shift_code: upperCode };
            writeStore(STORAGE_KEYS.SCHEDULES, records);
            return records[idx];
        }

        const created = {
            id: generateId('sc'),
            personnel: personnelId,
            date_iso: dateIso,
            shift_code: upperCode,
        };
        records.push(created);
        writeStore(STORAGE_KEYS.SCHEDULES, records);
        return created;
    },

    async clearMonth(monthIso: string, shiftCodes?: string[]) {
        const start = `${monthIso}-01`;
        const end = `${monthIso}-31`;
        const codeSet = shiftCodes
            ? new Set(shiftCodes.map(c => (c || '').trim().toUpperCase()).filter(Boolean))
            : null;

        if (codeSet && codeSet.size === 0) return;

        if (isFirebaseConfigured) {
            const firestore = requireDb();
            const q = query(
                collection(firestore, 'schedules'),
                where('date_iso', '>=', start),
                where('date_iso', '<=', end)
            );
            const snap = await getDocs(q);
            const docsToDelete = codeSet
                ? snap.docs.filter((d) =>
                    codeSet.has(String(d.data().shift_code || '').trim().toUpperCase())
                )
                : snap.docs;

            await commitInChunks(
                docsToDelete.map((d) => (batch) => {
                    batch.delete(d.ref);
                })
            );
            return;
        }

        const records = readStore<any[]>(STORAGE_KEYS.SCHEDULES, []);
        const remaining = records.filter(r => {
            if (r.date_iso < start || r.date_iso > end) return true;
            if (!codeSet) return false;
            return !codeSet.has(String(r.shift_code || '').trim().toUpperCase());
        });
        writeStore(STORAGE_KEYS.SCHEDULES, remaining);
    },
};

export const volunteerService = {
    async getByMonth(monthIso: string): Promise<any[]> {
        const [rawRecords, organicPersonnel, externalPersonnel] = await Promise.all([
            (async () => {
                if (isFirebaseConfigured && db) {
                    const q = query(collection(db, 'pjes_volunteers'), where('month_iso', '==', monthIso));
                    const snap = await getDocs(q);
                    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
                }
                return readStore<any[]>(STORAGE_KEYS.PJES_VOLUNTEERS, []).filter(
                    r => r.month_iso === monthIso
                );
            })(),
            personnelService.getAll(true),
            externalPersonnelService.getAll(true),
        ]);

        const pMap = new Map(
            [...organicPersonnel, ...externalPersonnel].map(p => [p.id, p])
        );

        return rawRecords.map((r: any) => ({
            id: String(r.id),
            personnel: r.personnel,
            month_iso: r.month_iso,
            is_volunteer: r.is_volunteer ? 1 : 0,
            quota_limit: r.quota_limit !== undefined && r.quota_limit !== null ? Number(r.quota_limit) : 6,
            is_diaria_volunteer: r.is_diaria_volunteer ? 1 : 0,
            diaria_quota_limit: Number(r.diaria_quota_limit) || 0,
            expand: {
                personnel: pMap.get(String(r.personnel)),
            },
        }));
    },

    async update(id: string, data: any) {
        if (isFirebaseConfigured) {
            const firestore = requireDb();
            const ref = doc(firestore, 'pjes_volunteers', id);
            const snap = await getDoc(ref);
            if (!snap.exists()) return null;
            const patch = stripUndefined({ ...data }) as Record<string, any>;
            delete patch.id;
            if (patch.is_volunteer !== undefined) patch.is_volunteer = patch.is_volunteer ? 1 : 0;
            if (patch.is_diaria_volunteer !== undefined) {
                patch.is_diaria_volunteer = patch.is_diaria_volunteer ? 1 : 0;
            }
            if (patch.quota_limit !== undefined) {
                patch.quota_limit = Math.max(0, Math.min(100, Math.trunc(Number(patch.quota_limit) || 0)));
            }
            if (patch.diaria_quota_limit !== undefined) {
                patch.diaria_quota_limit = Math.max(0, Math.min(100, Math.trunc(Number(patch.diaria_quota_limit) || 0)));
            }
            await updateDoc(ref, patch);
            invalidateCachePrefix('shift_types');
            return { id: snap.id, ...snap.data(), ...patch };
        }

        const records = readStore<any[]>(STORAGE_KEYS.PJES_VOLUNTEERS, []);
        const idx = records.findIndex(r => String(r.id) === String(id));
        if (idx === -1) return null;
        records[idx] = { ...records[idx], ...data, id: records[idx].id };
        writeStore(STORAGE_KEYS.PJES_VOLUNTEERS, records);
        return records[idx];
    },

    async upsert(personnelId: string, monthIso: string, data: any) {
        const payload = {
            personnel: personnelId,
            month_iso: monthIso,
            is_volunteer: data.is_volunteer ? 1 : 0,
            quota_limit: Math.max(0, Math.min(100, Math.trunc(Number(data.quota_limit) || 0))),
            is_diaria_volunteer: data.is_diaria_volunteer ? 1 : 0,
            diaria_quota_limit: Math.max(0, Math.min(100, Math.trunc(Number(data.diaria_quota_limit) || 0))),
        };

        if (isFirebaseConfigured) {
            const firestore = requireDb();
            const docId = `${monthIso}_${personnelId}`;
            await setDoc(doc(firestore, 'pjes_volunteers', docId), payload, { merge: true });
            return { id: docId, ...payload };
        }

        const records = readStore<any[]>(STORAGE_KEYS.PJES_VOLUNTEERS, []);
        const idx = records.findIndex(
            r => String(r.personnel) === String(personnelId) && r.month_iso === monthIso
        );

        if (idx !== -1) {
            records[idx] = { ...records[idx], ...payload };
            writeStore(STORAGE_KEYS.PJES_VOLUNTEERS, records);
            return records[idx];
        }

        const created = { id: generateId('vol'), ...payload };
        records.push(created);
        writeStore(STORAGE_KEYS.PJES_VOLUNTEERS, records);
        return created;
    },

    async upsertBatch(
        monthIso: string,
        items: Array<{
            personnelId: string;
            is_volunteer: boolean | number;
            quota_limit: number;
            is_diaria_volunteer: boolean | number;
            diaria_quota_limit: number;
        }>
    ) {
        if (items.length === 0) return;

        const sanitized = items.map((item) => ({
            personnel: String(item.personnelId),
            month_iso: monthIso,
            is_volunteer: item.is_volunteer ? 1 : 0,
            quota_limit: Math.max(0, Math.min(100, Math.trunc(Number(item.quota_limit) || 0))),
            is_diaria_volunteer: item.is_diaria_volunteer ? 1 : 0,
            diaria_quota_limit: Math.max(0, Math.min(100, Math.trunc(Number(item.diaria_quota_limit) || 0))),
        }));

        if (isFirebaseConfigured) {
            const firestore = requireDb();
            await commitInChunks(
                sanitized.map((payload) => (batch) => {
                    const docId = `${monthIso}_${payload.personnel}`;
                    batch.set(doc(firestore, 'pjes_volunteers', docId), payload, { merge: true });
                })
            );
            return;
        }

        const records = readStore<any[]>(STORAGE_KEYS.PJES_VOLUNTEERS, []);
        for (const payload of sanitized) {
            const idx = records.findIndex(
                (r) => String(r.personnel) === String(payload.personnel) && r.month_iso === monthIso
            );
            if (idx !== -1) {
                records[idx] = { ...records[idx], ...payload };
            } else {
                records.push({ id: generateId('vol'), ...payload });
            }
        }
        writeStore(STORAGE_KEYS.PJES_VOLUNTEERS, records);
    },
};
