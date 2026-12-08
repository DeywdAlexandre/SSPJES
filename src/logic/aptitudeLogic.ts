import { endOfMonth, format, parseISO, startOfMonth } from 'date-fns';
import { P1Absence, P1Vacation, Person } from '../types';
import { resolvePersonReadiness } from './personnelStatus';

export interface MonthlyAptitudeResult {
    status: 'APTO' | 'RESTRICAO' | 'INAPTO';
    label: string;
    color: string;
}

/**
 * Avalia a aptidão mensal de um policial considerando Férias, Afastamentos P1 e observações do Pecúlio.
 */
export function evaluateMonthlyAptitude(
    person: Person,
    vacations: P1Vacation[],
    absences: P1Absence[],
    currentMonth: string
): MonthlyAptitudeResult {
    const [year, month] = currentMonth.split('-').map(Number);
    if (!year || !month) {
        return { status: 'APTO', label: 'APTO', color: 'text-success' };
    }

    const monthStart = startOfMonth(new Date(year, month - 1, 1));
    const monthEnd = endOfMonth(monthStart);

    // 1. Férias (Mês todo)
    const hasVacation = vacations.some(
        (v) => v.personnel_id === person.id && v.month === month && v.year === year
    );
    if (hasVacation) {
        return { status: 'INAPTO', label: 'FÉRIAS', color: 'text-danger' };
    }

    // 2. Afastamentos
    const relevantAbsences = absences.filter((a) => {
        if (a.personnel_id !== person.id) return false;
        const start = parseISO(a.start_date);
        const end = a.end_date ? parseISO(a.end_date) : new Date(2100, 0, 1);
        return start <= monthEnd && end >= monthStart;
    });

    if (relevantAbsences.length > 0) {
        const coversWholeMonth = relevantAbsences.some((a) => {
            const start = parseISO(a.start_date);
            const end = a.end_date ? parseISO(a.end_date) : new Date(2100, 0, 1);
            return start <= monthStart && end >= monthEnd;
        });

        if (coversWholeMonth) {
            return { status: 'INAPTO', label: 'AFASTADO', color: 'text-danger' };
        }

        const maxEnd = relevantAbsences.reduce((max, a) => {
            const end = a.end_date ? parseISO(a.end_date) : new Date(2100, 0, 1);
            return end > max ? end : max;
        }, new Date(0));

        const nextAvail = new Date(maxEnd);
        nextAvail.setDate(nextAvail.getDate() + 1);

        if (nextAvail > monthEnd) {
            return { status: 'INAPTO', label: 'AFASTADO', color: 'text-danger' };
        }

        return {
            status: 'RESTRICAO',
            label: `APTO APÓS ${format(nextAvail, 'dd/MM')}`,
            color: 'text-warning',
        };
    }

    const obsStatus = resolvePersonReadiness(person, [], [], currentMonth);
    if (obsStatus.category === 'FERIAS') {
        return { status: 'INAPTO', label: 'FÉRIAS (OBS)', color: 'text-danger' };
    }
    if (obsStatus.category === 'AFASTADO') {
        return { status: 'INAPTO', label: 'INDISPONÍVEL', color: 'text-danger' };
    }

    return { status: 'APTO', label: 'APTO', color: 'text-success' };
}
