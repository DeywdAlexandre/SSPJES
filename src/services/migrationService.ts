import { collection, doc, getDocs } from 'firebase/firestore';
import { isFirebaseConfigured, requireDb, stripUndefined } from '../lib/firebase';
import { normalizeDriverRequirement } from '../types';
import { BatchOperation, commitInChunks } from './firestoreAudit';
import { clearAllServiceCache } from './memoryCache';
import { STORAGE_KEYS } from './storage';

export type BackupRestoreMode = 'merge' | 'replace';

export interface BackupRestoreResult {
    restoredCount: number;
    prunedCount: number;
}

const OPERATIONAL_COLLECTIONS_FOR_REPLACE = [
    'personnel',
    'external_personnel',
    'shift_types',
    'schedules',
    'pjes_volunteers',
    'diaria_types',
    'diaria_schedules',
    'schedule_blocks',
    'p1_vacations',
    'p1_absences',
    'p1_rosters',
    'p1_boletins',
    'permuta_campaigns',
    'vehicles',
    'rental_companies',
    'vehicle_logs',
    'maintenance_notes',
    'robot_settings',
] as const;

export interface LocalStorageSummary {
    totalRecords: number;
    personnelCount: number;
    schedulesCount: number;
    diariasCount: number;
    rostersCount: number;
    boletinsCount: number;
    vehiclesCount: number;
    otherCount: number;
}

const parseLocalArray = (key: string): any[] => {
    if (typeof window === 'undefined') return [];
    try {
        const raw = localStorage.getItem(key);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
};

const parseLocalObject = (key: string): Record<string, any> => {
    if (typeof window === 'undefined') return {};
    try {
        const raw = localStorage.getItem(key);
        if (!raw) return {};
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch {
        return {};
    }
};

export function getLocalStorageSummary(): LocalStorageSummary {
    const personnel = parseLocalArray(STORAGE_KEYS.PERSONNEL);
    const shiftTypes = parseLocalArray(STORAGE_KEYS.SHIFT_TYPES);
    const schedules = parseLocalArray(STORAGE_KEYS.SCHEDULES);
    const volunteers = parseLocalArray(STORAGE_KEYS.PJES_VOLUNTEERS);
    const diariaTypes = parseLocalArray(STORAGE_KEYS.DIARIA_TYPES);
    const diariaSchedules = parseLocalArray(STORAGE_KEYS.DIARIA_SCHEDULES);
    const vacations = parseLocalArray(STORAGE_KEYS.P1_VACATIONS);
    const absences = parseLocalArray(STORAGE_KEYS.P1_ABSENCES);
    const blocks = parseLocalArray(STORAGE_KEYS.P1_SERVICE_BLOCKS);
    const boletins = parseLocalArray(STORAGE_KEYS.P1_BOLETINS);
    const vehicles = parseLocalArray(STORAGE_KEYS.VEHICLES);
    const rentalCompanies = parseLocalArray(STORAGE_KEYS.RENTAL_COMPANIES);
    const vehicleLogs = parseLocalArray(STORAGE_KEYS.VEHICLE_LOGS);
    const maintenanceNotes = parseLocalArray(STORAGE_KEYS.MAINTENANCE_NOTES);
    const settingsCount = Object.keys(parseLocalObject(STORAGE_KEYS.ROBOT_SETTINGS)).length;

    const rosterMonths = new Set(blocks.map((b) => String(b.roster_id || '')).filter(Boolean)).size;
    const otherCount =
        shiftTypes.length +
        volunteers.length +
        diariaTypes.length +
        vacations.length +
        absences.length +
        rentalCompanies.length +
        vehicleLogs.length +
        maintenanceNotes.length +
        settingsCount;

    const totalRecords =
        personnel.length +
        schedules.length +
        diariaSchedules.length +
        blocks.length +
        boletins.length +
        vehicles.length +
        otherCount;

    return {
        totalRecords,
        personnelCount: personnel.length,
        schedulesCount: schedules.length,
        diariasCount: diariaSchedules.length,
        rostersCount: rosterMonths,
        boletinsCount: boletins.length,
        vehiclesCount: vehicles.length,
        otherCount,
    };
}

/**
 * Constrói operações de gravação no Firestore a partir de coleções no formato do snapshot/localStorage.
 */
function buildOperationsFromSnapshotCollections(collections: Record<string, any>): {
    ops: BatchOperation[];
    sectionOps: BatchOperation[];
    migratedCount: number;
    keptIdsByPath: Map<string, Set<string>>;
} {
    const firestore = requireDb();
    const ops: BatchOperation[] = [];
    const sectionOps: BatchOperation[] = [];
    const keptIdsByPath = new Map<string, Set<string>>();
    let migratedCount = 0;

    const pushDoc = (colPath: string, id: string, data: Record<string, any>, isSubSection = false) => {
        const cleanId = String(id);
        const clean = stripUndefined({ ...data });
        delete clean.id;
        let idSet = keptIdsByPath.get(colPath);
        if (!idSet) {
            idSet = new Set<string>();
            keptIdsByPath.set(colPath, idSet);
        }
        idSet.add(cleanId);
        const op: BatchOperation = (batch) => {
            batch.set(doc(firestore, colPath, cleanId), clean, { merge: true });
        };
        if (isSubSection) {
            sectionOps.push(op);
        } else {
            ops.push(op);
        }
        migratedCount++;
    };

    const clampInt = (val: unknown, min: number, max: number, fallback = 0) => {
        const n = Math.trunc(Number(val));
        if (Number.isNaN(n)) return fallback;
        return Math.max(min, Math.min(max, n));
    };

    const validVehicleStatus = new Set(['DISPONIVEL', 'EM_USO', 'MANUTENCAO', 'BAIXADA']);

    // Efetivo
    for (const r of (collections.PERSONNEL || collections.personnel || []) as any[]) {
        if (!r?.id) continue;
        pushDoc('personnel', r.id, {
            id_number: String(r.id_number || '').slice(0, 40),
            rank: String(r.rank || 'SD').slice(0, 30) || 'SD',
            war_name: String(r.war_name || '').slice(0, 80),
            full_name: String(r.full_name || '').slice(0, 160),
            role: String(r.role || '').slice(0, 120),
            is_volunteer: r.is_volunteer ? 1 : 0,
            quota_limit: clampInt(r.quota_limit, 0, 100, 0),
            is_diaria_volunteer: r.is_diaria_volunteer ? 1 : 0,
            diaria_quota_limit: clampInt(r.diaria_quota_limit, 0, 100, 0),
            current_status: String(r.current_status || 'ATIVO').slice(0, 40) || 'ATIVO',
            status_start_date: String(r.status_start_date || '').slice(0, 20),
            status_end_date: String(r.status_end_date || '').slice(0, 20),
            status_obs: String(r.status_obs || '').slice(0, 500),
            is_driver: r.is_driver ? 1 : 0,
            cnh_number: String(r.cnh_number || '').slice(0, 30),
            cnh_category: String(r.cnh_category || '').slice(0, 10),
            cnh_validity: String(r.cnh_validity || '').slice(0, 20),
            driver_bi_designation: String(r.driver_bi_designation || '').slice(0, 80),
            ccve_status: String(r.ccve_status || '').slice(0, 20),
            ccve_validity: String(r.ccve_validity || '').slice(0, 20),
            is_active: r.is_active !== false,
        });
    }

    // Efetivo Externo (outras OMEs)
    for (const r of (collections.EXTERNAL_PERSONNEL || collections.external_personnel || []) as any[]) {
        if (!r?.id) continue;
        pushDoc('external_personnel', r.id, {
            id_number: String(r.id_number || '').slice(0, 40),
            rank: String(r.rank || 'SD').slice(0, 30) || 'SD',
            war_name: String(r.war_name || '').slice(0, 80),
            full_name: String(r.full_name || '').slice(0, 160),
            origin_ome: String(r.origin_ome || '').slice(0, 80),
            phone: String(r.phone || '').slice(0, 40),
            is_driver: r.is_driver ? 1 : 0,
            cnh_category: String(r.cnh_category || '').slice(0, 10),
            notes: String(r.notes || '').slice(0, 300),
            is_active: r.is_active !== false,
        });
    }

    // Modalidades PJES & Diárias
    for (const r of (collections.SHIFT_TYPES || collections.shift_types || []) as any[]) {
        if (!r?.id || !r?.name || !r?.abbreviation) continue;
        const mIso = /^\d{4}-\d{2}$/.test(String(r.month_iso || '').trim())
            ? String(r.month_iso).trim()
            : '2026-12';
        pushDoc('shift_types', r.id, {
            month_iso: mIso,
            name: String(r.name).slice(0, 100),
            abbreviation: String(r.abbreviation).slice(0, 20),
            start_time: String(r.start_time || '07:00').slice(0, 10) || '07:00',
            end_time: String(r.end_time || '19:00').slice(0, 10) || '19:00',
            color: String(r.color || '#4ec9b0').slice(0, 20) || '#4ec9b0',
            personnel_count: clampInt(r.personnel_count, 0, 200, 1),
            requires_driver: normalizeDriverRequirement(r.requires_driver),
            days_mask: String(r.days_mask || '0,1,2,3,4,5,6').slice(0, 30),
            specific_days: String(r.specific_days || '').slice(0, 120),
            custom_quota_limit: clampInt(r.custom_quota_limit, 0, 100, 0),
        });
    }
    for (const r of (collections.DIARIA_TYPES || collections.diaria_types || []) as any[]) {
        if (!r?.id || !r?.name || !r?.abbreviation) continue;
        const mIso = /^\d{4}-\d{2}$/.test(String(r.month_iso || '').trim())
            ? String(r.month_iso).trim()
            : '2026-12';
        pushDoc('diaria_types', r.id, {
            month_iso: mIso,
            name: String(r.name).slice(0, 100),
            abbreviation: String(r.abbreviation).slice(0, 20),
            color: String(r.color || '#f59e0b').slice(0, 20) || '#f59e0b',
            start_time: String(r.start_time || '00:00').slice(0, 10),
            end_time: String(r.end_time || '23:59').slice(0, 10),
            value: Math.max(0, Math.min(100000, Number(r.value) || 180)),
            personnel_count: clampInt(r.personnel_count, 0, 200, 1),
            requires_driver: normalizeDriverRequirement(r.requires_driver),
            days_mask: String(r.days_mask || '0,1,2,3,4,5,6').slice(0, 30),
            specific_days: String(r.specific_days || '').slice(0, 120),
            custom_quota_limit: clampInt(r.custom_quota_limit, 0, 100, 0),
        });
    }

    // Escalas PJES & Voluntários (IDs determinísticos)
    for (const r of (collections.SCHEDULES || collections.schedules || []) as any[]) {
        if (!r?.personnel || !r?.date_iso || !r?.shift_code) continue;
        const dateIso = String(r.date_iso).slice(0, 10);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dateIso)) continue;
        const docId = `${r.personnel}_${dateIso}`;
        pushDoc('schedules', docId, {
            personnel: String(r.personnel).slice(0, 128),
            date_iso: dateIso,
            shift_code: String(r.shift_code).trim().toUpperCase().slice(0, 20),
        });
    }
    for (const r of (collections.PJES_VOLUNTEERS || collections.pjes_volunteers || []) as any[]) {
        if (!r?.personnel || !r?.month_iso) continue;
        const monthIso = String(r.month_iso).slice(0, 7);
        if (!/^\d{4}-\d{2}$/.test(monthIso)) continue;
        const docId = `${monthIso}_${r.personnel}`;
        pushDoc('pjes_volunteers', docId, {
            personnel: String(r.personnel).slice(0, 128),
            month_iso: monthIso,
            is_volunteer: r.is_volunteer ? 1 : 0,
            quota_limit: clampInt(r.quota_limit !== undefined ? r.quota_limit : 6, 0, 100, 6),
            is_diaria_volunteer: r.is_diaria_volunteer ? 1 : 0,
            diaria_quota_limit: clampInt(r.diaria_quota_limit, 0, 100, 0),
        });
    }

    // Diárias lançadas (ID determinístico)
    for (const r of (collections.DIARIA_SCHEDULES || collections.diaria_schedules || []) as any[]) {
        if (!r?.personnel || !r?.date_iso || !r?.diaria_type) continue;
        const dateIso = String(r.date_iso).slice(0, 10);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dateIso)) continue;
        const docId = `${r.personnel}_${dateIso}`;
        pushDoc('diaria_schedules', docId, {
            personnel: String(r.personnel).slice(0, 128),
            date_iso: dateIso,
            diaria_type: String(r.diaria_type).slice(0, 128),
        });
    }

    // Bloqueios / Permutas na Grade ('X')
    for (const r of (collections.SCHEDULE_BLOCKS || collections.schedule_blocks || []) as any[]) {
        if (!r?.personnel_id || !r?.date_iso) continue;
        const dateIso = String(r.date_iso).slice(0, 10);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dateIso)) continue;
        const docId = String(r.id || `${r.personnel_id}_${dateIso}`);
        pushDoc('schedule_blocks', docId, {
            personnel_id: String(r.personnel_id).slice(0, 128),
            date_iso: dateIso,
            reason: String(r.reason || 'BLOQUEIO_MANUAL').slice(0, 40),
            source: String(r.source || 'ADMIN').slice(0, 20),
            note: r.note ?? null,
        });
    }

    // Campanhas de Coleta OPS & Permutas + Respostas
    for (const c of (collections.PERMUTA_CAMPAIGNS || collections.permuta_campaigns || []) as any[]) {
        if (!c?.id) continue;
        const { submissions, ...campData } = c;
        pushDoc('permuta_campaigns', c.id, campData);
        if (Array.isArray(submissions)) {
            for (const sub of submissions) {
                const subId = String(sub?.id || sub?.personnel_id || '');
                if (!subId) continue;
                pushDoc(`permuta_campaigns/${c.id}/submissions`, subId, sub, true);
            }
        }
    }

    // Férias e Afastamentos P1
    for (const r of (collections.P1_VACATIONS || collections.p1_vacations || []) as any[]) {
        if (!r?.personnel_id || !r?.year || !r?.month) continue;
        const year = clampInt(r.year, 2000, 2100, new Date().getFullYear());
        const month = clampInt(r.month, 1, 12, 1);
        const docId = `${year}_${month}_${r.personnel_id}`;
        pushDoc('p1_vacations', docId, {
            personnel_id: String(r.personnel_id).slice(0, 128),
            year,
            month,
            published_in_bi_id: String(r.published_in_bi_id || '').slice(0, 128),
        });
    }
    for (const r of (collections.P1_ABSENCES || collections.p1_absences || []) as any[]) {
        if (!r?.id || !r?.personnel_id || !r?.type || !r?.start_date) continue;
        pushDoc('p1_absences', r.id, {
            personnel_id: String(r.personnel_id).slice(0, 128),
            type: String(r.type).slice(0, 60),
            start_date: String(r.start_date).slice(0, 20),
            end_date: String(r.end_date || '').slice(0, 20),
            observations: String(r.observations || '').slice(0, 1000),
            published_in_bi_id: String(r.published_in_bi_id || '').slice(0, 128),
        });
    }

    // Escala Ordinária: suporta formato Firestore v2 (`p1_rosters`) ou relacional v1 (`P1_SERVICE_BLOCKS`...)
    const v2Rosters = (collections.p1_rosters || []) as any[];
    if (v2Rosters.length > 0) {
        for (const roster of v2Rosters) {
            if (!roster?.id) continue;
            pushDoc('p1_rosters', roster.id, {
                updated_at: roster.updated_at || new Date().toISOString(),
                services: roster.services || [],
            });
        }
    } else {
        const blocks = (collections.P1_SERVICE_BLOCKS || []) as any[];
        const lines = (collections.P1_ROSTER_LINES || []) as any[];
        const assigns = (collections.P1_ROSTER_ASSIGNMENTS || []) as any[];
        const byMonth = new Map<string, any[]>();

        for (const b of blocks) {
            const monthIso = String(b.roster_id || '');
            if (!monthIso) continue;
            const blockLines = lines
                .filter((l) => String(l.block_id) === String(b.id))
                .map((l) => ({
                    id: String(l.id),
                    block_id: String(b.id),
                    days: l.days || '',
                    assignments: assigns
                        .filter((a) => String(a.line_id) === String(l.id))
                        .sort((a, x) => (a.sort_order || 0) - (x.sort_order || 0))
                        .map((a) => ({
                            id: String(a.id),
                            line_id: String(l.id),
                            personnel_id: a.personnel_id || null,
                            role: a.role || '',
                            sort_order: Number(a.sort_order) || 0,
                        })),
                }));

            const current = byMonth.get(monthIso) || [];
            current.push({
                id: String(b.id),
                roster_id: monthIso,
                type: b.type || 'OPERACIONAL',
                title: b.title || '',
                shift_pattern: b.shift_pattern || '',
                shift_time: b.shift_time || '',
                sort_order: Number(b.sort_order) || 0,
                roster_lines: blockLines,
            });
            byMonth.set(monthIso, current);
        }

        for (const [monthIso, services] of byMonth.entries()) {
            pushDoc('p1_rosters', monthIso, {
                updated_at: new Date().toISOString(),
                services,
            });
        }
    }

    // Boletins Internos + Seções
    for (const b of (collections.P1_BOLETINS || collections.p1_boletins || []) as any[]) {
        if (!b?.id) continue;
        const { sections } = b;
        pushDoc('p1_boletins', b.id, {
            number: clampInt(b.number, 1, 99999, 1),
            year: clampInt(b.year, 2000, 2100, new Date().getFullYear()),
            date_iso: String(b.date_iso || '').slice(0, 20),
            status: b.status === 'PUBLICADO' ? 'PUBLICADO' : 'RASCUNHO',
        });
        if (Array.isArray(sections)) {
            for (const s of sections) {
                const partNum = clampInt(s.part_number, 1, 4, 1);
                const secId = s.id || `part_${partNum}`;
                pushDoc(
                    `p1_boletins/${b.id}/sections`,
                    secId,
                    {
                        boletim_id: String(b.id).slice(0, 128),
                        part_number: partNum,
                        section_title: String(s.section_title || `${partNum}ª Parte`).slice(0, 200),
                        content: String(s.content || '').slice(0, 200000),
                        sort_order: clampInt(s.sort_order, 0, 1000, 0),
                    },
                    true
                );
            }
        }
    }
    for (const s of (collections.P1_BOLETIN_SECTIONS || []) as any[]) {
        if (!s?.boletim_id) continue;
        const partNum = clampInt(s.part_number, 1, 4, 1);
        const secId = `part_${partNum}`;
        pushDoc(
            `p1_boletins/${s.boletim_id}/sections`,
            secId,
            {
                boletim_id: String(s.boletim_id).slice(0, 128),
                part_number: partNum,
                section_title: String(s.section_title || `${partNum}ª Parte`).slice(0, 200),
                content: String(s.content || '').slice(0, 200000),
                sort_order: clampInt(s.sort_order, 0, 1000, 0),
            },
            true
        );
    }

    // Frota SS-TRANS (Locadoras, Viaturas, Deslocamentos e Manutenção)
    const validVehicleTypes = new Set(['VIATURA', 'MOTOCICLETA', 'APOIO']);
    const validOwnership = new Set(['PROPRIA', 'LOCADA']);
    const validMaintCat = new Set(['TROCA_OLEO', 'PREVENTIVA', 'CORRETIVA', 'PNEUS_FREIOS', 'ELETRICA', 'FUNILARIA', 'OUTROS']);
    const validMaintStatus = new Set(['ABERTA', 'CONCLUIDA']);

    for (const r of (collections.RENTAL_COMPANIES || collections.rental_companies || []) as any[]) {
        if (!r?.id || !r?.name) continue;
        pushDoc('rental_companies', r.id, {
            name: String(r.name).slice(0, 100),
            phone: String(r.phone || '').slice(0, 40),
            contract_info: String(r.contract_info || '').slice(0, 300),
            is_active: r.is_active !== false,
        });
    }
    for (const r of (collections.VEHICLES || collections.vehicles || []) as any[]) {
        if (!r?.id || !r?.prefix) continue;
        const statusStr = String(r.status || 'DISPONIVEL');
        const vType = String(r.vehicle_type || 'VIATURA');
        const owner = String(r.ownership || 'PROPRIA');
        const vehDoc: Record<string, any> = {
            prefix: String(r.prefix).slice(0, 40),
            plate: String(r.plate || '').slice(0, 20),
            model: String(r.model || '').slice(0, 80),
            vehicle_type: validVehicleTypes.has(vType) ? vType : 'VIATURA',
            year: String(r.year || '').slice(0, 10),
            sector: String(r.sector || '').slice(0, 100),
            ownership: validOwnership.has(owner) ? owner : 'PROPRIA',
            rental_company_id: String(r.rental_company_id || '').slice(0, 128),
            rental_company_name: String(r.rental_company_name || '').slice(0, 100),
            status: validVehicleStatus.has(statusStr) ? statusStr : 'DISPONIVEL',
            km: Math.max(0, Math.min(10000000, Number(r.km) || 0)),
            fuel_level: String(r.fuel_level || 'CHEIO').slice(0, 30) || 'CHEIO',
            oil_change_interval_km: Math.max(0, Math.min(500000, Number(r.oil_change_interval_km ?? 10000) || 0)),
            oil_change_interval_months: clampInt(r.oil_change_interval_months ?? 6, 0, 120, 6),
            last_oil_change_date: String(r.last_oil_change_date || '').slice(0, 20),
            maintenance_since: String(r.maintenance_since || '').slice(0, 20),
            maintenance_reason: String(r.maintenance_reason || '').slice(0, 300),
            notes: String(r.notes || '').slice(0, 1000),
            assigned_driver_ids: Array.isArray(r.assigned_driver_ids)
                ? r.assigned_driver_ids.map(String)
                : [],
            is_active: r.is_active !== false,
        };
        if (r.last_oil_change_km !== undefined && r.last_oil_change_km !== null) {
            vehDoc.last_oil_change_km = Math.max(0, Math.min(10000000, Number(r.last_oil_change_km) || 0));
        }
        pushDoc('vehicles', r.id, vehDoc);
    }
    for (const r of (collections.VEHICLE_LOGS || collections.vehicle_logs || []) as any[]) {
        const vehicleId = String(r?.vehicle_id || r?.vehicle || '');
        const personnelId = String(r?.personnel_id || r?.personnel || '');
        if (!r?.id || !vehicleId || !personnelId || !r?.date_iso) continue;
        pushDoc('vehicle_logs', r.id, {
            vehicle_id: vehicleId.slice(0, 128),
            personnel_id: personnelId.slice(0, 128),
            date_iso: String(r.date_iso).slice(0, 30),
            departure_km: Math.max(0, Math.min(10000000, Number(r.departure_km) || 0)),
            arrival_km: Math.max(0, Math.min(10000000, Number(r.arrival_km) || 0)),
            destination: String(r.destination || '').slice(0, 200),
            observations: String(r.observations || '').slice(0, 1000),
        });
    }
    for (const r of (collections.MAINTENANCE_NOTES || collections.maintenance_notes || []) as any[]) {
        const vehicleId = String(r?.vehicle_id || r?.vehicle || '');
        if (!r?.id || !vehicleId || !r?.date_iso || !r?.description) continue;
        const mDoc: Record<string, any> = {
            vehicle_id: vehicleId.slice(0, 128),
            date_iso: String(r.date_iso).slice(0, 30),
            end_date_iso: String(r.end_date_iso || '').slice(0, 30),
            category: validMaintCat.has(String(r.category)) ? r.category : 'CORRETIVA',
            status: validMaintStatus.has(String(r.status)) ? r.status : 'CONCLUIDA',
            description: String(r.description).slice(0, 2000),
            cost: Math.max(0, Math.min(10000000, Number(r.cost) || 0)),
            workshop: String(r.workshop || '').slice(0, 150),
            os_number: String(r.os_number || '').slice(0, 60),
            locks_vehicle: Boolean(r.locks_vehicle),
        };
        if (r.km_at_service !== undefined && r.km_at_service !== null) {
            mDoc.km_at_service = Math.max(0, Math.min(10000000, Number(r.km_at_service) || 0));
        }
        pushDoc('maintenance_notes', r.id, mDoc);
    }

    // Configurações do Robô / BI
    const settingsObj = collections.ROBOT_SETTINGS || collections.robot_settings;
    if (settingsObj && typeof settingsObj === 'object' && !Array.isArray(settingsObj)) {
        Object.entries(settingsObj).forEach(([key, val]) => {
            if (!key || key.length > 80) return;
            let serialized = typeof val === 'string' ? val : JSON.stringify(val);
            if (key === 'p1_bi_config' && serialized.length > 95000) {
                try {
                    const parsedCfg = JSON.parse(serialized);
                    delete parsedCfg.logo;
                    delete parsedCfg.logo_estado;
                    serialized = JSON.stringify(parsedCfg);
                } catch {
                    // mantém e checa limite abaixo
                }
            }
            if (serialized.length > 99000) {
                console.warn(`Configuração "${key}" ignorada na migração por exceder 100 KB.`);
                return;
            }
            pushDoc('robot_settings', key, { value: serialized });
        });
    }

    return { ops, sectionOps, migratedCount, keptIdsByPath };
}

/**
 * Envia os dados salvos no localStorage deste navegador para o Cloud Firestore.
 */
export async function migrateLocalStorageToFirestore(): Promise<{ migratedCount: number }> {
    if (!isFirebaseConfigured) {
        throw new Error('Firebase não configurado neste ambiente.');
    }

    const collections: Record<string, any> = {
        PERSONNEL: parseLocalArray(STORAGE_KEYS.PERSONNEL),
        SHIFT_TYPES: parseLocalArray(STORAGE_KEYS.SHIFT_TYPES),
        SCHEDULES: parseLocalArray(STORAGE_KEYS.SCHEDULES),
        PJES_VOLUNTEERS: parseLocalArray(STORAGE_KEYS.PJES_VOLUNTEERS),
        DIARIA_TYPES: parseLocalArray(STORAGE_KEYS.DIARIA_TYPES),
        DIARIA_SCHEDULES: parseLocalArray(STORAGE_KEYS.DIARIA_SCHEDULES),
        P1_VACATIONS: parseLocalArray(STORAGE_KEYS.P1_VACATIONS),
        P1_ABSENCES: parseLocalArray(STORAGE_KEYS.P1_ABSENCES),
        P1_SERVICE_BLOCKS: parseLocalArray(STORAGE_KEYS.P1_SERVICE_BLOCKS),
        P1_ROSTER_LINES: parseLocalArray(STORAGE_KEYS.P1_ROSTER_LINES),
        P1_ROSTER_ASSIGNMENTS: parseLocalArray(STORAGE_KEYS.P1_ROSTER_ASSIGNMENTS),
        P1_BOLETINS: parseLocalArray(STORAGE_KEYS.P1_BOLETINS),
        P1_BOLETIN_SECTIONS: parseLocalArray(STORAGE_KEYS.P1_BOLETIN_SECTIONS),
        VEHICLES: parseLocalArray(STORAGE_KEYS.VEHICLES),
        RENTAL_COMPANIES: parseLocalArray(STORAGE_KEYS.RENTAL_COMPANIES),
        VEHICLE_LOGS: parseLocalArray(STORAGE_KEYS.VEHICLE_LOGS),
        MAINTENANCE_NOTES: parseLocalArray(STORAGE_KEYS.MAINTENANCE_NOTES),
        ROBOT_SETTINGS: parseLocalObject(STORAGE_KEYS.ROBOT_SETTINGS),
    };

    const { ops, sectionOps, migratedCount } = buildOperationsFromSnapshotCollections(collections);
    if (ops.length > 0) {
        await commitInChunks(ops);
    }
    if (sectionOps.length > 0) {
        await commitInChunks(sectionOps);
    }
    return { migratedCount };
}

/**
 * Exporta todas as coleções operacionais diretamente do Cloud Firestore em JSON.
 */
export async function exportFirestoreSnapshot(): Promise<string> {
    const firestore = requireDb();

    const readCol = async (name: string) => {
        const snap = await getDocs(collection(firestore, name));
        return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    };

    const [
        personnel,
        external_personnel,
        shift_types,
        schedules,
        pjes_volunteers,
        diaria_types,
        diaria_schedules,
        schedule_blocks,
        p1_vacations,
        p1_absences,
        p1_rosters,
        rawBoletins,
        rawCampaigns,
        vehicles,
        rental_companies,
        vehicle_logs,
        maintenance_notes,
        rawSettings,
    ] = await Promise.all([
        readCol('personnel'),
        readCol('external_personnel'),
        readCol('shift_types'),
        readCol('schedules'),
        readCol('pjes_volunteers'),
        readCol('diaria_types'),
        readCol('diaria_schedules'),
        readCol('schedule_blocks'),
        readCol('p1_vacations'),
        readCol('p1_absences'),
        readCol('p1_rosters'),
        readCol('p1_boletins'),
        readCol('permuta_campaigns'),
        readCol('vehicles'),
        readCol('rental_companies'),
        readCol('vehicle_logs'),
        readCol('maintenance_notes'),
        readCol('robot_settings'),
    ]);

    const [p1_boletins, permuta_campaigns] = await Promise.all([
        Promise.all(
            rawBoletins.map(async (b) => {
                const secSnap = await getDocs(collection(firestore, 'p1_boletins', b.id, 'sections'));
                return {
                    ...b,
                    sections: secSnap.docs.map((s) => ({ id: s.id, ...s.data() })),
                };
            })
        ),
        Promise.all(
            rawCampaigns.map(async (c) => {
                const subSnap = await getDocs(collection(firestore, 'permuta_campaigns', c.id, 'submissions'));
                return {
                    ...c,
                    submissions: subSnap.docs.map((s) => ({ id: s.id, ...s.data() })),
                };
            })
        ),
    ]);

    const robot_settings: Record<string, any> = {};
    rawSettings.forEach((s: any) => {
        robot_settings[s.id] = s.value;
    });

    return JSON.stringify(
        {
            version: '2.1',
            source: 'firestore',
            exportedAt: new Date().toISOString(),
            collections: {
                personnel,
                external_personnel,
                shift_types,
                schedules,
                pjes_volunteers,
                diaria_types,
                diaria_schedules,
                schedule_blocks,
                p1_vacations,
                p1_absences,
                p1_rosters,
                p1_boletins,
                permuta_campaigns,
                vehicles,
                rental_companies,
                vehicle_logs,
                maintenance_notes,
                robot_settings,
            },
        },
        null,
        2
    );
}

/**
 * Restaura um backup JSON (v1 localStorage ou v2/v2.1 Firestore) no Cloud Firestore.
 * - `merge`: aditivo/seguro (recupera e atualiza sem apagar registros criados depois).
 * - `replace`: espelho exato (apaga documentos operacionais ausentes no snapshot, sempre preservando usuários, convites, tokens MCP e auditoria).
 */
export async function importFirestoreSnapshot(
    jsonText: string,
    mode: BackupRestoreMode = 'merge'
): Promise<BackupRestoreResult> {
    const parsed = JSON.parse(jsonText);
    const collections = parsed?.collections;
    if (!collections || typeof collections !== 'object') {
        throw new Error('Arquivo de backup inválido.');
    }

    const { ops, sectionOps, migratedCount, keptIdsByPath } =
        buildOperationsFromSnapshotCollections(collections);
    if (migratedCount === 0) {
        throw new Error('O arquivo de backup não contém registros operacionais válidos para restaurar.');
    }

    if (ops.length > 0) {
        await commitInChunks(ops);
    }
    if (sectionOps.length > 0) {
        await commitInChunks(sectionOps);
    }

    let prunedCount = 0;

    if (mode === 'replace') {
        const firestore = requireDb();
        const subDeleteOps: BatchOperation[] = [];
        const mainDeleteOps: BatchOperation[] = [];

        const snapshots = await Promise.all(
            OPERATIONAL_COLLECTIONS_FOR_REPLACE.map(async (colName) => ({
                colName,
                snap: await getDocs(collection(firestore, colName)),
            }))
        );

        const subQueries: Array<Promise<void>> = [];

        for (const { colName, snap } of snapshots) {
            const kept = keptIdsByPath.get(colName) || new Set<string>();

            for (const docSnap of snap.docs) {
                if (colName === 'p1_boletins') {
                    const subPath = `p1_boletins/${docSnap.id}/sections`;
                    const keptSubs = keptIdsByPath.get(subPath) || new Set<string>();
                    subQueries.push(
                        getDocs(collection(firestore, 'p1_boletins', docSnap.id, 'sections')).then((secSnap) => {
                            for (const secDoc of secSnap.docs) {
                                if (!kept.has(docSnap.id) || !keptSubs.has(secDoc.id)) {
                                    subDeleteOps.push((batch) => batch.delete(secDoc.ref));
                                    prunedCount++;
                                }
                            }
                        })
                    );
                } else if (colName === 'permuta_campaigns') {
                    const subPath = `permuta_campaigns/${docSnap.id}/submissions`;
                    const keptSubs = keptIdsByPath.get(subPath) || new Set<string>();
                    subQueries.push(
                        getDocs(collection(firestore, 'permuta_campaigns', docSnap.id, 'submissions')).then((subSnap) => {
                            for (const subDoc of subSnap.docs) {
                                if (!kept.has(docSnap.id) || !keptSubs.has(subDoc.id)) {
                                    subDeleteOps.push((batch) => batch.delete(subDoc.ref));
                                    prunedCount++;
                                }
                            }
                        })
                    );
                }

                if (!kept.has(docSnap.id)) {
                    mainDeleteOps.push((batch) => batch.delete(docSnap.ref));
                    prunedCount++;
                }
            }
        }

        if (subQueries.length > 0) {
            await Promise.all(subQueries);
        }
        if (subDeleteOps.length > 0) {
            await commitInChunks(subDeleteOps);
        }
        if (mainDeleteOps.length > 0) {
            await commitInChunks(mainDeleteOps);
        }
    }

    clearAllServiceCache();
    return { restoredCount: migratedCount, prunedCount };
}
