import { personnelService } from './personnelService';
import { STORAGE_KEYS, generateId, readStore, writeStore } from './storage';

/**
 * Serviços de SS-TRANS (Frota, Viaturas, Deslocamentos e Manutenção).
 * Ponto de integração futuro: coleções `vehicles`, `vehicle_logs`, `maintenance_notes` no Firestore.
 */
export const vehicleService = {
    async getAll(includeDeleted = false): Promise<any[]> {
        const records = readStore<any[]>(STORAGE_KEYS.VEHICLES, []);
        const filtered = includeDeleted ? records : records.filter(r => r.is_active !== false);
        return [...filtered].sort((a, b) => String(a.prefix || '').localeCompare(String(b.prefix || '')));
    },

    async create(data: any) {
        const records = readStore<any[]>(STORAGE_KEYS.VEHICLES, []);
        const created = {
            id: data.id || generateId('veh'),
            prefix: data.prefix || '',
            plate: data.plate || '',
            model: data.model || '',
            status: data.status || 'DISPONIVEL',
            km: Number(data.km) || 0,
            fuel_level: data.fuel_level || 'CHEIO',
            is_active: true,
        };
        records.push(created);
        writeStore(STORAGE_KEYS.VEHICLES, records);
        return created;
    },

    async update(id: string, data: any) {
        const records = readStore<any[]>(STORAGE_KEYS.VEHICLES, []);
        const idx = records.findIndex(r => String(r.id) === String(id));
        if (idx === -1) return null;
        records[idx] = { ...records[idx], ...data, id: records[idx].id };
        writeStore(STORAGE_KEYS.VEHICLES, records);
        return records[idx];
    },

    async delete(id: string) {
        return this.update(id, { is_active: false });
    },
};

export const vehicleLogService = {
    async getByVehicle(vehicleId: string): Promise<any[]> {
        const records = readStore<any[]>(STORAGE_KEYS.VEHICLE_LOGS, []);
        const allPersonnel = await personnelService.getAll(true);
        const pMap = new Map(allPersonnel.map(p => [p.id, p]));

        return records
            .filter(r => String(r.vehicle_id || r.vehicle) === String(vehicleId))
            .sort((a, b) => String(b.date_iso || '').localeCompare(String(a.date_iso || '')))
            .map(r => ({
                ...r,
                vehicle: r.vehicle_id || r.vehicle,
                personnel: r.personnel_id || r.personnel,
                expand: {
                    personnel: pMap.get(String(r.personnel_id || r.personnel)),
                },
            }));
    },

    async create(data: any) {
        const records = readStore<any[]>(STORAGE_KEYS.VEHICLE_LOGS, []);
        const created = {
            id: data.id || generateId('vl'),
            vehicle_id: data.vehicle || data.vehicle_id || '',
            personnel_id: data.personnel || data.personnel_id || '',
            date_iso: data.date_iso || '',
            departure_km: Number(data.departure_km) || 0,
            arrival_km: Number(data.arrival_km) || 0,
            destination: data.destination || '',
            observations: data.observations || '',
        };
        records.push(created);
        writeStore(STORAGE_KEYS.VEHICLE_LOGS, records);
        return created;
    },
};

export const maintenanceService = {
    async getByVehicle(vehicleId: string): Promise<any[]> {
        const records = readStore<any[]>(STORAGE_KEYS.MAINTENANCE_NOTES, []);
        return records
            .filter(r => String(r.vehicle_id || r.vehicle) === String(vehicleId))
            .sort((a, b) => String(b.date_iso || '').localeCompare(String(a.date_iso || '')));
    },

    async create(data: any) {
        const records = readStore<any[]>(STORAGE_KEYS.MAINTENANCE_NOTES, []);
        const created = {
            id: data.id || generateId('mnt'),
            vehicle_id: data.vehicle || data.vehicle_id || '',
            date_iso: data.date_iso || '',
            description: data.description || '',
            cost: Number(data.cost) || 0,
            workshop: data.workshop || '',
        };
        records.push(created);
        writeStore(STORAGE_KEYS.MAINTENANCE_NOTES, records);
        return created;
    },
};
