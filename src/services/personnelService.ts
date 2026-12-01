import { Person } from '../types';
import { STORAGE_KEYS, generateId, readStore, writeStore } from './storage';

/**
 * Serviço de gestão do efetivo (Pecúlio / RH).
 * Ponto de integração futuro: coleção `personnel` no Firebase Firestore.
 */
export const personnelService = {
    async getAll(includeDeleted = false): Promise<Person[]> {
        const records = readStore<any[]>(STORAGE_KEYS.PERSONNEL, []);
        const filtered = includeDeleted ? records : records.filter(r => r.is_active !== false);
        return filtered
            .map(r => this.mapRecordToPerson(r))
            .sort((a, b) => `${a.rank} ${a.war_name}`.localeCompare(`${b.rank} ${b.war_name}`));
    },

    async create(data: Partial<Person>) {
        const records = readStore<any[]>(STORAGE_KEYS.PERSONNEL, []);
        const id = data.id || generateId('p');
        const record = {
            id,
            id_number: data.id_number || '',
            rank: data.rank || 'SD',
            war_name: data.war_name || '',
            full_name: data.full_name || '',
            role: data.role || '',
            is_volunteer: data.is_volunteer ? 1 : 0,
            quota_limit: Number(data.quota_limit) || 0,
            is_diaria_volunteer: data.is_diaria_volunteer ? 1 : 0,
            diaria_quota_limit: Number(data.diaria_quota_limit) || 0,
            current_status: data.current_status || 'ATIVO',
            status_start_date: data.status_start_date || '',
            status_end_date: data.status_end_date || '',
            status_obs: data.status_obs || '',
            is_driver: data.is_driver ? 1 : 0,
            cnh_number: data.cnh_number || '',
            cnh_category: data.cnh_category || '',
            cnh_validity: data.cnh_validity || '',
            is_active: data.is_active !== false,
        };
        records.push(record);
        writeStore(STORAGE_KEYS.PERSONNEL, records);
        return this.mapRecordToPerson(record);
    },

    async update(id: string, data: Partial<Person>) {
        const records = readStore<any[]>(STORAGE_KEYS.PERSONNEL, []);
        const index = records.findIndex(r => String(r.id) === String(id));
        if (index === -1) return null;

        records[index] = {
            ...records[index],
            ...data,
            id: records[index].id,
        };
        writeStore(STORAGE_KEYS.PERSONNEL, records);
        return this.mapRecordToPerson(records[index]);
    },

    async delete(id: string) {
        return this.update(id, { is_active: false });
    },

    mapRecordToPerson(r: any): Person {
        return {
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
            is_active: r?.is_active !== false,
        };
    },
};
