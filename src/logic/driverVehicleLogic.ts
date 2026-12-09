import { Person, Vehicle, VehicleType, getRankWeight } from '../types';
import { getCcveStatus, getCnhStatus } from './driverLogic';

export interface CnhVehicleCompatibilityResult {
    compatible: boolean;
    reason?: string;
    requiredLabel?: string;
}

export interface VehicleDriverAlerts {
    cnhExpired: number;
    ccveExpired: number;
    cnhIncompatible: number;
    totalAlerts: number;
}

export interface DriverVehicleIndex {
    vehicleByDriverId: Map<string, Vehicle>;
    driversByVehicleId: Map<string, Person[]>;
    incompatibilityByDriverId: Map<string, string>;
    vehicleAlertsById: Map<string, VehicleDriverAlerts>;
    unassignedActiveDrivers: Person[];
}

export function normalizeVehiclePrefix(raw: string): string {
    return String(raw || '')
        .replace(/\u00A0/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .toUpperCase();
}

export function prefixMatchKey(raw: string): string {
    return normalizeVehiclePrefix(raw)
        .replace(/^(?:VTR|VT)\s*[-.:]?\s*/i, '')
        .replace(/[\s\-./]+/g, '');
}

export function normalizeVehicleModel(raw: string): string {
    let text = String(raw || '')
        .replace(/\u00A0/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .toUpperCase();

    if (!text) return '';

    // Corrige variações reais comuns na planilha da SS-TRANS
    text = text.replace(/\bXER\s*300\b/g, 'XRE 300');
    text = text.replace(/\bXRE300\b/g, 'XRE 300');
    text = text.replace(/\bXRE\s+300\b/g, 'XRE 300');
    text = text.replace(/\bSAHARA\s*300\b/g, 'SAHARA 300');
    return text;
}

export function inferVehicleTypeFromModel(model: string): VehicleType {
    const norm = normalizeVehicleModel(model);
    if (!norm) return 'VIATURA';
    if (
        /\b(XRE|XER|SAHARA|BROS|LANDER|TITAN|FAN|FALCON|TENER[EÉ]|MOTO|XTZ|NX|CB\s?\d|CG\s?\d|TIGER|BMW\s?G)\b/i.test(
            norm
        ) ||
        /XRE\d/i.test(norm)
    ) {
        return 'MOTOCICLETA';
    }
    return 'VIATURA';
}

export function checkDriverVehicleCnhCompatibility(
    cnhCategory?: string | null,
    vehicleType?: VehicleType
): CnhVehicleCompatibilityResult {
    const type: VehicleType = vehicleType || 'VIATURA';
    const cat = String(cnhCategory || '')
        .trim()
        .toUpperCase();

    if (type === 'MOTOCICLETA') {
        if (!cat) {
            return {
                compatible: false,
                reason: 'Categoria CNH não informada (Motocicleta exige Cat. A)',
                requiredLabel: 'Cat. A',
            };
        }
        if (!cat.includes('A')) {
            return {
                compatible: false,
                reason: `CNH ${cat} incompatível com Motocicleta (exige Cat. A)`,
                requiredLabel: 'Cat. A',
            };
        }
        return { compatible: true, requiredLabel: 'Cat. A' };
    }

    if (!cat) {
        return {
            compatible: false,
            reason: 'Categoria CNH não informada (4 Rodas exige Cat. B, C, D ou E)',
            requiredLabel: 'Cat. B/C/D/E',
        };
    }

    const hasFourWheels =
        cat.includes('B') || cat.includes('C') || cat.includes('D') || cat.includes('E');
    if (!hasFourWheels) {
        return {
            compatible: false,
            reason: `CNH ${cat} incompatível com Viatura 4 Rodas (exige Cat. B/C/D/E)`,
            requiredLabel: 'Cat. B/C/D/E',
        };
    }

    return { compatible: true, requiredLabel: 'Cat. B/C/D/E' };
}

export function matchSpreadsheetVehicle(
    vtPrefix: string,
    vehicles: Vehicle[]
): Vehicle | null {
    const norm = normalizeVehiclePrefix(vtPrefix);
    if (!norm) return null;

    const activeVehicles = vehicles.filter((v) => v.is_active !== false);

    const exact = activeVehicles.find(
        (v) => normalizeVehiclePrefix(v.prefix) === norm
    );
    if (exact) return exact;

    const targetKey = prefixMatchKey(norm);
    if (!targetKey) return null;

    return (
        activeVehicles.find((v) => prefixMatchKey(v.prefix) === targetKey) || null
    );
}

export function buildDriverVehicleIndex(
    vehicles: Vehicle[],
    personnel: Person[]
): DriverVehicleIndex {
    const personMap = new Map<string, Person>(personnel.map((p) => [p.id, p]));
    const vehicleByDriverId = new Map<string, Vehicle>();
    const driversByVehicleId = new Map<string, Person[]>();
    const incompatibilityByDriverId = new Map<string, string>();
    const vehicleAlertsById = new Map<string, VehicleDriverAlerts>();

    const activeVehicles = vehicles
        .filter((v) => v.is_active !== false)
        .sort((a, b) => String(a.prefix || '').localeCompare(String(b.prefix || '')));

    for (const v of activeVehicles) {
        const assignedList: Person[] = [];
        const rawIds = Array.isArray(v.assigned_driver_ids) ? v.assigned_driver_ids : [];

        for (const pid of rawIds) {
            const person = personMap.get(pid);
            if (!person) continue;
            // Garante cardinalidade 1:N mesmo se existir legado inconsistente
            if (vehicleByDriverId.has(person.id)) continue;

            vehicleByDriverId.set(person.id, v);
            assignedList.push(person);
        }

        assignedList.sort((a, b) => {
            const wDiff = getRankWeight(a.rank) - getRankWeight(b.rank);
            if (wDiff !== 0) return wDiff;
            return (a.war_name || '').localeCompare(b.war_name || '', 'pt-BR');
        });

        driversByVehicleId.set(v.id, assignedList);

        let cnhExpired = 0;
        let ccveExpired = 0;
        let cnhIncompatible = 0;

        for (const driver of assignedList) {
            const isDriver = driver.is_driver === 1 || Boolean(driver.is_driver);
            const cnh = getCnhStatus(driver.cnh_validity);
            if (cnh.level === 'VENCIDA') cnhExpired++;

            const ccve = getCcveStatus(driver.ccve_status, driver.ccve_validity);
            if (ccve.level === 'VENCIDA') ccveExpired++;

            if (isDriver) {
                const compat = checkDriverVehicleCnhCompatibility(
                    driver.cnh_category,
                    v.vehicle_type
                );
                if (!compat.compatible && compat.reason) {
                    cnhIncompatible++;
                    incompatibilityByDriverId.set(driver.id, compat.reason);
                }
            } else {
                cnhIncompatible++;
                incompatibilityByDriverId.set(
                    driver.id,
                    'Policial vinculado à viatura não está marcado como Motorista ativo'
                );
            }
        }

        vehicleAlertsById.set(v.id, {
            cnhExpired,
            ccveExpired,
            cnhIncompatible,
            totalAlerts: cnhExpired + ccveExpired + cnhIncompatible,
        });
    }

    const unassignedActiveDrivers = personnel
        .filter((p) => {
            const isDriver = p.is_driver === 1 || Boolean(p.is_driver);
            return isDriver && !vehicleByDriverId.has(p.id);
        })
        .sort((a, b) => {
            const wDiff = getRankWeight(a.rank) - getRankWeight(b.rank);
            if (wDiff !== 0) return wDiff;
            return (a.war_name || '').localeCompare(b.war_name || '', 'pt-BR');
        });

    return {
        vehicleByDriverId,
        driversByVehicleId,
        incompatibilityByDriverId,
        vehicleAlertsById,
        unassignedActiveDrivers,
    };
}
