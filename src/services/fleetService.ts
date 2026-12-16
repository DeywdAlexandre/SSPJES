import {
    collection,
    deleteDoc,
    doc,
    getDoc,
    getDocs,
    limit,
    orderBy,
    query,
    setDoc,
    updateDoc,
    where,
    writeBatch,
} from 'firebase/firestore';
import { db, isFirebaseConfigured, requireDb, stripUndefined } from '../lib/firebase';
import { MaintenanceRecord, RentalCompany, Vehicle, VehicleLog } from '../types';
import { recordFirestoreAuditLog } from './firestoreAudit';
import { DEFAULT_SERVICE_CACHE_TTL_MS, getCached, invalidateCache, invalidateCachePrefix } from './memoryCache';
import { personnelService } from './personnelService';
import { STORAGE_KEYS, generateId, readStore, writeStore, recordAuditLog } from './storage';

const VALID_VEHICLE_TYPES = new Set(['VIATURA', 'MOTOCICLETA', 'APOIO']);
const VALID_VEHICLE_STATUS = new Set(['DISPONIVEL', 'EM_USO', 'MANUTENCAO', 'BAIXADA']);
const VALID_OWNERSHIP = new Set(['PROPRIA', 'LOCADA']);
const VALID_MAINT_CATEGORIES = new Set([
    'TROCA_OLEO',
    'PREVENTIVA',
    'CORRETIVA',
    'PNEUS_FREIOS',
    'ELETRICA',
    'FUNILARIA',
    'OUTROS',
]);
const VALID_MAINT_STATUS = new Set(['ABERTA', 'CONCLUIDA']);

const clampNum = (val: unknown, min: number, max: number, fallback = 0) => {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, n));
};

const clampInt = (val: unknown, min: number, max: number, fallback = 0) => {
    const n = Math.trunc(Number(val));
    if (Number.isNaN(n)) return fallback;
    return Math.max(min, Math.min(max, n));
};

const sanitizeDriverIds = (ids: unknown): string[] => {
    if (!Array.isArray(ids)) return [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const raw of ids) {
        const val = String(raw || '').trim().slice(0, 128);
        if (!val || seen.has(val)) continue;
        seen.add(val);
        out.push(val);
        if (out.length >= 50) break;
    }
    return out;
};

const buildVehiclePayload = (data: Partial<Vehicle>) => {
    const statusStr = String(data.status || 'DISPONIVEL');
    const typeStr = String(data.vehicle_type || 'VIATURA');
    const ownershipStr = String(data.ownership || 'PROPRIA');

    const payload: Record<string, any> = {
        prefix: String(data.prefix || '').trim().slice(0, 40),
        plate: String(data.plate || '').trim().toUpperCase().slice(0, 20),
        model: String(data.model || '').trim().slice(0, 80),
        vehicle_type: VALID_VEHICLE_TYPES.has(typeStr) ? typeStr : 'VIATURA',
        year: String(data.year || '').trim().slice(0, 10),
        sector: String(data.sector || '').trim().slice(0, 100),
        ownership: VALID_OWNERSHIP.has(ownershipStr) ? ownershipStr : 'PROPRIA',
        rental_company_id:
            ownershipStr === 'LOCADA' ? String(data.rental_company_id || '').slice(0, 128) : '',
        rental_company_name:
            ownershipStr === 'LOCADA' ? String(data.rental_company_name || '').trim().slice(0, 100) : '',
        status: VALID_VEHICLE_STATUS.has(statusStr) ? statusStr : 'DISPONIVEL',
        km: clampNum(data.km, 0, 10000000, 0),
        fuel_level: String(data.fuel_level || 'CHEIO').slice(0, 30) || 'CHEIO',
        oil_change_interval_km: clampNum(data.oil_change_interval_km ?? 10000, 0, 500000, 0),
        oil_change_interval_months: clampInt(data.oil_change_interval_months ?? 6, 0, 120, 0),
        last_oil_change_date: String(data.last_oil_change_date || '').slice(0, 20),
        maintenance_since: String(data.maintenance_since || '').slice(0, 20),
        maintenance_reason: String(data.maintenance_reason || '').trim().slice(0, 300),
        notes: String(data.notes || '').trim().slice(0, 1000),
        assigned_driver_ids: sanitizeDriverIds(data.assigned_driver_ids),
        is_active: data.is_active !== false,
    };

    if (
        data.last_oil_change_km !== undefined &&
        data.last_oil_change_km !== null &&
        String(data.last_oil_change_km) !== ''
    ) {
        payload.last_oil_change_km = clampNum(data.last_oil_change_km, 0, 10000000, 0);
    }

    return payload;
};

const normalizeVehiclePatch = (data: Partial<Vehicle>): Record<string, any> => {
    const patch: Record<string, any> = {};
    if (data.prefix !== undefined) patch.prefix = String(data.prefix || '').trim().slice(0, 40);
    if (data.plate !== undefined) patch.plate = String(data.plate || '').trim().toUpperCase().slice(0, 20);
    if (data.model !== undefined) patch.model = String(data.model || '').trim().slice(0, 80);
    if (data.vehicle_type !== undefined) {
        patch.vehicle_type = VALID_VEHICLE_TYPES.has(String(data.vehicle_type)) ? data.vehicle_type : 'VIATURA';
    }
    if (data.year !== undefined) patch.year = String(data.year || '').trim().slice(0, 10);
    if (data.sector !== undefined) patch.sector = String(data.sector || '').trim().slice(0, 100);
    if (data.ownership !== undefined) {
        patch.ownership = VALID_OWNERSHIP.has(String(data.ownership)) ? data.ownership : 'PROPRIA';
    }
    if (data.rental_company_id !== undefined) {
        patch.rental_company_id = String(data.rental_company_id || '').slice(0, 128);
    }
    if (data.rental_company_name !== undefined) {
        patch.rental_company_name = String(data.rental_company_name || '').trim().slice(0, 100);
    }
    if (data.status !== undefined) {
        patch.status = VALID_VEHICLE_STATUS.has(String(data.status)) ? data.status : 'DISPONIVEL';
    }
    if (data.km !== undefined) patch.km = clampNum(data.km, 0, 10000000, 0);
    if (data.fuel_level !== undefined) patch.fuel_level = String(data.fuel_level || 'CHEIO').slice(0, 30) || 'CHEIO';
    if (data.oil_change_interval_km !== undefined) {
        patch.oil_change_interval_km = clampNum(data.oil_change_interval_km, 0, 500000, 0);
    }
    if (data.oil_change_interval_months !== undefined) {
        patch.oil_change_interval_months = clampInt(data.oil_change_interval_months, 0, 120, 0);
    }
    if (data.last_oil_change_km !== undefined && data.last_oil_change_km !== null) {
        patch.last_oil_change_km = clampNum(data.last_oil_change_km, 0, 10000000, 0);
    }
    if (data.last_oil_change_date !== undefined) {
        patch.last_oil_change_date = String(data.last_oil_change_date || '').slice(0, 20);
    }
    if (data.maintenance_since !== undefined) {
        patch.maintenance_since = String(data.maintenance_since || '').slice(0, 20);
    }
    if (data.maintenance_reason !== undefined) {
        patch.maintenance_reason = String(data.maintenance_reason || '').trim().slice(0, 300);
    }
    if (data.notes !== undefined) patch.notes = String(data.notes || '').trim().slice(0, 1000);
    if (data.assigned_driver_ids !== undefined) {
        patch.assigned_driver_ids = sanitizeDriverIds(data.assigned_driver_ids);
    }
    if (data.is_active !== undefined) patch.is_active = Boolean(data.is_active);
    return patch;
};

const normalizeMaintenancePayload = (data: Partial<MaintenanceRecord> & { vehicle?: string }) => {
    const catStr = String(data.category || 'CORRETIVA');
    const stStr = String(data.status || 'ABERTA');
    const payload: Record<string, any> = {
        vehicle_id: String(data.vehicle || data.vehicle_id || '').slice(0, 128),
        date_iso: String(data.date_iso || '').slice(0, 30),
        end_date_iso: String(data.end_date_iso || '').slice(0, 30),
        category: VALID_MAINT_CATEGORIES.has(catStr) ? catStr : 'OUTROS',
        status: VALID_MAINT_STATUS.has(stStr) ? stStr : 'ABERTA',
        description: String(data.description || '').trim().slice(0, 2000),
        cost: clampNum(data.cost, 0, 10000000, 0),
        workshop: String(data.workshop || '').trim().slice(0, 150),
        os_number: String(data.os_number || '').trim().slice(0, 60),
        locks_vehicle: Boolean(data.locks_vehicle),
    };
    if (data.km_at_service !== undefined && data.km_at_service !== null && String(data.km_at_service) !== '') {
        payload.km_at_service = clampNum(data.km_at_service, 0, 10000000, 0);
    }
    return payload;
};

/**
 * Cadastro de Locadoras (`rental_companies`).
 */
export const rentalCompanyService = {
    async getAll(): Promise<RentalCompany[]> {
        const records = isFirebaseConfigured && db
            ? await getCached('rental_companies:raw', DEFAULT_SERVICE_CACHE_TTL_MS, async () => {
                  const snap = await getDocs(collection(db!, 'rental_companies'));
                  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
              })
            : readStore<any[]>(STORAGE_KEYS.RENTAL_COMPANIES, []);

        return records
            .filter((r: any) => r.is_active !== false)
            .map((r: any) => ({
                id: String(r.id),
                name: String(r.name || ''),
                phone: String(r.phone || ''),
                contract_info: String(r.contract_info || ''),
                is_active: r.is_active !== false,
            }))
            .sort((a, b) => a.name.localeCompare(b.name));
    },

    async create(data: Partial<RentalCompany>): Promise<RentalCompany> {
        const id = data.id || generateId('loc');
        const payload = {
            name: String(data.name || '').trim().slice(0, 100),
            phone: String(data.phone || '').trim().slice(0, 40),
            contract_info: String(data.contract_info || '').trim().slice(0, 300),
            is_active: true,
        };

        if (isFirebaseConfigured) {
            const firestore = requireDb();
            await setDoc(doc(firestore, 'rental_companies', id), payload);
            invalidateCache('rental_companies:raw');
            return { id, ...payload };
        }

        const records = readStore<any[]>(STORAGE_KEYS.RENTAL_COMPANIES, []);
        const created = { id, ...payload };
        records.push(created);
        writeStore(STORAGE_KEYS.RENTAL_COMPANIES, records);
        return created;
    },

    async update(id: string, data: Partial<RentalCompany>) {
        const patch: Record<string, any> = {};
        if (data.name !== undefined) patch.name = String(data.name || '').trim().slice(0, 100);
        if (data.phone !== undefined) patch.phone = String(data.phone || '').trim().slice(0, 40);
        if (data.contract_info !== undefined) patch.contract_info = String(data.contract_info || '').trim().slice(0, 300);
        if (data.is_active !== undefined) patch.is_active = Boolean(data.is_active);

        if (isFirebaseConfigured) {
            const firestore = requireDb();
            const ref = doc(firestore, 'rental_companies', id);
            const snap = await getDoc(ref);
            if (!snap.exists()) return null;
            await updateDoc(ref, patch);
            invalidateCache('rental_companies:raw');
            return { id: snap.id, ...snap.data(), ...patch };
        }

        const records = readStore<any[]>(STORAGE_KEYS.RENTAL_COMPANIES, []);
        const idx = records.findIndex((r) => String(r.id) === String(id));
        if (idx === -1) return null;
        records[idx] = { ...records[idx], ...patch, id: records[idx].id };
        writeStore(STORAGE_KEYS.RENTAL_COMPANIES, records);
        return records[idx];
    },

    async delete(id: string) {
        if (isFirebaseConfigured) {
            const firestore = requireDb();
            await deleteDoc(doc(firestore, 'rental_companies', id));
            invalidateCache('rental_companies:raw');
            return;
        }
        const records = readStore<any[]>(STORAGE_KEYS.RENTAL_COMPANIES, []);
        writeStore(
            STORAGE_KEYS.RENTAL_COMPANIES,
            records.filter((r) => String(r.id) !== String(id))
        );
    },
};

/**
 * Serviços de SS-TRANS (Frota, Viaturas, Deslocamentos e Manutenção).
 */
export const vehicleService = {
    async getAll(includeDeleted = false): Promise<Vehicle[]> {
        const records = isFirebaseConfigured && db
            ? await getCached('vehicles:raw', DEFAULT_SERVICE_CACHE_TTL_MS, async () => {
                  const snap = await getDocs(collection(db!, 'vehicles'));
                  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
              })
            : readStore<any[]>(STORAGE_KEYS.VEHICLES, []);

        const filtered = includeDeleted ? records : records.filter((r: any) => r.is_active !== false);
        return [...filtered]
            .map((r: any): Vehicle => ({
                id: String(r.id),
                prefix: String(r.prefix || ''),
                plate: String(r.plate || ''),
                model: String(r.model || ''),
                vehicle_type: VALID_VEHICLE_TYPES.has(r.vehicle_type) ? r.vehicle_type : 'VIATURA',
                year: r.year || '',
                sector: r.sector || '',
                ownership: VALID_OWNERSHIP.has(r.ownership) ? r.ownership : 'PROPRIA',
                rental_company_id: r.rental_company_id || '',
                rental_company_name: r.rental_company_name || '',
                status: VALID_VEHICLE_STATUS.has(r.status) ? r.status : 'DISPONIVEL',
                km: Number(r.km) || 0,
                fuel_level: String(r.fuel_level || 'CHEIO'),
                oil_change_interval_km:
                    r.oil_change_interval_km !== undefined ? Number(r.oil_change_interval_km) : 10000,
                oil_change_interval_months:
                    r.oil_change_interval_months !== undefined ? Number(r.oil_change_interval_months) : 6,
                last_oil_change_km:
                    r.last_oil_change_km !== undefined && r.last_oil_change_km !== null
                        ? Number(r.last_oil_change_km)
                        : undefined,
                last_oil_change_date: r.last_oil_change_date || '',
                maintenance_since: r.maintenance_since || '',
                maintenance_reason: r.maintenance_reason || '',
                notes: r.notes || '',
                assigned_driver_ids: sanitizeDriverIds(r.assigned_driver_ids),
                is_active: r.is_active !== false,
            }))
            .sort((a, b) => String(a.prefix || '').localeCompare(String(b.prefix || '')));
    },

    async create(data: Partial<Vehicle>) {
        const id = data.id || generateId('veh');
        const payload = stripUndefined(buildVehiclePayload(data));

        if (isFirebaseConfigured) {
            const firestore = requireDb();
            await setDoc(doc(firestore, 'vehicles', id), payload);
            invalidateCache('vehicles:raw');
            return { id, ...payload } as Vehicle;
        }

        const records = readStore<any[]>(STORAGE_KEYS.VEHICLES, []);
        const created = { id, ...payload };
        records.push(created);
        writeStore(STORAGE_KEYS.VEHICLES, records);
        return created as Vehicle;
    },

    async update(id: string, data: Partial<Vehicle>) {
        if (isFirebaseConfigured) {
            const firestore = requireDb();
            const ref = doc(firestore, 'vehicles', id);
            const snap = await getDoc(ref);
            if (!snap.exists()) return null;

            const oldRecord = { id: snap.id, ...snap.data() } as Record<string, any>;
            const patch = stripUndefined(normalizeVehiclePatch(data));
            await updateDoc(ref, patch);
            invalidateCache('vehicles:raw');

            const updatedRecord = { ...oldRecord, ...patch, id: snap.id } as Record<string, any>;
            const isSoftDelete = oldRecord.is_active !== false && updatedRecord.is_active === false;
            await recordFirestoreAuditLog(
                'vehicles',
                id,
                isSoftDelete ? 'delete' : 'update',
                oldRecord,
                updatedRecord
            );

            return updatedRecord;
        }

        const records = readStore<any[]>(STORAGE_KEYS.VEHICLES, []);
        const idx = records.findIndex(r => String(r.id) === String(id));
        if (idx === -1) return null;
        const oldRecord = { ...records[idx] };
        const patch = normalizeVehiclePatch(data);
        const updatedRecord = { ...records[idx], ...patch, id: records[idx].id };
        records[idx] = updatedRecord;
        writeStore(STORAGE_KEYS.VEHICLES, records);

        const isSoftDelete = oldRecord.is_active !== false && updatedRecord.is_active === false;
        recordAuditLog('vehicles', id, isSoftDelete ? 'delete' : 'update', oldRecord, updatedRecord);

        return updatedRecord;
    },

    async delete(id: string) {
        return this.update(id, { is_active: false, assigned_driver_ids: [] });
    },

    async bulkSyncDriverAssignments(
        driverToVehicleMap: Map<string, string | null>,
        currentVehicles?: Vehicle[]
    ): Promise<void> {
        if (driverToVehicleMap.size === 0) return;

        const vehicles = currentVehicles || (await this.getAll(false));
        const activeIds = new Set(vehicles.filter((v) => v.is_active !== false).map((v) => v.id));

        const nextDriversMap = new Map<string, string[]>();
        const origDriversMap = new Map<string, string[]>();

        for (const v of vehicles) {
            const orig = sanitizeDriverIds(v.assigned_driver_ids);
            origDriversMap.set(v.id, orig);
            nextDriversMap.set(v.id, [...orig]);
        }

        for (const [driverIdRaw, targetVehicleId] of driverToVehicleMap.entries()) {
            const driverId = String(driverIdRaw || '').trim().slice(0, 128);
            if (!driverId) continue;

            // Remove o motorista de todas as viaturas primeiro (regra 1:N)
            for (const [vid, list] of nextDriversMap.entries()) {
                if (list.includes(driverId)) {
                    nextDriversMap.set(
                        vid,
                        list.filter((id) => id !== driverId)
                    );
                }
            }

            // Adiciona na nova viatura alvo, se válida
            if (targetVehicleId && activeIds.has(targetVehicleId)) {
                const currentList = nextDriversMap.get(targetVehicleId) || [];
                if (!currentList.includes(driverId) && currentList.length < 50) {
                    nextDriversMap.set(targetVehicleId, [...currentList, driverId]);
                }
            }
        }

        const changed: Array<{ id: string; assigned_driver_ids: string[] }> = [];
        for (const v of vehicles) {
            const orig = origDriversMap.get(v.id) || [];
            const next = nextDriversMap.get(v.id) || [];
            if (orig.length !== next.length || orig.some((id, idx) => id !== next[idx])) {
                changed.push({ id: v.id, assigned_driver_ids: next });
            }
        }

        if (changed.length === 0) return;

        if (isFirebaseConfigured) {
            const firestore = requireDb();
            for (let i = 0; i < changed.length; i += 400) {
                const chunk = changed.slice(i, i + 400);
                const batch = writeBatch(firestore);
                for (const item of chunk) {
                    batch.update(doc(firestore, 'vehicles', item.id), {
                        assigned_driver_ids: item.assigned_driver_ids,
                    });
                }
                await batch.commit();
            }
            invalidateCache('vehicles:raw');
            return;
        }

        const records = readStore<any[]>(STORAGE_KEYS.VEHICLES, []);
        const changedMap = new Map(changed.map((c) => [c.id, c.assigned_driver_ids]));
        const nextRecords = records.map((r) =>
            changedMap.has(String(r.id))
                ? { ...r, assigned_driver_ids: changedMap.get(String(r.id)) }
                : r
        );
        writeStore(STORAGE_KEYS.VEHICLES, nextRecords);
    },

    async assignDriverToVehicle(
        driverId: string,
        targetVehicleId: string | null,
        currentVehicles?: Vehicle[]
    ): Promise<void> {
        await this.bulkSyncDriverAssignments(
            new Map([[driverId, targetVehicleId]]),
            currentVehicles
        );
    },

    async setVehicleDrivers(
        vehicleId: string,
        nextDriverIds: string[],
        currentVehicles?: Vehicle[]
    ): Promise<void> {
        const vehicles = currentVehicles || (await this.getAll(false));
        const sanitizedNext = sanitizeDriverIds(nextDriverIds);
        const targetSet = new Set(sanitizedNext);

        const changed: Array<{ id: string; assigned_driver_ids: string[] }> = [];

        for (const v of vehicles) {
            const orig = sanitizeDriverIds(v.assigned_driver_ids);
            let next: string[];

            if (v.id === vehicleId) {
                next = sanitizedNext;
            } else {
                // Remove qualquer motorista agora vinculado a `vehicleId` (garantia 1:N)
                next = orig.filter((id) => !targetSet.has(id));
            }

            if (orig.length !== next.length || orig.some((id, idx) => id !== next[idx])) {
                changed.push({ id: v.id, assigned_driver_ids: next });
            }
        }

        if (changed.length === 0) return;

        if (isFirebaseConfigured) {
            const firestore = requireDb();
            for (let i = 0; i < changed.length; i += 400) {
                const chunk = changed.slice(i, i + 400);
                const batch = writeBatch(firestore);
                for (const item of chunk) {
                    batch.update(doc(firestore, 'vehicles', item.id), {
                        assigned_driver_ids: item.assigned_driver_ids,
                    });
                }
                await batch.commit();
            }
            invalidateCache('vehicles:raw');
            return;
        }

        const records = readStore<any[]>(STORAGE_KEYS.VEHICLES, []);
        const changedMap = new Map(changed.map((c) => [c.id, c.assigned_driver_ids]));
        const nextRecords = records.map((r) =>
            changedMap.has(String(r.id))
                ? { ...r, assigned_driver_ids: changedMap.get(String(r.id)) }
                : r
        );
        writeStore(STORAGE_KEYS.VEHICLES, nextRecords);
    },
};

export const vehicleLogService = {
    async getByVehicle(vehicleId: string): Promise<VehicleLog[]> {
        const [records, allPersonnel] = await Promise.all([
            (async () => {
                if (isFirebaseConfigured && db) {
                    return getCached(`vehicle_logs:${vehicleId}`, DEFAULT_SERVICE_CACHE_TTL_MS, async () => {
                        const q = query(collection(db!, 'vehicle_logs'), where('vehicle_id', '==', String(vehicleId)));
                        const snap = await getDocs(q);
                        return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
                    });
                }
                return readStore<any[]>(STORAGE_KEYS.VEHICLE_LOGS, []).filter(
                    r => String(r.vehicle_id || r.vehicle) === String(vehicleId)
                );
            })(),
            personnelService.getAll(true),
        ]);

        const pMap = new Map(allPersonnel.map(p => [p.id, p]));

        return records
            .sort((a: any, b: any) => String(b.date_iso || '').localeCompare(String(a.date_iso || '')))
            .map((r: any) => {
                const pid = String(r.personnel_id || r.personnel || '');
                const person = pMap.get(pid);
                return {
                    id: String(r.id),
                    vehicle_id: String(r.vehicle_id || r.vehicle || ''),
                    personnel_id: pid,
                    date_iso: String(r.date_iso || ''),
                    departure_km: Number(r.departure_km) || 0,
                    arrival_km: Number(r.arrival_km) || 0,
                    destination: String(r.destination || ''),
                    observations: r.observations || '',
                    expand: {
                        personnel: person
                            ? {
                                  id: person.id,
                                  rank: person.rank,
                                  war_name: person.war_name,
                                  id_number: person.id_number,
                              }
                            : undefined,
                    },
                };
            });
    },

    async create(data: any) {
        const id = data.id || generateId('vl');
        const payload = {
            vehicle_id: String(data.vehicle || data.vehicle_id || '').slice(0, 128),
            personnel_id: String(data.personnel || data.personnel_id || '').slice(0, 128),
            date_iso: String(data.date_iso || '').slice(0, 30),
            departure_km: clampNum(data.departure_km, 0, 10000000, 0),
            arrival_km: clampNum(data.arrival_km, 0, 10000000, 0),
            destination: String(data.destination || '').trim().slice(0, 200),
            observations: String(data.observations || '').trim().slice(0, 1000),
        };

        if (isFirebaseConfigured) {
            const firestore = requireDb();
            await setDoc(doc(firestore, 'vehicle_logs', id), stripUndefined(payload));
            invalidateCache(`vehicle_logs:${payload.vehicle_id}`);
            return { id, ...payload };
        }

        const records = readStore<any[]>(STORAGE_KEYS.VEHICLE_LOGS, []);
        const created = { id, ...payload };
        records.push(created);
        writeStore(STORAGE_KEYS.VEHICLE_LOGS, records);
        return created;
    },

    async delete(id: string) {
        if (isFirebaseConfigured) {
            const firestore = requireDb();
            await deleteDoc(doc(firestore, 'vehicle_logs', id));
            invalidateCachePrefix('vehicle_logs:');
            return;
        }
        const records = readStore<any[]>(STORAGE_KEYS.VEHICLE_LOGS, []);
        writeStore(
            STORAGE_KEYS.VEHICLE_LOGS,
            records.filter((r) => String(r.id) !== String(id))
        );
    },
};

export const maintenanceService = {
    async getAll(recentLimit = 80): Promise<MaintenanceRecord[]> {
        const records = isFirebaseConfigured && db
            ? await getCached(`maintenance_notes:${recentLimit}`, DEFAULT_SERVICE_CACHE_TTL_MS, async () => {
                  const [openSnap, recentSnap] = await Promise.all([
                      getDocs(query(collection(db!, 'maintenance_notes'), where('status', '!=', 'CONCLUIDA'))),
                      getDocs(
                          query(
                              collection(db!, 'maintenance_notes'),
                              orderBy('date_iso', 'desc'),
                              limit(recentLimit)
                          )
                      ),
                  ]);
                  const dedup = new Map<string, any>();
                  for (const snap of [openSnap, recentSnap]) {
                      for (const d of snap.docs) {
                          dedup.set(d.id, { id: d.id, ...d.data() });
                      }
                  }
                  return Array.from(dedup.values());
              })
            : readStore<any[]>(STORAGE_KEYS.MAINTENANCE_NOTES, []);

        return records
            .map((r: any): MaintenanceRecord => ({
                id: String(r.id),
                vehicle_id: String(r.vehicle_id || r.vehicle || ''),
                date_iso: String(r.date_iso || ''),
                end_date_iso: r.end_date_iso || '',
                category: VALID_MAINT_CATEGORIES.has(r.category) ? r.category : 'CORRETIVA',
                status: VALID_MAINT_STATUS.has(r.status) ? r.status : 'CONCLUIDA',
                description: String(r.description || ''),
                cost: Number(r.cost) || 0,
                workshop: String(r.workshop || ''),
                os_number: r.os_number || '',
                km_at_service:
                    r.km_at_service !== undefined && r.km_at_service !== null ? Number(r.km_at_service) : undefined,
                locks_vehicle: Boolean(r.locks_vehicle),
            }))
            .sort((a, b) => String(b.date_iso || '').localeCompare(String(a.date_iso || '')));
    },

    async getByVehicle(vehicleId: string): Promise<MaintenanceRecord[]> {
        const records = isFirebaseConfigured && db
            ? (await getDocs(query(collection(db, 'maintenance_notes'), where('vehicle_id', '==', String(vehicleId)))))
                .docs.map((d) => ({ id: d.id, ...d.data() }))
            : readStore<any[]>(STORAGE_KEYS.MAINTENANCE_NOTES, []).filter(
                r => String(r.vehicle_id || r.vehicle) === String(vehicleId)
            );

        return records
            .map((r: any): MaintenanceRecord => ({
                id: String(r.id),
                vehicle_id: String(r.vehicle_id || r.vehicle || ''),
                date_iso: String(r.date_iso || ''),
                end_date_iso: r.end_date_iso || '',
                category: VALID_MAINT_CATEGORIES.has(r.category) ? r.category : 'CORRETIVA',
                status: VALID_MAINT_STATUS.has(r.status) ? r.status : 'CONCLUIDA',
                description: String(r.description || ''),
                cost: Number(r.cost) || 0,
                workshop: String(r.workshop || ''),
                os_number: r.os_number || '',
                km_at_service:
                    r.km_at_service !== undefined && r.km_at_service !== null ? Number(r.km_at_service) : undefined,
                locks_vehicle: Boolean(r.locks_vehicle),
            }))
            .sort((a, b) => String(b.date_iso || '').localeCompare(String(a.date_iso || '')));
    },

    async create(data: Partial<MaintenanceRecord> & { vehicle?: string }) {
        const id = data.id || generateId('mnt');
        const payload = stripUndefined(normalizeMaintenancePayload(data));

        if (isFirebaseConfigured) {
            const firestore = requireDb();
            await setDoc(doc(firestore, 'maintenance_notes', id), payload);
            invalidateCachePrefix('maintenance_notes:');
            return { id, ...payload } as MaintenanceRecord;
        }

        const records = readStore<any[]>(STORAGE_KEYS.MAINTENANCE_NOTES, []);
        const created = { id, ...payload };
        records.push(created);
        writeStore(STORAGE_KEYS.MAINTENANCE_NOTES, records);
        return created as MaintenanceRecord;
    },

    async update(id: string, data: Partial<MaintenanceRecord>) {
        const patch: Record<string, any> = {};
        if (data.date_iso !== undefined) patch.date_iso = String(data.date_iso || '').slice(0, 30);
        if (data.end_date_iso !== undefined) patch.end_date_iso = String(data.end_date_iso || '').slice(0, 30);
        if (data.category !== undefined) {
            patch.category = VALID_MAINT_CATEGORIES.has(String(data.category)) ? data.category : 'OUTROS';
        }
        if (data.status !== undefined) {
            patch.status = VALID_MAINT_STATUS.has(String(data.status)) ? data.status : 'ABERTA';
        }
        if (data.description !== undefined) patch.description = String(data.description || '').trim().slice(0, 2000);
        if (data.cost !== undefined) patch.cost = clampNum(data.cost, 0, 10000000, 0);
        if (data.workshop !== undefined) patch.workshop = String(data.workshop || '').trim().slice(0, 150);
        if (data.os_number !== undefined) patch.os_number = String(data.os_number || '').trim().slice(0, 60);
        if (data.km_at_service !== undefined && data.km_at_service !== null) {
            patch.km_at_service = clampNum(data.km_at_service, 0, 10000000, 0);
        }
        if (data.locks_vehicle !== undefined) patch.locks_vehicle = Boolean(data.locks_vehicle);

        if (isFirebaseConfigured) {
            const firestore = requireDb();
            const ref = doc(firestore, 'maintenance_notes', id);
            const snap = await getDoc(ref);
            if (!snap.exists()) return null;
            await updateDoc(ref, stripUndefined(patch));
            invalidateCachePrefix('maintenance_notes:');
            return { id: snap.id, ...snap.data(), ...patch };
        }

        const records = readStore<any[]>(STORAGE_KEYS.MAINTENANCE_NOTES, []);
        const idx = records.findIndex((r) => String(r.id) === String(id));
        if (idx === -1) return null;
        records[idx] = { ...records[idx], ...patch, id: records[idx].id };
        writeStore(STORAGE_KEYS.MAINTENANCE_NOTES, records);
        return records[idx];
    },

    async delete(id: string) {
        if (isFirebaseConfigured) {
            const firestore = requireDb();
            await deleteDoc(doc(firestore, 'maintenance_notes', id));
            invalidateCachePrefix('maintenance_notes:');
            return;
        }
        const records = readStore<any[]>(STORAGE_KEYS.MAINTENANCE_NOTES, []);
        writeStore(
            STORAGE_KEYS.MAINTENANCE_NOTES,
            records.filter((r) => String(r.id) !== String(id))
        );
    },
};
