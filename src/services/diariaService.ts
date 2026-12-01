import { scheduleService } from './pjesService';
import { STORAGE_KEYS, generateId, readStore, writeStore } from './storage';

/**
 * Serviços de Diárias e Apuração Financeira.
 * Ponto de integração futuro: coleções `diaria_types` e `diaria_schedules` no Firestore.
 */
export const diariaTypeService = {
    async getAll(): Promise<any[]> {
        const records = readStore<any[]>(STORAGE_KEYS.DIARIA_TYPES, []);
        return records.map(r => ({
            id: String(r.id),
            name: r.name || '',
            abbreviation: r.abbreviation || '',
            color: r.color || '#f59e0b',
            start_time: r.start_time || '00:00',
            end_time: r.end_time || '23:59',
            value: Number(r.value) || 180,
            personnel_count: Number(r.personnel_count) || 1,
            requires_driver: r.requires_driver ? 1 : 0,
            days_mask: r.days_mask || '0,1,2,3,4,5,6',
            specific_days: r.specific_days || '',
            custom_quota_limit: Number(r.custom_quota_limit) || 0,
        }));
    },

    async create(data: any) {
        const records = readStore<any[]>(STORAGE_KEYS.DIARIA_TYPES, []);
        const record = {
            id: data.id || generateId('dt'),
            name: data.name || '',
            abbreviation: data.abbreviation || '',
            color: data.color || '#f59e0b',
            start_time: data.start_time || '00:00',
            end_time: data.end_time || '23:59',
            value: Number(data.value) || 180,
            personnel_count: Number(data.personnel_count) || 1,
            requires_driver: data.requires_driver ? 1 : 0,
            days_mask: data.days_mask || '0,1,2,3,4,5,6',
            specific_days: data.specific_days || '',
            custom_quota_limit: Number(data.custom_quota_limit) || 0,
        };
        records.push(record);
        writeStore(STORAGE_KEYS.DIARIA_TYPES, records);
        return record;
    },

    async update(id: string, data: any) {
        const records = readStore<any[]>(STORAGE_KEYS.DIARIA_TYPES, []);
        const idx = records.findIndex(r => String(r.id) === String(id));
        if (idx === -1) return null;
        records[idx] = { ...records[idx], ...data, id: records[idx].id };
        writeStore(STORAGE_KEYS.DIARIA_TYPES, records);
        return records[idx];
    },

    async delete(id: string) {
        const records = readStore<any[]>(STORAGE_KEYS.DIARIA_TYPES, []);
        writeStore(
            STORAGE_KEYS.DIARIA_TYPES,
            records.filter(r => String(r.id) !== String(id))
        );
    },
};

export const diariaScheduleService = {
    async getByMonth(monthIso: string): Promise<any[]> {
        const records = readStore<any[]>(STORAGE_KEYS.DIARIA_SCHEDULES, []);
        const types = await diariaTypeService.getAll();
        const typeMap = new Map(types.map(t => [t.id, t]));
        const start = `${monthIso}-01`;
        const end = `${monthIso}-31`;

        return records
            .filter(r => r.date_iso >= start && r.date_iso <= end)
            .sort((a, b) => String(a.date_iso).localeCompare(String(b.date_iso)))
            .map(r => ({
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

    async clearMonth(monthIso: string) {
        const records = readStore<any[]>(STORAGE_KEYS.DIARIA_SCHEDULES, []);
        const start = `${monthIso}-01`;
        const end = `${monthIso}-31`;
        const remaining = records.filter(r => r.date_iso < start || r.date_iso > end);
        writeStore(STORAGE_KEYS.DIARIA_SCHEDULES, remaining);
    },
};

export const financeService = {
    async getRecords(monthIso: string) {
        const [schedules, diariaSchedules, types] = await Promise.all([
            scheduleService.getByMonth(monthIso),
            diariaScheduleService.getByMonth(monthIso),
            diariaTypeService.getAll(),
        ]);
        return { schedules, diariaSchedules, types };
    },
};
