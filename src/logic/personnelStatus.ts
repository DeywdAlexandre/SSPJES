import { endOfMonth, parseISO, startOfDay } from 'date-fns';
import type { P1Absence, P1Vacation, Person } from '../types';

export type ReadinessCategory = 'ATIVO' | 'FERIAS' | 'AFASTADO';

export interface PersonReadinessStatus {
    type: string;
    category: ReadinessCategory;
    badgeClass: string;
    obsText?: string;
    details?: P1Absence;
}

/**
 * Resolve a situação de prontidão de um policial em um mês de referência (YYYY-MM),
 * considerando férias (P1), afastamentos vigentes (P1) e observações importadas no Pecúlio.
 */
export function resolvePersonReadiness(
    person: Person,
    vacations: P1Vacation[],
    absences: P1Absence[],
    currentMonth: string
): PersonReadinessStatus {
    const [year, month] = currentMonth.split('-').map(Number);

    const hasVacation = vacations.some(
        (v) => v.personnel_id === person.id && v.month === month && v.year === year
    );
    if (hasVacation) {
        return {
            type: 'FÉRIAS',
            category: 'FERIAS',
            badgeClass: 'bg-amber-500/15 text-amber-500 border-amber-500/25',
        };
    }

    const firstDayOfMonth = parseISO(`${currentMonth}-01`);
    const monthStart = startOfDay(firstDayOfMonth);
    const monthEnd = endOfMonth(firstDayOfMonth);

    const activeAbsence = absences.find((a) => {
        if (a.personnel_id !== person.id) return false;
        const start = parseISO(a.start_date);
        const end = a.end_date ? parseISO(a.end_date) : null;
        return (
            start.getTime() <= monthEnd.getTime() &&
            (end ? end.getTime() >= monthStart.getTime() : true)
        );
    });

    if (activeAbsence) {
        return {
            type: activeAbsence.type,
            category: 'AFASTADO',
            badgeClass: 'bg-rose-500/15 text-rose-500 border-rose-500/25',
            details: activeAbsence,
        };
    }

    const rawObs = (person.status_obs || '').trim();
    const normalizedObs = rawObs
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toUpperCase();

    if (normalizedObs.includes('INDISPONIVEL') && normalizedObs.includes('FERIAS')) {
        return {
            type: 'FÉRIAS',
            category: 'FERIAS',
            badgeClass: 'bg-amber-500/15 text-amber-500 border-amber-500/25',
            obsText: rawObs,
        };
    }

    if (normalizedObs.includes('INDISPONIVEL')) {
        return {
            type: 'INDISPONÍVEL',
            category: 'AFASTADO',
            badgeClass: 'bg-rose-500/15 text-rose-500 border-rose-500/25',
            obsText: rawObs,
        };
    }

    const hasRestrictionObs = normalizedObs.length > 0 && normalizedObs !== 'DISPONIVEL';

    return {
        type: 'ATIVO',
        category: 'ATIVO',
        badgeClass: 'bg-emerald-500/15 text-emerald-500 border-emerald-500/25',
        obsText: hasRestrictionObs ? rawObs : undefined,
    };
}
