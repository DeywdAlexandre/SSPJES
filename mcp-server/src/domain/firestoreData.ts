import { FieldPath, FieldValue } from 'firebase-admin/firestore';
import { buildMcpAuditPayload } from '../audit.js';
import { getAdminFirestore } from '../firebaseAdmin.js';
import { TtlCache } from './ttlCache.js';
import {
    DiariaScheduleDoc,
    DiariaType,
    McpActorContext,
    McpTokenDoc,
    McpTokenScope,
    MonthlyRoster,
    P1Absence,
    P1Vacation,
    Person,
    PjesVolunteerDoc,
    ScheduleBlock,
    ScheduleBlockReason,
    ScheduleDoc,
    ShiftType,
    Vehicle,
    normalizeDriverRequirement,
    normalizeTargetGroup,
    normalizeTargetGroupMode,
    normalizeTargetServiceTitles,
} from '../types.js';

export interface LeanRosterPerson {
    id: string;
    id_number: string;
    rank: string;
    war_name: string;
    is_volunteer: number;
    quota_limit: number;
    is_diaria_volunteer: number;
    diaria_quota_limit: number;
    is_external: boolean;
    origin_ome: string | null;
}

export interface ReferenceBundle {
    people: LeanRosterPerson[];
    shiftTypes: ShiftType[];
    diariaTypes: DiariaType[];
    roster: MonthlyRoster | null;
}

export interface PersonMonthScheduleSlice {
    onVacation: boolean;
    absences: P1Absence[];
    pjesSchedules: ScheduleDoc[];
    diariaSchedules: DiariaScheduleDoc[];
    scheduleBlocks: ScheduleBlock[];
    volunteerDoc: PjesVolunteerDoc | null;
}

const LEGACY_MODALITIES_MONTH = '2026-12';
const MONTH_ISO_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

function resolveModalityMonth(monthIso?: string | null): string {
    const clean = String(monthIso || '').trim();
    return MONTH_ISO_RE.test(clean) ? clean : LEGACY_MODALITIES_MONTH;
}

function getCurrentRecifeMonthIso(): string {
    return new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString().slice(0, 7);
}

export interface BulkWriteInput {
    pjes: Array<{ personnelId: string; dateIso: string; shiftCode: string }>;
    diarias: Array<{ personnelId: string; dateIso: string; diariaTypeId: string }>;
    blocks: Array<{
        personnelId: string;
        dateIso: string;
        reason: ScheduleBlockReason;
        note: string | null;
    }>;
}

export interface BulkWriteSummary {
    pjesWritten: number;
    diariasWritten: number;
    blocksWritten: number;
}

export interface McpDataStore {
    getPersonById(personnelId: string): Promise<Person | null>;
    getAllPersonnel(includeExternal?: boolean): Promise<Person[]>;
    getVacations(year?: number): Promise<P1Vacation[]>;
    getAbsences(activeSinceIso?: string): Promise<P1Absence[]>;
    getRosterByMonth(monthIso: string): Promise<MonthlyRoster | null>;
    getShiftTypes(monthIso?: string): Promise<ShiftType[]>;
    getDiariaTypes(monthIso?: string): Promise<DiariaType[]>;
    createShiftType(data: Omit<ShiftType, 'id'>): Promise<ShiftType>;
    updateShiftType(
        id: string,
        patch: Partial<ShiftType>
    ): Promise<{ before: ShiftType; after: ShiftType } | null>;
    createDiariaType(data: Omit<DiariaType, 'id'>): Promise<DiariaType>;
    updateDiariaType(
        id: string,
        patch: Partial<DiariaType>
    ): Promise<{ before: DiariaType; after: DiariaType } | null>;
    getSchedulesByMonth(monthIso: string): Promise<ScheduleDoc[]>;
    getDiariaSchedulesByMonth(monthIso: string): Promise<DiariaScheduleDoc[]>;
    getScheduleBlocksByMonth(monthIso: string): Promise<ScheduleBlock[]>;
    getVolunteersByMonth(monthIso: string): Promise<PjesVolunteerDoc[]>;
    getVehicles(): Promise<Vehicle[]>;
    getCachedReferenceBundle(monthIso: string): Promise<ReferenceBundle>;
    getPersonMonthScheduleSlice(
        personnelId: string,
        monthIso: string
    ): Promise<PersonMonthScheduleSlice>;
    findActiveMcpTokenByHash(tokenHash: string): Promise<McpTokenDoc | null>;
    touchMcpTokenUsage(tokenId: string): Promise<void>;
    setPjesSchedule(personnelId: string, dateIso: string, shiftCode: string): Promise<ScheduleDoc>;
    deletePjesSchedule(personnelId: string, dateIso: string): Promise<ScheduleDoc | null>;
    setDiariaSchedule(
        personnelId: string,
        dateIso: string,
        diariaTypeId: string
    ): Promise<DiariaScheduleDoc>;
    deleteDiariaSchedule(personnelId: string, dateIso: string): Promise<DiariaScheduleDoc | null>;
    setScheduleBlock(
        personnelId: string,
        dateIso: string,
        reason: ScheduleBlockReason,
        note: string | null
    ): Promise<ScheduleBlock>;
    deleteScheduleBlock(personnelId: string, dateIso: string): Promise<ScheduleBlock | null>;
        upsertVolunteer(
        personnelId: string,
        monthIso: string,
        patch: {
            is_volunteer?: boolean;
            quota_limit?: number;
            is_diaria_volunteer?: boolean;
            diaria_quota_limit?: number;
        },
        fallbackPerson?: Person
    ): Promise<{ before: PjesVolunteerDoc | null; after: PjesVolunteerDoc }>;
    applyBulkImport(input: BulkWriteInput): Promise<BulkWriteSummary>;
    recordAudit(
        collectionName: string,
        recordId: string,
        action: 'create' | 'update' | 'delete',
        oldData: unknown,
        newData: unknown,
        note?: string,
        actor?: McpActorContext
    ): Promise<void>;
}

function mapPersonDoc(id: string, d: Record<string, any>, isExternal = false): Person {
    return {
        id: String(id),
        full_name: d.full_name ?? null,
        id_number: String(d.id_number || ''),
        rank: String(d.rank || ''),
        war_name: String(d.war_name || ''),
        role: d.role ?? null,
        is_volunteer: d.is_volunteer ? 1 : 0,
        quota_limit: Number(d.quota_limit) || 0,
        is_diaria_volunteer: d.is_diaria_volunteer ? 1 : 0,
        diaria_quota_limit: Number(d.diaria_quota_limit) || 0,
        current_status: String(d.current_status || 'ATIVO'),
        status_start_date: d.status_start_date ?? null,
        status_end_date: d.status_end_date ?? null,
        status_obs: d.status_obs ?? null,
        is_driver: d.is_driver ? 1 : 0,
        cnh_number: d.cnh_number ?? null,
        cnh_category: d.cnh_category ?? null,
        cnh_validity: d.cnh_validity ?? null,
        driver_bi_designation: d.driver_bi_designation ?? null,
        ccve_status: d.ccve_status ?? null,
        ccve_validity: d.ccve_validity ?? null,
        is_active: d.is_active !== false,
        is_external: isExternal || Boolean(d.is_external),
        origin_ome: d.origin_ome ?? null,
        phone: d.phone ?? null,
        notes: d.notes ?? null,
    };
}

const CACHE_REF_TTL_MS = 5 * 60 * 1000;
const CACHE_MONTH_TTL_MS = 90 * 1000;
const CACHE_TOKEN_TTL_MS = 45 * 1000;
const TOUCH_USAGE_THROTTLE_MS = 30 * 1000;

const storeCache = new TtlCache();
const touchUsageThrottle = new Map<string, number>();

export class FirestoreDataStore implements McpDataStore {
    async getPersonById(personnelId: string): Promise<Person | null> {
        const cachedAll = storeCache.get<Person[]>('personnel:all');
        if (cachedAll) {
            return cachedAll.find((p) => p.id === personnelId) || null;
        }

        return storeCache.getOrLoad(`person:${personnelId}`, CACHE_REF_TTL_MS, async () => {
            const db = getAdminFirestore();
            const orgSnap = await db.collection('personnel').doc(personnelId).get();
            if (orgSnap.exists) {
                const mapped = mapPersonDoc(orgSnap.id, orgSnap.data() || {}, false);
                return mapped.is_active !== false ? mapped : null;
            }
            const extSnap = await db.collection('external_personnel').doc(personnelId).get();
            if (extSnap.exists) {
                const mapped = mapPersonDoc(extSnap.id, extSnap.data() || {}, true);
                return mapped.is_active !== false ? mapped : null;
            }
            return null;
        });
    }

    private async getAllPersonnelLean(): Promise<LeanRosterPerson[]> {
        const cachedAll = storeCache.get<Person[]>('personnel:all');
        if (cachedAll) {
            return cachedAll.map((p) => ({
                id: p.id,
                id_number: p.id_number,
                rank: p.rank,
                war_name: p.war_name,
                is_volunteer: p.is_volunteer,
                quota_limit: p.quota_limit,
                is_diaria_volunteer: p.is_diaria_volunteer,
                diaria_quota_limit: p.diaria_quota_limit,
                is_external: Boolean(p.is_external),
                origin_ome: p.origin_ome ?? null,
            }));
        }

        const db = getAdminFirestore();
        const fields = [
            'id_number',
            'rank',
            'war_name',
            'is_volunteer',
            'quota_limit',
            'is_diaria_volunteer',
            'diaria_quota_limit',
            'is_active',
            'is_external',
            'origin_ome',
        ];
        const [organicSnap, externalSnap] = await Promise.all([
            db.collection('personnel').select(...fields).get(),
            db.collection('external_personnel').select(...fields).get(),
        ]);

        const mapLean = (
            doc: FirebaseFirestore.QueryDocumentSnapshot,
            isExternal: boolean
        ): LeanRosterPerson | null => {
            const d = doc.data() || {};
            if (d.is_active === false) return null;
            return {
                id: String(doc.id),
                id_number: String(d.id_number || ''),
                rank: String(d.rank || ''),
                war_name: String(d.war_name || ''),
                is_volunteer: d.is_volunteer ? 1 : 0,
                quota_limit: Number(d.quota_limit) || 0,
                is_diaria_volunteer: d.is_diaria_volunteer ? 1 : 0,
                diaria_quota_limit: Number(d.diaria_quota_limit) || 0,
                is_external: isExternal || Boolean(d.is_external),
                origin_ome: d.origin_ome ?? null,
            };
        };

        return [
            ...organicSnap.docs.map((doc) => mapLean(doc, false)).filter(Boolean),
            ...externalSnap.docs.map((doc) => mapLean(doc, true)).filter(Boolean),
        ] as LeanRosterPerson[];
    }

    async getCachedReferenceBundle(monthIso: string): Promise<ReferenceBundle> {
        return storeCache.getOrLoad(`tropa_bundle:${monthIso}`, CACHE_REF_TTL_MS, async () => {
            const [people, shiftTypes, diariaTypes, roster] = await Promise.all([
                this.getAllPersonnelLean(),
                this.getShiftTypes(monthIso),
                this.getDiariaTypes(monthIso),
                this.getRosterByMonth(monthIso),
            ]);
            return { people, shiftTypes, diariaTypes, roster };
        });
    }

    async getPersonMonthScheduleSlice(
        personnelId: string,
        monthIso: string
    ): Promise<PersonMonthScheduleSlice> {
        const db = getAdminFirestore();
        const [yearStr, monthStr] = monthIso.split('-');
        const targetYear = Number(yearStr);
        const targetMonth = Number(monthStr);
        const prefix = `${monthIso}-`;
        const monthStart = `${monthIso}-01`;
        const monthEnd = `${monthIso}-31`;

        const rangeStart = `${personnelId}_${monthStart}`;
        const rangeEnd = `${personnelId}_${monthEnd}`;

        const [schedSnap, diariaSnap, blockSnap, vacSnap, absSnap, volSnap] = await Promise.all([
            db
                .collection('schedules')
                .where(FieldPath.documentId(), '>=', rangeStart)
                .where(FieldPath.documentId(), '<=', rangeEnd)
                .get(),
            db
                .collection('diaria_schedules')
                .where(FieldPath.documentId(), '>=', rangeStart)
                .where(FieldPath.documentId(), '<=', rangeEnd)
                .get(),
            db
                .collection('schedule_blocks')
                .where(FieldPath.documentId(), '>=', rangeStart)
                .where(FieldPath.documentId(), '<=', rangeEnd)
                .get(),
            db.collection('p1_vacations').where('personnel_id', '==', personnelId).get(),
            db.collection('p1_absences').where('personnel_id', '==', personnelId).get(),
            db.collection('pjes_volunteers').doc(`${monthIso}_${personnelId}`).get(),
        ]);

        const pjesSchedules: ScheduleDoc[] = schedSnap.docs
            .map((doc) => {
                const d = doc.data() || {};
                return {
                    id: doc.id,
                    personnel: String(d.personnel || ''),
                    date_iso: String(d.date_iso || ''),
                    shift_code: String(d.shift_code || ''),
                };
            })
            .filter((s) => s.date_iso.startsWith(prefix));

        const diariaSchedules: DiariaScheduleDoc[] = diariaSnap.docs
            .map((doc) => {
                const d = doc.data() || {};
                return {
                    id: doc.id,
                    personnel: String(d.personnel || ''),
                    date_iso: String(d.date_iso || ''),
                    diaria_type: String(d.diaria_type || ''),
                };
            })
            .filter((s) => s.date_iso.startsWith(prefix));

        const scheduleBlocks: ScheduleBlock[] = blockSnap.docs
            .map((doc) => {
                const d = doc.data() || {};
                return {
                    id: doc.id,
                    personnel_id: String(d.personnel_id || ''),
                    date_iso: String(d.date_iso || ''),
                    reason: (d.reason as ScheduleBlockReason) || 'BLOQUEIO_MANUAL',
                    source: d.source || 'ADMIN',
                    note: d.note ?? null,
                };
            })
            .filter((b) => b.date_iso.startsWith(prefix));

        const onVacation = vacSnap.docs.some((doc) => {
            const d = doc.data() || {};
            return Number(d.year) === targetYear && Number(d.month) === targetMonth;
        });

        const absences: P1Absence[] = absSnap.docs
            .map((doc) => {
                const d = doc.data() || {};
                return {
                    id: doc.id,
                    personnel_id: String(d.personnel_id || ''),
                    type: String(d.type || ''),
                    start_date: String(d.start_date || ''),
                    end_date: d.end_date || null,
                    observations: d.observations || null,
                };
            })
            .filter(
                (a) =>
                    Boolean(a.start_date) &&
                    a.start_date <= monthEnd &&
                    (!a.end_date || a.end_date >= monthStart)
            );

        let volunteerDoc: PjesVolunteerDoc | null = null;
        if (volSnap.exists) {
            const d = volSnap.data() || {};
            volunteerDoc = {
                id: volSnap.id,
                personnel: String(d.personnel || personnelId),
                month_iso: String(d.month_iso || monthIso),
                is_volunteer: d.is_volunteer ? 1 : 0,
                quota_limit:
                    d.quota_limit !== undefined && d.quota_limit !== null
                        ? Number(d.quota_limit)
                        : 6,
                is_diaria_volunteer: d.is_diaria_volunteer ? 1 : 0,
                diaria_quota_limit: Number(d.diaria_quota_limit) || 0,
            };
        }

        return {
            onVacation,
            absences,
            pjesSchedules,
            diariaSchedules,
            scheduleBlocks,
            volunteerDoc,
        };
    }

    async getAllPersonnel(includeExternal = true): Promise<Person[]> {
        if (!includeExternal) {
            const cachedAll = storeCache.get<Person[]>('personnel:all');
            if (cachedAll) {
                return cachedAll.filter((p) => !p.is_external);
            }
        }

        const key = includeExternal ? 'personnel:all' : 'personnel:organic';
        return storeCache.getOrLoad(key, CACHE_REF_TTL_MS, async () => {
            const db = getAdminFirestore();
            const tasks = [db.collection('personnel').get()];
            if (includeExternal) {
                tasks.push(db.collection('external_personnel').get());
            }

            const snaps = await Promise.all(tasks);
            const organic = snaps[0].docs
                .map((doc) => mapPersonDoc(doc.id, doc.data(), false))
                .filter((p) => p.is_active !== false);

            const external = snaps[1]
                ? snaps[1].docs
                      .map((doc) => mapPersonDoc(doc.id, doc.data(), true))
                      .filter((p) => p.is_active !== false)
                : [];

            return [...organic, ...external];
        });
    }

    async getVacations(year?: number): Promise<P1Vacation[]> {
        const key = year !== undefined ? `vacations:${year}` : 'vacations:all';
        return storeCache.getOrLoad(key, CACHE_REF_TTL_MS, async () => {
            const db = getAdminFirestore();
            const snap =
                year !== undefined
                    ? await db.collection('p1_vacations').where('year', '==', year).get()
                    : await db.collection('p1_vacations').get();
            return snap.docs.map((doc) => {
                const d = doc.data();
                return {
                    id: doc.id,
                    personnel_id: String(d.personnel_id || ''),
                    year: Number(d.year) || 0,
                    month: Number(d.month) || 0,
                };
            });
        });
    }

    async getAbsences(activeSinceIso?: string): Promise<P1Absence[]> {
        const key = activeSinceIso ? `absences:${activeSinceIso}` : 'absences:all';
        return storeCache.getOrLoad(key, CACHE_REF_TTL_MS, async () => {
            const db = getAdminFirestore();
            let rawDocs: FirebaseFirestore.QueryDocumentSnapshot[];

            if (activeSinceIso) {
                const [openEmptySnap, openNullSnap, recentSnap] = await Promise.all([
                    db.collection('p1_absences').where('end_date', '==', '').get(),
                    db.collection('p1_absences').where('end_date', '==', null).get(),
                    db.collection('p1_absences').where('end_date', '>=', activeSinceIso).get(),
                ]);
                const dedup = new Map<string, FirebaseFirestore.QueryDocumentSnapshot>();
                for (const s of [openEmptySnap, openNullSnap, recentSnap]) {
                    for (const doc of s.docs) {
                        dedup.set(doc.id, doc);
                    }
                }
                rawDocs = Array.from(dedup.values());
            } else {
                rawDocs = (await db.collection('p1_absences').get()).docs;
            }

            return rawDocs.map((doc) => {
                const d = doc.data();
                return {
                    id: doc.id,
                    personnel_id: String(d.personnel_id || ''),
                    type: String(d.type || ''),
                    start_date: String(d.start_date || ''),
                    end_date: d.end_date || null,
                    observations: d.observations || null,
                };
            });
        });
    }

    async getRosterByMonth(monthIso: string): Promise<MonthlyRoster | null> {
        return storeCache.getOrLoad(`roster:${monthIso}`, CACHE_REF_TTL_MS, async () => {
            const db = getAdminFirestore();
            const snap = await db.collection('p1_rosters').doc(monthIso).get();
            if (!snap.exists) return null;
            const data = snap.data() || {};
            return {
                id: monthIso,
                services: Array.isArray(data.services) ? data.services : [],
            };
        });
    }

    async getShiftTypes(monthIso?: string): Promise<ShiftType[]> {
        const cleanMonth = monthIso ? resolveModalityMonth(monthIso) : undefined;
        const mapDoc = (id: string, r: FirebaseFirestore.DocumentData): ShiftType => ({
            id,
            month_iso: resolveModalityMonth(r.month_iso),
            name: String(r.name || ''),
            abbreviation: String(r.abbreviation || ''),
            start_time: String(r.start_time || '07:00'),
            end_time: String(r.end_time || '19:00'),
            color: String(r.color || '#4ec9b0'),
            personnel_count: Number(r.personnel_count) || 1,
            requires_driver: r.requires_driver ?? 0,
            days_mask: String(r.days_mask || '0,1,2,3,4,5,6'),
            specific_days: r.specific_days || '',
            custom_quota_limit: Number(r.custom_quota_limit) || 0,
            target_group_mode: r.target_group_mode || 'NONE',
            target_group: r.target_group || 'ALL',
            target_service_titles: Array.isArray(r.target_service_titles)
                ? r.target_service_titles
                : [],
        });

        if (cleanMonth && cleanMonth !== LEGACY_MODALITIES_MONTH) {
            return storeCache.getOrLoad(`shift_types:${cleanMonth}`, CACHE_REF_TTL_MS, async () => {
                const db = getAdminFirestore();
                const snap = await db
                    .collection('shift_types')
                    .where('month_iso', '==', cleanMonth)
                    .get();
                return snap.docs.map((doc) => mapDoc(doc.id, doc.data()));
            });
        }

        const all = await storeCache.getOrLoad('shift_types:all', CACHE_REF_TTL_MS, async () => {
            const db = getAdminFirestore();
            const snap = await db.collection('shift_types').get();
            return snap.docs.map((doc) => mapDoc(doc.id, doc.data()));
        });
        return cleanMonth ? all.filter((item) => resolveModalityMonth(item.month_iso) === cleanMonth) : all;
    }

    async getDiariaTypes(monthIso?: string): Promise<DiariaType[]> {
        const cleanMonth = monthIso ? resolveModalityMonth(monthIso) : undefined;
        const mapDoc = (id: string, r: FirebaseFirestore.DocumentData): DiariaType => ({
            id,
            month_iso: resolveModalityMonth(r.month_iso),
            name: String(r.name || ''),
            abbreviation: String(r.abbreviation || ''),
            color: String(r.color || '#f59e0b'),
            start_time: String(r.start_time || '00:00'),
            end_time: String(r.end_time || '23:59'),
            value: Number(r.value) || 180,
            personnel_count: Number(r.personnel_count) || 1,
            requires_driver: r.requires_driver ?? 0,
            days_mask: String(r.days_mask || '0,1,2,3,4,5,6'),
            specific_days: r.specific_days || '',
            custom_quota_limit: Number(r.custom_quota_limit) || 0,
            target_group_mode: r.target_group_mode || 'NONE',
            target_group: r.target_group || 'ALL',
            target_service_titles: Array.isArray(r.target_service_titles)
                ? r.target_service_titles
                : [],
        });

        if (cleanMonth && cleanMonth !== LEGACY_MODALITIES_MONTH) {
            return storeCache.getOrLoad(`diaria_types:${cleanMonth}`, CACHE_REF_TTL_MS, async () => {
                const db = getAdminFirestore();
                const snap = await db
                    .collection('diaria_types')
                    .where('month_iso', '==', cleanMonth)
                    .get();
                return snap.docs.map((doc) => mapDoc(doc.id, doc.data()));
            });
        }

        const all = await storeCache.getOrLoad('diaria_types:all', CACHE_REF_TTL_MS, async () => {
            const db = getAdminFirestore();
            const snap = await db.collection('diaria_types').get();
            return snap.docs.map((doc) => mapDoc(doc.id, doc.data()));
        });
        return cleanMonth ? all.filter((item) => resolveModalityMonth(item.month_iso) === cleanMonth) : all;
    }

    async createShiftType(data: Omit<ShiftType, 'id'>): Promise<ShiftType> {
        const db = getAdminFirestore();
        const id = `st_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        const payload = {
            month_iso: resolveModalityMonth(data.month_iso || getCurrentRecifeMonthIso()),
            name: String(data.name || '').trim(),
            abbreviation: String(data.abbreviation || '').trim().toUpperCase(),
            start_time: String(data.start_time || '07:00'),
            end_time: String(data.end_time || '19:00'),
            color: String(data.color || '#4ec9b0'),
            personnel_count: Math.max(1, Math.min(200, Math.trunc(Number(data.personnel_count) || 1))),
            requires_driver: normalizeDriverRequirement(data.requires_driver),
            days_mask: String(data.days_mask || '0,1,2,3,4,5,6'),
            specific_days: String(data.specific_days || ''),
            custom_quota_limit: Math.max(0, Math.min(100, Math.trunc(Number(data.custom_quota_limit) || 0))),
            target_group_mode: normalizeTargetGroupMode(data.target_group_mode),
            target_group: normalizeTargetGroup(data.target_group),
            target_service_titles: normalizeTargetServiceTitles(data.target_service_titles),
        };
        await db.collection('shift_types').doc(id).set(payload);
        storeCache.invalidatePrefix('shift_types');
        storeCache.invalidatePrefix('tropa_bundle:');
        return { id, ...payload };
    }

    async updateShiftType(
        id: string,
        patch: Partial<ShiftType>
    ): Promise<{ before: ShiftType; after: ShiftType } | null> {
        const db = getAdminFirestore();
        const ref = db.collection('shift_types').doc(id);
        const snap = await ref.get();
        if (!snap.exists) return null;
        const r = snap.data() || {};
        const before: ShiftType = {
            id: snap.id,
            name: String(r.name || ''),
            abbreviation: String(r.abbreviation || ''),
            start_time: String(r.start_time || '07:00'),
            end_time: String(r.end_time || '19:00'),
            color: String(r.color || '#4ec9b0'),
            personnel_count: Number(r.personnel_count) || 1,
            requires_driver: normalizeDriverRequirement(r.requires_driver),
            days_mask: String(r.days_mask || '0,1,2,3,4,5,6'),
            specific_days: r.specific_days || '',
            custom_quota_limit: Number(r.custom_quota_limit) || 0,
            target_group_mode: normalizeTargetGroupMode(r.target_group_mode),
            target_group: normalizeTargetGroup(r.target_group),
            target_service_titles: normalizeTargetServiceTitles(r.target_service_titles),
        };

        const cleanPatch: Record<string, any> = {};
        if (patch.name !== undefined) cleanPatch.name = String(patch.name).trim();
        if (patch.abbreviation !== undefined) {
            cleanPatch.abbreviation = String(patch.abbreviation).trim().toUpperCase();
        }
        if (patch.start_time !== undefined) cleanPatch.start_time = String(patch.start_time);
        if (patch.end_time !== undefined) cleanPatch.end_time = String(patch.end_time);
        if (patch.color !== undefined) cleanPatch.color = String(patch.color);
        if (patch.personnel_count !== undefined) {
            cleanPatch.personnel_count = Math.max(1, Math.min(200, Math.trunc(Number(patch.personnel_count) || 1)));
        }
        if (patch.requires_driver !== undefined) {
            cleanPatch.requires_driver = normalizeDriverRequirement(patch.requires_driver);
        }
        if (patch.days_mask !== undefined) cleanPatch.days_mask = String(patch.days_mask);
        if (patch.specific_days !== undefined) cleanPatch.specific_days = String(patch.specific_days || '');
        if (patch.custom_quota_limit !== undefined) {
            cleanPatch.custom_quota_limit = Math.max(0, Math.min(100, Math.trunc(Number(patch.custom_quota_limit) || 0)));
        }
        if (patch.target_group_mode !== undefined) {
            cleanPatch.target_group_mode = normalizeTargetGroupMode(patch.target_group_mode);
        }
        if (patch.target_group !== undefined) {
            cleanPatch.target_group = normalizeTargetGroup(patch.target_group);
        }
        if (patch.target_service_titles !== undefined) {
            cleanPatch.target_service_titles = normalizeTargetServiceTitles(patch.target_service_titles);
        }

        await ref.update(cleanPatch);
        storeCache.invalidatePrefix('shift_types');
        storeCache.invalidatePrefix('tropa_bundle:');
        return { before, after: { ...before, ...cleanPatch } };
    }

    async createDiariaType(data: Omit<DiariaType, 'id'>): Promise<DiariaType> {
        const db = getAdminFirestore();
        const id = `dt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        const payload = {
            month_iso: resolveModalityMonth(data.month_iso || getCurrentRecifeMonthIso()),
            name: String(data.name || '').trim(),
            abbreviation: String(data.abbreviation || '').trim().toUpperCase(),
            color: String(data.color || '#f59e0b'),
            start_time: String(data.start_time || '00:00'),
            end_time: String(data.end_time || '23:59'),
            value: Math.max(0, Number(data.value) || 180),
            personnel_count: Math.max(1, Math.min(200, Math.trunc(Number(data.personnel_count) || 1))),
            requires_driver: normalizeDriverRequirement(data.requires_driver),
            days_mask: String(data.days_mask || '0,1,2,3,4,5,6'),
            specific_days: String(data.specific_days || ''),
            custom_quota_limit: Math.max(0, Math.min(100, Math.trunc(Number(data.custom_quota_limit) || 0))),
            target_group_mode: normalizeTargetGroupMode(data.target_group_mode),
            target_group: normalizeTargetGroup(data.target_group),
            target_service_titles: normalizeTargetServiceTitles(data.target_service_titles),
        };
        await db.collection('diaria_types').doc(id).set(payload);
        storeCache.invalidatePrefix('diaria_types');
        storeCache.invalidatePrefix('tropa_bundle:');
        return { id, ...payload };
    }

    async updateDiariaType(
        id: string,
        patch: Partial<DiariaType>
    ): Promise<{ before: DiariaType; after: DiariaType } | null> {
        const db = getAdminFirestore();
        const ref = db.collection('diaria_types').doc(id);
        const snap = await ref.get();
        if (!snap.exists) return null;
        const r = snap.data() || {};
        const before: DiariaType = {
            id: snap.id,
            name: String(r.name || ''),
            abbreviation: String(r.abbreviation || ''),
            color: String(r.color || '#f59e0b'),
            start_time: String(r.start_time || '00:00'),
            end_time: String(r.end_time || '23:59'),
            value: Number(r.value) || 180,
            personnel_count: Number(r.personnel_count) || 1,
            requires_driver: normalizeDriverRequirement(r.requires_driver),
            days_mask: String(r.days_mask || '0,1,2,3,4,5,6'),
            specific_days: r.specific_days || '',
            custom_quota_limit: Number(r.custom_quota_limit) || 0,
            target_group_mode: normalizeTargetGroupMode(r.target_group_mode),
            target_group: normalizeTargetGroup(r.target_group),
            target_service_titles: normalizeTargetServiceTitles(r.target_service_titles),
        };

        const cleanPatch: Record<string, any> = {};
        if (patch.name !== undefined) cleanPatch.name = String(patch.name).trim();
        if (patch.abbreviation !== undefined) {
            cleanPatch.abbreviation = String(patch.abbreviation).trim().toUpperCase();
        }
        if (patch.color !== undefined) cleanPatch.color = String(patch.color);
        if (patch.start_time !== undefined) cleanPatch.start_time = String(patch.start_time);
        if (patch.end_time !== undefined) cleanPatch.end_time = String(patch.end_time);
        if (patch.value !== undefined) cleanPatch.value = Math.max(0, Number(patch.value) || 0);
        if (patch.personnel_count !== undefined) {
            cleanPatch.personnel_count = Math.max(1, Math.min(200, Math.trunc(Number(patch.personnel_count) || 1)));
        }
        if (patch.requires_driver !== undefined) {
            cleanPatch.requires_driver = normalizeDriverRequirement(patch.requires_driver);
        }
        if (patch.days_mask !== undefined) cleanPatch.days_mask = String(patch.days_mask);
        if (patch.specific_days !== undefined) cleanPatch.specific_days = String(patch.specific_days || '');
        if (patch.custom_quota_limit !== undefined) {
            cleanPatch.custom_quota_limit = Math.max(0, Math.min(100, Math.trunc(Number(patch.custom_quota_limit) || 0)));
        }
        if (patch.target_group_mode !== undefined) {
            cleanPatch.target_group_mode = normalizeTargetGroupMode(patch.target_group_mode);
        }
        if (patch.target_group !== undefined) {
            cleanPatch.target_group = normalizeTargetGroup(patch.target_group);
        }
        if (patch.target_service_titles !== undefined) {
            cleanPatch.target_service_titles = normalizeTargetServiceTitles(patch.target_service_titles);
        }

        await ref.update(cleanPatch);
        storeCache.invalidatePrefix('diaria_types');
        storeCache.invalidatePrefix('tropa_bundle:');
        return { before, after: { ...before, ...cleanPatch } };
    }

    async findActiveMcpTokenByHash(tokenHash: string): Promise<McpTokenDoc | null> {
        return storeCache.getOrLoad(`token:${tokenHash}`, CACHE_TOKEN_TTL_MS, async () => {
            const db = getAdminFirestore();
            const snap = await db
                .collection('mcp_tokens')
                .where('token_hash', '==', tokenHash)
                .limit(1)
                .get();
            if (snap.empty) return null;
            const docSnap = snap.docs[0];
            const d = docSnap.data() || {};
            if (d.is_active === false) return null;
            const scopes: McpTokenScope[] = Array.isArray(d.scopes)
                ? d.scopes.filter(
                      (s: unknown): s is McpTokenScope =>
                          s === 'read' ||
                          s === 'tropa_read' ||
                          s === 'pjes_write' ||
                          s === 'pjes_modalities'
                  )
                : ['tropa_read'];

            return {
                id: docSnap.id,
                user_uid: String(d.user_uid || ''),
                user_name: String(d.user_name || ''),
                user_email: String(d.user_email || ''),
                label: String(d.label || ''),
                token_hash: String(d.token_hash || ''),
                token_preview: String(d.token_preview || ''),
                scopes: scopes.length > 0 ? scopes : ['tropa_read'],
                is_active: d.is_active !== false,
                created_at: String(d.created_at || ''),
                created_by: String(d.created_by || ''),
                revoked_at: d.revoked_at ?? null,
                last_used_at: d.last_used_at ?? null,
                usage_count: Number(d.usage_count) || 0,
            };
        });
    }

    async touchMcpTokenUsage(tokenId: string): Promise<void> {
        const now = Date.now();
        const lastTouch = touchUsageThrottle.get(tokenId) || 0;
        if (now - lastTouch < TOUCH_USAGE_THROTTLE_MS) {
            return;
        }
        touchUsageThrottle.set(tokenId, now);

        const db = getAdminFirestore();
        await db
            .collection('mcp_tokens')
            .doc(tokenId)
            .update({
                last_used_at: new Date().toISOString(),
                usage_count: FieldValue.increment(1),
            });
    }

    async getSchedulesByMonth(monthIso: string): Promise<ScheduleDoc[]> {
        return storeCache.getOrLoad(`schedules:${monthIso}`, CACHE_MONTH_TTL_MS, async () => {
            const db = getAdminFirestore();
            const start = `${monthIso}-01`;
            const end = `${monthIso}-31`;
            const snap = await db
                .collection('schedules')
                .where('date_iso', '>=', start)
                .where('date_iso', '<=', end)
                .get();

            return snap.docs.map((doc) => {
                const d = doc.data();
                return {
                    id: doc.id,
                    personnel: String(d.personnel || ''),
                    date_iso: String(d.date_iso || ''),
                    shift_code: String(d.shift_code || ''),
                };
            });
        });
    }

    async getDiariaSchedulesByMonth(monthIso: string): Promise<DiariaScheduleDoc[]> {
        return storeCache.getOrLoad(
            `diaria_schedules:${monthIso}`,
            CACHE_MONTH_TTL_MS,
            async () => {
                const db = getAdminFirestore();
                const start = `${monthIso}-01`;
                const end = `${monthIso}-31`;
                const snap = await db
                    .collection('diaria_schedules')
                    .where('date_iso', '>=', start)
                    .where('date_iso', '<=', end)
                    .get();

                return snap.docs.map((doc) => {
                    const d = doc.data();
                    return {
                        id: doc.id,
                        personnel: String(d.personnel || ''),
                        date_iso: String(d.date_iso || ''),
                        diaria_type: String(d.diaria_type || ''),
                    };
                });
            }
        );
    }

    async getScheduleBlocksByMonth(monthIso: string): Promise<ScheduleBlock[]> {
        return storeCache.getOrLoad(
            `schedule_blocks:${monthIso}`,
            CACHE_MONTH_TTL_MS,
            async () => {
                const db = getAdminFirestore();
                const start = `${monthIso}-01`;
                const end = `${monthIso}-31`;
                const snap = await db
                    .collection('schedule_blocks')
                    .where('date_iso', '>=', start)
                    .where('date_iso', '<=', end)
                    .get();

                return snap.docs.map((doc) => {
                    const d = doc.data();
                    return {
                        id: doc.id,
                        personnel_id: String(d.personnel_id || ''),
                        date_iso: String(d.date_iso || ''),
                        reason: (d.reason as ScheduleBlockReason) || 'BLOQUEIO_MANUAL',
                        source: d.source || 'ADMIN',
                        note: d.note ?? null,
                    };
                });
            }
        );
    }

    async getVolunteersByMonth(monthIso: string): Promise<PjesVolunteerDoc[]> {
        return storeCache.getOrLoad(
            `volunteers:${monthIso}`,
            CACHE_MONTH_TTL_MS,
            async () => {
                const db = getAdminFirestore();
                const snap = await db
                    .collection('pjes_volunteers')
                    .where('month_iso', '==', monthIso)
                    .get();

                return snap.docs.map((doc) => {
                    const d = doc.data();
                    return {
                        id: doc.id,
                        personnel: String(d.personnel || ''),
                        month_iso: String(d.month_iso || ''),
                        is_volunteer: d.is_volunteer ? 1 : 0,
                        quota_limit:
                            d.quota_limit !== undefined && d.quota_limit !== null
                                ? Number(d.quota_limit)
                                : 6,
                        is_diaria_volunteer: d.is_diaria_volunteer ? 1 : 0,
                        diaria_quota_limit: Number(d.diaria_quota_limit) || 0,
                    };
                });
            }
        );
    }

    async getVehicles(): Promise<Vehicle[]> {
        return storeCache.getOrLoad('vehicles', CACHE_REF_TTL_MS, async () => {
            const db = getAdminFirestore();
            const snap = await db.collection('vehicles').get();
            return snap.docs
                .map((doc) => {
                    const r = doc.data();
                    return {
                        id: doc.id,
                        prefix: String(r.prefix || ''),
                        plate: String(r.plate || ''),
                        model: String(r.model || ''),
                        vehicle_type: r.vehicle_type || 'VIATURA',
                        year: r.year || '',
                        sector: r.sector || '',
                        ownership: r.ownership || 'PROPRIA',
                        rental_company_id: r.rental_company_id || '',
                        rental_company_name: r.rental_company_name || '',
                        status: r.status || 'DISPONIVEL',
                        km: Number(r.km) || 0,
                        fuel_level: String(r.fuel_level || 'CHEIO'),
                        oil_change_interval_km:
                            r.oil_change_interval_km !== undefined
                                ? Number(r.oil_change_interval_km)
                                : 10000,
                        oil_change_interval_months:
                            r.oil_change_interval_months !== undefined
                                ? Number(r.oil_change_interval_months)
                                : 6,
                        last_oil_change_km:
                            r.last_oil_change_km !== undefined && r.last_oil_change_km !== null
                                ? Number(r.last_oil_change_km)
                                : undefined,
                        last_oil_change_date: r.last_oil_change_date || '',
                        maintenance_since: r.maintenance_since || '',
                        maintenance_reason: r.maintenance_reason || '',
                        notes: r.notes || '',
                        assigned_driver_ids: Array.isArray(r.assigned_driver_ids)
                            ? r.assigned_driver_ids.map(String)
                            : [],
                        is_active: r.is_active !== false,
                    } as Vehicle;
                })
                .filter((v) => v.is_active !== false);
        });
    }

    private patchCachedList<T extends { id: string }>(
        cacheKey: string,
        ttlMs: number,
        updater: (items: T[]) => T[]
    ): void {
        const existing = storeCache.get<T[]>(cacheKey);
        if (existing) {
            storeCache.set(cacheKey, updater(existing), ttlMs);
        }
    }

    async setPjesSchedule(
        personnelId: string,
        dateIso: string,
        shiftCode: string
    ): Promise<ScheduleDoc> {
        const db = getAdminFirestore();
        const docId = `${personnelId}_${dateIso}`;
        const payload = {
            personnel: personnelId,
            date_iso: dateIso,
            shift_code: shiftCode.trim().toUpperCase(),
        };
        await db.collection('schedules').doc(docId).set(payload);
        const result: ScheduleDoc = { id: docId, ...payload };
        this.patchCachedList<ScheduleDoc>(`schedules:${dateIso.slice(0, 7)}`, CACHE_MONTH_TTL_MS, (list) => [
            ...list.filter((item) => item.id !== docId),
            result,
        ]);
        return result;
    }

    async deletePjesSchedule(
        personnelId: string,
        dateIso: string
    ): Promise<ScheduleDoc | null> {
        const db = getAdminFirestore();
        const docId = `${personnelId}_${dateIso}`;
        const ref = db.collection('schedules').doc(docId);
        const snap = await ref.get();
        if (!snap.exists) return null;
        const prev = snap.data() as Omit<ScheduleDoc, 'id'>;
        await ref.delete();
        this.patchCachedList<ScheduleDoc>(`schedules:${dateIso.slice(0, 7)}`, CACHE_MONTH_TTL_MS, (list) =>
            list.filter((item) => item.id !== docId)
        );
        return { id: docId, ...prev };
    }

    async setDiariaSchedule(
        personnelId: string,
        dateIso: string,
        diariaTypeId: string
    ): Promise<DiariaScheduleDoc> {
        const db = getAdminFirestore();
        const docId = `${personnelId}_${dateIso}`;
        const payload = {
            personnel: personnelId,
            date_iso: dateIso,
            diaria_type: diariaTypeId,
        };
        await db.collection('diaria_schedules').doc(docId).set(payload);
        const result: DiariaScheduleDoc = { id: docId, ...payload };
        this.patchCachedList<DiariaScheduleDoc>(
            `diaria_schedules:${dateIso.slice(0, 7)}`,
            CACHE_MONTH_TTL_MS,
            (list) => [...list.filter((item) => item.id !== docId), result]
        );
        return result;
    }

    async deleteDiariaSchedule(
        personnelId: string,
        dateIso: string
    ): Promise<DiariaScheduleDoc | null> {
        const db = getAdminFirestore();
        const docId = `${personnelId}_${dateIso}`;
        const ref = db.collection('diaria_schedules').doc(docId);
        const snap = await ref.get();
        if (!snap.exists) return null;
        const prev = snap.data() as Omit<DiariaScheduleDoc, 'id'>;
        await ref.delete();
        this.patchCachedList<DiariaScheduleDoc>(
            `diaria_schedules:${dateIso.slice(0, 7)}`,
            CACHE_MONTH_TTL_MS,
            (list) => list.filter((item) => item.id !== docId)
        );
        return { id: docId, ...prev };
    }

    async setScheduleBlock(
        personnelId: string,
        dateIso: string,
        reason: ScheduleBlockReason,
        note: string | null
    ): Promise<ScheduleBlock> {
        const db = getAdminFirestore();
        const docId = `${personnelId}_${dateIso}`;
        const cleanNote = note ? String(note).trim().slice(0, 300) : null;
        const nowIso = new Date().toISOString();
        const payload = {
            personnel_id: personnelId,
            date_iso: dateIso,
            reason,
            source: 'ADMIN' as const,
            note: cleanNote,
            updated_at: nowIso,
            created_at: nowIso,
        };
        await db.collection('schedule_blocks').doc(docId).set(payload, { merge: true });
        const result: ScheduleBlock = {
            id: docId,
            personnel_id: personnelId,
            date_iso: dateIso,
            reason,
            source: 'ADMIN',
            note: cleanNote,
        };
        this.patchCachedList<ScheduleBlock>(
            `schedule_blocks:${dateIso.slice(0, 7)}`,
            CACHE_MONTH_TTL_MS,
            (list) => [...list.filter((item) => item.id !== docId), result]
        );
        return result;
    }

    async deleteScheduleBlock(
        personnelId: string,
        dateIso: string
    ): Promise<ScheduleBlock | null> {
        const db = getAdminFirestore();
        const docId = `${personnelId}_${dateIso}`;
        const ref = db.collection('schedule_blocks').doc(docId);
        const snap = await ref.get();
        if (!snap.exists) return null;
        const d = snap.data() || {};
        await ref.delete();
        this.patchCachedList<ScheduleBlock>(
            `schedule_blocks:${dateIso.slice(0, 7)}`,
            CACHE_MONTH_TTL_MS,
            (list) => list.filter((item) => item.id !== docId)
        );
        return {
            id: docId,
            personnel_id: String(d.personnel_id || personnelId),
            date_iso: String(d.date_iso || dateIso),
            reason: (d.reason as ScheduleBlockReason) || 'BLOQUEIO_MANUAL',
            source: d.source || 'ADMIN',
            note: d.note ?? null,
        };
    }

    async upsertVolunteer(
        personnelId: string,
        monthIso: string,
        patch: {
            is_volunteer?: boolean;
            quota_limit?: number;
            is_diaria_volunteer?: boolean;
            diaria_quota_limit?: number;
        },
        fallbackPerson?: Person
    ): Promise<{ before: PjesVolunteerDoc | null; after: PjesVolunteerDoc }> {
        const db = getAdminFirestore();
        const docId = `${monthIso}_${personnelId}`;
        const ref = db.collection('pjes_volunteers').doc(docId);
        const snap = await ref.get();

        const prevData = snap.exists ? snap.data() || null : null;
        const before: PjesVolunteerDoc | null = prevData
            ? {
                  id: docId,
                  personnel: String(prevData.personnel || personnelId),
                  month_iso: String(prevData.month_iso || monthIso),
                  is_volunteer: prevData.is_volunteer ? 1 : 0,
                  quota_limit: Number(prevData.quota_limit) || 0,
                  is_diaria_volunteer: prevData.is_diaria_volunteer ? 1 : 0,
                  diaria_quota_limit: Number(prevData.diaria_quota_limit) || 0,
              }
            : null;

        const baseIsVol = before
            ? before.is_volunteer
            : fallbackPerson?.is_volunteer
              ? 1
              : 0;
        const baseQuota = before
            ? before.quota_limit
            : fallbackPerson?.quota_limit ?? 6;
        const baseIsDiariaVol = before
            ? before.is_diaria_volunteer
            : fallbackPerson?.is_diaria_volunteer
              ? 1
              : 0;
        const baseDiariaQuota = before
            ? before.diaria_quota_limit
            : fallbackPerson?.diaria_quota_limit ?? 0;

        const payload = {
            personnel: personnelId,
            month_iso: monthIso,
            is_volunteer:
                patch.is_volunteer !== undefined ? (patch.is_volunteer ? 1 : 0) : baseIsVol,
            quota_limit:
                patch.quota_limit !== undefined
                    ? Math.max(0, Math.min(100, Math.trunc(patch.quota_limit)))
                    : baseQuota,
            is_diaria_volunteer:
                patch.is_diaria_volunteer !== undefined
                    ? patch.is_diaria_volunteer
                        ? 1
                        : 0
                    : baseIsDiariaVol,
            diaria_quota_limit:
                patch.diaria_quota_limit !== undefined
                    ? Math.max(0, Math.min(100, Math.trunc(patch.diaria_quota_limit)))
                    : baseDiariaQuota,
        };

        await ref.set(payload, { merge: true });
        const after: PjesVolunteerDoc = { id: docId, ...payload };
        this.patchCachedList<PjesVolunteerDoc>(`volunteers:${monthIso}`, CACHE_MONTH_TTL_MS, (list) => [
            ...list.filter((item) => item.id !== docId),
            after,
        ]);
        return {
            before,
            after,
        };
    }

    async applyBulkImport(input: BulkWriteInput): Promise<BulkWriteSummary> {
        const db = getAdminFirestore();
        const nowIso = new Date().toISOString();

        const dedupPjes = new Map<string, ScheduleDoc>();
        for (const item of input.pjes) {
            const docId = `${item.personnelId}_${item.dateIso}`;
            dedupPjes.set(docId, {
                id: docId,
                personnel: item.personnelId,
                date_iso: item.dateIso,
                shift_code: item.shiftCode.trim().toUpperCase(),
            });
        }

        const dedupDiarias = new Map<string, DiariaScheduleDoc>();
        for (const item of input.diarias) {
            const docId = `${item.personnelId}_${item.dateIso}`;
            dedupDiarias.set(docId, {
                id: docId,
                personnel: item.personnelId,
                date_iso: item.dateIso,
                diaria_type: item.diariaTypeId,
            });
        }

        const dedupBlocks = new Map<string, ScheduleBlock>();
        for (const item of input.blocks) {
            const docId = `${item.personnelId}_${item.dateIso}`;
            dedupBlocks.set(docId, {
                id: docId,
                personnel_id: item.personnelId,
                date_iso: item.dateIso,
                reason: item.reason,
                source: 'ADMIN',
                note: item.note ? String(item.note).trim().slice(0, 300) : null,
            });
        }

        const ops: Array<(batch: FirebaseFirestore.WriteBatch) => void> = [];

        for (const rec of dedupPjes.values()) {
            const ref = db.collection('schedules').doc(rec.id);
            ops.push((batch) =>
                batch.set(ref, {
                    personnel: rec.personnel,
                    date_iso: rec.date_iso,
                    shift_code: rec.shift_code,
                })
            );
        }

        for (const rec of dedupDiarias.values()) {
            const ref = db.collection('diaria_schedules').doc(rec.id);
            ops.push((batch) =>
                batch.set(ref, {
                    personnel: rec.personnel,
                    date_iso: rec.date_iso,
                    diaria_type: rec.diaria_type,
                })
            );
        }

        for (const rec of dedupBlocks.values()) {
            const ref = db.collection('schedule_blocks').doc(rec.id);
            ops.push((batch) =>
                batch.set(
                    ref,
                    {
                        personnel_id: rec.personnel_id,
                        date_iso: rec.date_iso,
                        reason: rec.reason,
                        source: 'ADMIN',
                        note: rec.note,
                        updated_at: nowIso,
                        created_at: nowIso,
                    },
                    { merge: true }
                )
            );
        }

        for (let i = 0; i < ops.length; i += 400) {
            const chunk = ops.slice(i, i + 400);
            const batch = db.batch();
            for (const fn of chunk) {
                fn(batch);
            }
            await batch.commit();
        }

        const groupByMonth = <T extends { date_iso: string }>(items: Iterable<T>) => {
            const byMonth = new Map<string, T[]>();
            for (const item of items) {
                const m = item.date_iso.slice(0, 7);
                const list = byMonth.get(m) || [];
                list.push(item);
                byMonth.set(m, list);
            }
            return byMonth;
        };

        for (const [m, rows] of groupByMonth(dedupPjes.values()).entries()) {
            const ids = new Set(rows.map((r) => r.id));
            this.patchCachedList<ScheduleDoc>(`schedules:${m}`, CACHE_MONTH_TTL_MS, (list) => [
                ...list.filter((item) => !ids.has(item.id)),
                ...rows,
            ]);
        }

        for (const [m, rows] of groupByMonth(dedupDiarias.values()).entries()) {
            const ids = new Set(rows.map((r) => r.id));
            this.patchCachedList<DiariaScheduleDoc>(
                `diaria_schedules:${m}`,
                CACHE_MONTH_TTL_MS,
                (list) => [...list.filter((item) => !ids.has(item.id)), ...rows]
            );
        }

        for (const [m, rows] of groupByMonth(dedupBlocks.values()).entries()) {
            const ids = new Set(rows.map((r) => r.id));
            this.patchCachedList<ScheduleBlock>(
                `schedule_blocks:${m}`,
                CACHE_MONTH_TTL_MS,
                (list) => [...list.filter((item) => !ids.has(item.id)), ...rows]
            );
        }

        return {
            pjesWritten: dedupPjes.size,
            diariasWritten: dedupDiarias.size,
            blocksWritten: dedupBlocks.size,
        };
    }

    async recordAudit(
        collectionName: string,
        recordId: string,
        action: 'create' | 'update' | 'delete',
        oldData: unknown,
        newData: unknown,
        note?: string,
        actor?: McpActorContext
    ): Promise<void> {
        try {
            const db = getAdminFirestore();
            const payload = buildMcpAuditPayload(
                collectionName,
                recordId,
                action,
                oldData,
                newData,
                note,
                actor
            );
            await db.collection('audit_logs').add(payload);
        } catch (err) {
            console.warn('Falha ao gravar audit_log via MCP:', err);
        }
    }
}
