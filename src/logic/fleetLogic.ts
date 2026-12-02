import { addMonths, differenceInCalendarDays, format, parseISO } from 'date-fns';
import { Vehicle } from '../types';

export type OilAlertLevel = 'SEM_DADOS' | 'EM_DIA' | 'ATENCAO' | 'VENCIDA';

export interface OilChangeEvaluation {
    level: OilAlertLevel;
    nextKm: number | null;
    remainingKm: number | null;
    nextDateIso: string | null;
    remainingDays: number | null;
    summary: string;
}

export interface FleetSummary {
    total: number;
    active: number;
    inUse: number;
    maintenance: number;
    retired: number;
    oilAlertCount: number;
    oilOverdueCount: number;
}

const ATTENTION_KM_THRESHOLD = 1000;
const ATTENTION_DAYS_THRESHOLD = 15;

export function getOilChangeStatus(vehicle: Vehicle, referenceDate: Date = new Date()): OilChangeEvaluation {
    const intervalKm = Number(vehicle.oil_change_interval_km) || 0;
    const intervalMonths = Number(vehicle.oil_change_interval_months) || 0;
    const hasLastKm =
        vehicle.last_oil_change_km !== undefined &&
        vehicle.last_oil_change_km !== null &&
        Number(vehicle.last_oil_change_km) >= 0 &&
        intervalKm > 0;
    const hasLastDate = Boolean(vehicle.last_oil_change_date) && intervalMonths > 0;

    if (!hasLastKm && !hasLastDate) {
        return {
            level: 'SEM_DADOS',
            nextKm: null,
            remainingKm: null,
            nextDateIso: null,
            remainingDays: null,
            summary: 'Troca de óleo não configurada',
        };
    }

    let nextKm: number | null = null;
    let remainingKm: number | null = null;
    let kmLevel: OilAlertLevel = 'EM_DIA';

    if (hasLastKm) {
        nextKm = Number(vehicle.last_oil_change_km) + intervalKm;
        remainingKm = nextKm - (Number(vehicle.km) || 0);
        if (remainingKm <= 0) {
            kmLevel = 'VENCIDA';
        } else if (remainingKm <= ATTENTION_KM_THRESHOLD) {
            kmLevel = 'ATENCAO';
        }
    }

    let nextDateIso: string | null = null;
    let remainingDays: number | null = null;
    let dateLevel: OilAlertLevel = 'EM_DIA';

    if (hasLastDate && vehicle.last_oil_change_date) {
        try {
            const lastDate = parseISO(vehicle.last_oil_change_date.slice(0, 10));
            const dueDate = addMonths(lastDate, intervalMonths);
            nextDateIso = format(dueDate, 'yyyy-MM-dd');
            remainingDays = differenceInCalendarDays(dueDate, referenceDate);
            if (remainingDays <= 0) {
                dateLevel = 'VENCIDA';
            } else if (remainingDays <= ATTENTION_DAYS_THRESHOLD) {
                dateLevel = 'ATENCAO';
            }
        } catch {
            nextDateIso = null;
            remainingDays = null;
        }
    }

    const priority: Record<OilAlertLevel, number> = {
        SEM_DADOS: 0,
        EM_DIA: 1,
        ATENCAO: 2,
        VENCIDA: 3,
    };

    const level = priority[kmLevel] >= priority[dateLevel] ? kmLevel : dateLevel;

    const parts: string[] = [];
    if (remainingKm !== null) {
        parts.push(
            remainingKm <= 0
                ? `Vencida há ${Math.abs(remainingKm).toLocaleString('pt-BR')} km`
                : `Faltam ${remainingKm.toLocaleString('pt-BR')} km`
        );
    }
    if (remainingDays !== null && nextDateIso) {
        const brDate = nextDateIso.split('-').reverse().join('/');
        parts.push(
            remainingDays <= 0
                ? `Prazo vencido (${brDate})`
                : `Próx. data: ${brDate}`
        );
    }

    return {
        level,
        nextKm,
        remainingKm,
        nextDateIso,
        remainingDays,
        summary: parts.join(' • '),
    };
}

export function getDaysStopped(maintenanceSince?: string, referenceDate: Date = new Date()): number | null {
    if (!maintenanceSince) return null;
    try {
        const start = parseISO(maintenanceSince.slice(0, 10));
        const diff = differenceInCalendarDays(referenceDate, start);
        return diff >= 0 ? diff : 0;
    } catch {
        return null;
    }
}

export function buildFleetSummary(vehicles: Vehicle[]): FleetSummary {
    return vehicles.reduce<FleetSummary>(
        (acc, v) => {
            acc.total++;
            if (v.status === 'DISPONIVEL') acc.active++;
            else if (v.status === 'EM_USO') acc.inUse++;
            else if (v.status === 'MANUTENCAO') acc.maintenance++;
            else if (v.status === 'BAIXADA') acc.retired++;

            if (v.status !== 'BAIXADA') {
                const oil = getOilChangeStatus(v);
                if (oil.level === 'VENCIDA') {
                    acc.oilOverdueCount++;
                    acc.oilAlertCount++;
                } else if (oil.level === 'ATENCAO') {
                    acc.oilAlertCount++;
                }
            }
            return acc;
        },
        {
            total: 0,
            active: 0,
            inUse: 0,
            maintenance: 0,
            retired: 0,
            oilAlertCount: 0,
            oilOverdueCount: 0,
        }
    );
}
