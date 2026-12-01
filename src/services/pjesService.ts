import { ShiftType } from '../types';
import { personnelService } from './personnelService';
import { STORAGE_KEYS, generateId, readStore, writeStore } from './storage';

/**
 * Serviços de PJES (Modalidades, Grade de Escalas e Voluntários).
 * Ponto de integração futuro: coleções `shift_types`, `schedules`, `pjes_volunteers` no Firestore.
 */
export const shiftTypeService = {
    async getAll(): Promise<ShiftType[]> {
        const records = readStore<any[]>(STORAGE_KEYS.SHIFT_TYPES, []);
        return records.map(r => ({
            id: String(r.id),
            name: r.name || '',
            abbreviation: r.abbreviation || '',
            start_time: r.start_time || '07:00',
            end_time: r.end_time || '19:00',
            color: r.color || '#4ec9b0',
            personnel_count: Number(r.personnel_count) || 1,
            requires_driver: r.requires_driver ? 1 : 0,
            days_mask: r.days_mask || '0,1,2,3,4,5,6',
            specific_days: r.specific_days || '',
            custom_quota_limit: Number(r.custom_quota_limit) || 0,
        }));
    },

    async create(data: Partial<ShiftType>) {
        const records = readStore<any[]>(STORAGE_KEYS.SHIFT_TYPES, []);
        const record = {
            id: data.id || generateId('st'),
            name: data.name || '',
            abbreviation: data.abbreviation || '',
            start_time: data.start_time || '07:00',
            end_time: data.end_time || '19:00',
            color: data.color || '#4ec9b0',
            personnel_count: Number(data.personnel_count) || 1,
            requires_driver: data.requires_driver ? 1 : 0,
            days_mask: data.days_mask || '0,1,2,3,4,5,6',
            specific_days: data.specific_days || '',
            custom_quota_limit: Number(data.custom_quota_limit) || 0,
        };
        records.push(record);
        writeStore(STORAGE_KEYS.SHIFT_TYPES, records);
        return record;
    },

    async update(id: string, data: Partial<ShiftType>) {
        const records = readStore<any[]>(STORAGE_KEYS.SHIFT_TYPES, []);
        const idx = records.findIndex(r => String(r.id) === String(id));
        if (idx === -1) return null;
        records[idx] = { ...records[idx], ...data, id: records[idx].id };
        writeStore(STORAGE_KEYS.SHIFT_TYPES, records);
        return records[idx];
    },

    async delete(id: string) {
        const records = readStore<any[]>(STORAGE_KEYS.SHIFT_TYPES, []);
        writeStore(
            STORAGE_KEYS.SHIFT_TYPES,
            records.filter(r => String(r.id) !== String(id))
        );
    },
};

export const scheduleService = {
    async getByMonth(monthIso: string): Promise<any[]> {
        const records = readStore<any[]>(STORAGE_KEYS.SCHEDULES, []);
        const start = `${monthIso}-01`;
        const end = `${monthIso}-31`;
        return records
            .filter(r => r.date_iso >= start && r.date_iso <= end)
            .sort((a, b) => String(a.date_iso).localeCompare(String(b.date_iso)));
    },

    async updateOrCreate(personnelId: string, dateIso: string, shiftCode: string) {
        const records = readStore<any[]>(STORAGE_KEYS.SCHEDULES, []);
        const cleanCode = (shiftCode || '').trim();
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

    async clearMonth(monthIso: string) {
        const records = readStore<any[]>(STORAGE_KEYS.SCHEDULES, []);
        const start = `${monthIso}-01`;
        const end = `${monthIso}-31`;
        const remaining = records.filter(r => r.date_iso < start || r.date_iso > end);
        writeStore(STORAGE_KEYS.SCHEDULES, remaining);
    },
};

export const volunteerService = {
    async getByMonth(monthIso: string): Promise<any[]> {
        const records = readStore<any[]>(STORAGE_KEYS.PJES_VOLUNTEERS, []);
        const allPersonnel = await personnelService.getAll(true);
        const pMap = new Map(allPersonnel.map(p => [p.id, p]));

        return records
            .filter(r => r.month_iso === monthIso)
            .map(r => ({
                id: String(r.id),
                personnel: r.personnel,
                month_iso: r.month_iso,
                is_volunteer: r.is_volunteer ? 1 : 0,
                quota_limit: Number(r.quota_limit) || 6,
                is_diaria_volunteer: r.is_diaria_volunteer ? 1 : 0,
                diaria_quota_limit: Number(r.diaria_quota_limit) || 0,
                expand: {
                    personnel: pMap.get(String(r.personnel)),
                },
            }));
    },

    async update(id: string, data: any) {
        const records = readStore<any[]>(STORAGE_KEYS.PJES_VOLUNTEERS, []);
        const idx = records.findIndex(r => String(r.id) === String(id));
        if (idx === -1) return null;
        records[idx] = { ...records[idx], ...data, id: records[idx].id };
        writeStore(STORAGE_KEYS.PJES_VOLUNTEERS, records);
        return records[idx];
    },

    async upsert(personnelId: string, monthIso: string, data: any) {
        const records = readStore<any[]>(STORAGE_KEYS.PJES_VOLUNTEERS, []);
        const idx = records.findIndex(
            r => String(r.personnel) === String(personnelId) && r.month_iso === monthIso
        );
        const payload = {
            personnel: personnelId,
            month_iso: monthIso,
            is_volunteer: data.is_volunteer ? 1 : 0,
            quota_limit: Number(data.quota_limit) || 0,
            is_diaria_volunteer: data.is_diaria_volunteer ? 1 : 0,
            diaria_quota_limit: Number(data.diaria_quota_limit) || 0,
        };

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
};
