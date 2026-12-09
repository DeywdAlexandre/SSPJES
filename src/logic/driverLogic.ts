import { differenceInDays, parseISO, startOfDay } from 'date-fns';
import { Person } from '../types';

export type DriverDocLevel = 'EM_DIA' | 'ATENCAO' | 'VENCIDA' | 'AUSENTE' | 'SEM_INFO';

export interface DriverDocStatus {
    level: DriverDocLevel;
    label: string;
    detail: string;
    daysRemaining: number | null;
}

export interface DriversSummary {
    totalPersonnel: number;
    totalDrivers: number;
    nonDrivers: number;
    cnhOkCount: number;
    cnhAlertCount: number;
    cnhExpiredCount: number;
    ccveAlertCount: number;
    ccveExpiredCount: number;
    motoDriversCount: number;
}

export function formatIsoToBr(iso?: string | null): string {
    if (!iso) return '';
    const match = String(iso).trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!match) return String(iso);
    return `${match[3]}/${match[2]}/${match[1]}`;
}

function evaluateDateDelta(dateStr?: string | null): number | null {
    if (!dateStr) return null;
    const parsed = parseISO(String(dateStr).trim());
    if (Number.isNaN(parsed.getTime())) return null;
    return differenceInDays(startOfDay(parsed), startOfDay(new Date()));
}

export function getCnhStatus(cnhValidity?: string | null): DriverDocStatus {
    const days = evaluateDateDelta(cnhValidity);
    if (days === null) {
        return {
            level: 'SEM_INFO',
            label: 'Sem validade',
            detail: 'Validade CNH não informada',
            daysRemaining: null,
        };
    }

    if (days < 0) {
        const absDays = Math.abs(days);
        return {
            level: 'VENCIDA',
            label: absDays === 1 ? 'Vencida há 1 dia' : `Vencida há ${absDays} dias`,
            detail: `Venceu em ${formatIsoToBr(cnhValidity)}`,
            daysRemaining: days,
        };
    }

    if (days <= 30) {
        return {
            level: 'ATENCAO',
            label: days === 0 ? 'Vence hoje' : `Vence em ${days} dia${days === 1 ? '' : 's'}`,
            detail: `Vence em ${formatIsoToBr(cnhValidity)}`,
            daysRemaining: days,
        };
    }

    return {
        level: 'EM_DIA',
        label: 'Em dia',
        detail: `Válida até ${formatIsoToBr(cnhValidity)}`,
        daysRemaining: days,
    };
}

export function getCcveStatus(
    ccveStatus?: string | null,
    ccveValidity?: string | null
): DriverDocStatus {
    const normStatus = (ccveStatus || '').trim().toUpperCase();

    if (normStatus === 'NAO_TEM') {
        return {
            level: 'AUSENTE',
            label: 'Não tem',
            detail: 'Sem curso CCVE cadastrado',
            daysRemaining: null,
        };
    }

    if (normStatus === 'DESCONHECIDO') {
        return {
            level: 'SEM_INFO',
            label: 'Não informado',
            detail: 'Situação do CCVE não informada',
            daysRemaining: null,
        };
    }

    const days = evaluateDateDelta(ccveValidity);
    if (days !== null) {
        if (days < 0) {
            const absDays = Math.abs(days);
            return {
                level: 'VENCIDA',
                label: absDays === 1 ? 'Vencido há 1 dia' : `Vencido há ${absDays} dias`,
                detail: `Venceu em ${formatIsoToBr(ccveValidity)}`,
                daysRemaining: days,
            };
        }
        if (days <= 30) {
            return {
                level: 'ATENCAO',
                label: days === 0 ? 'Vence hoje' : `Vence em ${days} dia${days === 1 ? '' : 's'}`,
                detail: `Vence em ${formatIsoToBr(ccveValidity)}`,
                daysRemaining: days,
            };
        }
        return {
            level: 'EM_DIA',
            label: 'Em dia',
            detail: `Válido até ${formatIsoToBr(ccveValidity)}`,
            daysRemaining: days,
        };
    }

    if (normStatus === 'VENCIDO') {
        return {
            level: 'VENCIDA',
            label: 'Vencido',
            detail: 'CCVE marcado como vencido',
            daysRemaining: null,
        };
    }

    return {
        level: 'SEM_INFO',
        label: 'Sem registro',
        detail: 'CCVE não cadastrado',
        daysRemaining: null,
    };
}

export function matchesCategoryFilter(
    category: string | null | undefined,
    filter: string
): boolean {
    if (!filter || filter === 'ALL') return true;
    const cat = (category || '').trim().toUpperCase();
    if (!cat) return false;

    if (filter === 'MOTO') return cat.includes('A');
    if (filter === 'CARRO') {
        return cat.includes('B') || cat.includes('C') || cat.includes('D') || cat.includes('E');
    }
    if (filter === 'PESADOS') {
        return cat.includes('C') || cat.includes('D') || cat.includes('E');
    }
    return cat === filter.trim().toUpperCase();
}

export function buildDriversSummary(personnel: Person[]): DriversSummary {
    let totalDrivers = 0;
    let nonDrivers = 0;
    let cnhOkCount = 0;
    let cnhAlertCount = 0;
    let cnhExpiredCount = 0;
    let ccveAlertCount = 0;
    let ccveExpiredCount = 0;
    let motoDriversCount = 0;

    for (const p of personnel) {
        const isDriver = p.is_driver === 1 || Boolean(p.is_driver);
        if (!isDriver) {
            nonDrivers++;
            continue;
        }
        totalDrivers++;

        const cat = (p.cnh_category || '').toUpperCase();
        if (cat.includes('A')) {
            motoDriversCount++;
        }

        const cnh = getCnhStatus(p.cnh_validity);
        if (cnh.level === 'EM_DIA') {
            cnhOkCount++;
        } else {
            cnhAlertCount++;
            if (cnh.level === 'VENCIDA') {
                cnhExpiredCount++;
            }
        }

        const ccve = getCcveStatus(p.ccve_status, p.ccve_validity);
        if (ccve.level === 'VENCIDA' || ccve.level === 'ATENCAO' || ccve.level === 'AUSENTE') {
            ccveAlertCount++;
            if (ccve.level === 'VENCIDA') {
                ccveExpiredCount++;
            }
        }
    }

    return {
        totalPersonnel: personnel.length,
        totalDrivers,
        nonDrivers,
        cnhOkCount,
        cnhAlertCount,
        cnhExpiredCount,
        ccveAlertCount,
        ccveExpiredCount,
        motoDriversCount,
    };
}
