import {
    DiariaType,
    DriverRequirement,
    MonthlyRoster,
    P1Absence,
    P1Vacation,
    Person,
    ScheduleBlock,
    ScheduleMap,
    ShiftType,
    TargetGroup,
    TargetGroupMode,
    getRankWeight,
    normalizeDriverRequirement,
    normalizeServiceTitle,
    normalizeTargetGroup,
    normalizeTargetGroupMode,
    normalizeTargetServiceTitles,
} from '../types';
import { checkShiftConflict } from './conflictService';
import { resolvePersonReadiness } from './personnelStatus';
import { getShiftWeight } from './quotaService';

export interface CentralModalityItem {
    key: string; // 'PJES:<id>' | 'DIARIA:<id>'
    kind: 'PJES' | 'DIARIA';
    id: string;
    name: string;
    abbreviation: string;
    start_time: string;
    end_time: string;
    color: string;
    target: number;
    driverMode: DriverRequirement;
    targetGroupMode: TargetGroupMode;
    targetGroup: TargetGroup;
    targetServiceTitles: string[];
    raw: ShiftType | DiariaType;
}

export interface MonthlyVolunteerRecord {
    id?: string;
    personnel_id: string;
    is_volunteer: boolean;
    quota_limit: number;
    is_diaria_volunteer: boolean;
    diaria_quota_limit: number;
}

export interface DayHealth {
    day: number;
    filled: number;
    needed: number;
    deficit: boolean;
    missingDriver: boolean;
}

export interface RosterGroupIndex {
    groupsByPerson: Map<string, Set<string>>;
    serviceTitlesByPerson: Map<string, Set<string>>;
}

export interface EligibilityResult {
    ok: boolean;
    reason: string;
    isPriorityMatch: boolean;
    isFirstDayOff: boolean;
}

/** Constrói a lista unificada de modalidades PJES e Diárias filtrada pelo escopo selecionado. */
export function buildCentralModalities(
    shiftTypes: ShiftType[],
    diariaTypes: DiariaType[],
    scope: 'AMBOS' | 'PJES' | 'DIARIAS'
): CentralModalityItem[] {
    const items: CentralModalityItem[] = [];

    if (scope === 'AMBOS' || scope === 'PJES') {
        for (const st of shiftTypes) {
            items.push({
                key: `PJES:${st.id}`,
                kind: 'PJES',
                id: st.id,
                name: st.name,
                abbreviation: st.abbreviation,
                start_time: st.start_time || '07:00',
                end_time: st.end_time || '19:00',
                color: st.color || '#3b82f6',
                target: Math.max(1, Number(st.personnel_count) || 1),
                driverMode: normalizeDriverRequirement(st.requires_driver),
                targetGroupMode: normalizeTargetGroupMode(st.target_group_mode),
                targetGroup: normalizeTargetGroup(st.target_group),
                targetServiceTitles: normalizeTargetServiceTitles(st.target_service_titles),
                raw: st,
            });
        }
    }

    if (scope === 'AMBOS' || scope === 'DIARIAS') {
        for (const dt of diariaTypes) {
            items.push({
                key: `DIARIA:${dt.id}`,
                kind: 'DIARIA',
                id: dt.id,
                name: dt.name,
                abbreviation: dt.abbreviation,
                start_time: dt.start_time || '00:00',
                end_time: dt.end_time || '23:59',
                color: dt.color || '#f59e0b',
                target: Math.max(1, Number(dt.personnel_count) || 1),
                driverMode: normalizeDriverRequirement(dt.requires_driver),
                targetGroupMode: normalizeTargetGroupMode(dt.target_group_mode),
                targetGroup: normalizeTargetGroup(dt.target_group),
                targetServiceTitles: normalizeTargetServiceTitles(dt.target_service_titles),
                raw: dt,
            });
        }
    }

    return items;
}

/** Verifica se uma modalidade opera em determinado dia do mês segundo specific_days ou days_mask. */
export function isModalityActiveOnDay(
    rawModality: Pick<ShiftType, 'specific_days' | 'days_mask'>,
    year: number,
    month: number,
    day: number
): boolean {
    if (rawModality.specific_days && rawModality.specific_days.trim().length > 0) {
        const specificDates = rawModality.specific_days
            .split(',')
            .map((s) => parseInt(s.trim(), 10))
            .filter((n) => !isNaN(n) && n > 0);
        return specificDates.includes(day);
    }

    const date = new Date(year, month - 1, day);
    const weekday = date.getDay();
    const maskStr = rawModality.days_mask;
    const mask =
        maskStr && maskStr.trim().length > 0
            ? maskStr.split(',').map((s) => parseInt(s.trim(), 10))
            : [0, 1, 2, 3, 4, 5, 6];
    return mask.includes(weekday);
}

/** Mapeia grupos (EXPEDIENTE/OPERACIONAL/OFICIAIS) e títulos de serviço ordinário por policial. */
export function buildRosterGroupIndex(
    activeRoster: MonthlyRoster | null | undefined,
    personnel: Person[],
    ordinaryOfficeServices: Record<string, Record<number, { start: number; end: number }>>,
    ordinaryOperationalDays: Record<string, number[]>
): RosterGroupIndex {
    const groupsByPerson = new Map<string, Set<string>>();
    const serviceTitlesByPerson = new Map<string, Set<string>>();

    const addGroup = (pid: string, grp: string) => {
        if (!groupsByPerson.has(pid)) groupsByPerson.set(pid, new Set());
        groupsByPerson.get(pid)!.add(grp);
    };

    if (activeRoster?.services) {
        for (const service of activeRoster.services) {
            const normTitle = normalizeServiceTitle(service.title);
            for (const line of service.roster_lines) {
                for (const assign of line.assignments) {
                    const pid = assign.personnel_id;
                    if (!pid) continue;
                    addGroup(pid, service.type);
                    if (normTitle) {
                        if (!serviceTitlesByPerson.has(pid)) {
                            serviceTitlesByPerson.set(pid, new Set());
                        }
                        serviceTitlesByPerson.get(pid)!.add(normTitle);
                    }
                }
            }
        }
    }

    for (const p of personnel) {
        if (Object.keys(ordinaryOfficeServices[p.id] || {}).length > 0) {
            addGroup(p.id, 'EXPEDIENTE');
        }
        if ((ordinaryOperationalDays[p.id]?.length || 0) > 0) {
            addGroup(p.id, 'OPERACIONAL');
        }
    }

    return { groupsByPerson, serviceTitlesByPerson };
}

function matchesModalityTarget(
    personId: string,
    modality: CentralModalityItem,
    groupIndex: RosterGroupIndex
): boolean {
    if (modality.targetGroupMode === 'NONE') return true;
    if (modality.targetGroup !== 'ALL') {
        if (!groupIndex.groupsByPerson.get(personId)?.has(modality.targetGroup)) {
            return false;
        }
    }
    if (modality.targetServiceTitles.length > 0) {
        const personTitles = groupIndex.serviceTitlesByPerson.get(personId);
        if (!personTitles || !modality.targetServiceTitles.some((t) => personTitles.has(t))) {
            return false;
        }
    }
    return true;
}

/** Soma as cotas PJES (com peso de 24h) e Diárias já lançadas no mês para um policial. */
export function getPersonMonthlyCounts(
    personId: string,
    schedules: ScheduleMap,
    diariaSchedules: Record<string, string>,
    shiftTypes: ShiftType[]
): { pjesUsed: number; diariaUsed: number } {
    const prefix = `${personId}-`;
    const shiftByAbbrev = new Map(shiftTypes.map((st) => [st.abbreviation, st]));

    let pjesUsed = 0;
    for (const [key, abbrev] of Object.entries(schedules)) {
        if (!key.startsWith(prefix) || !abbrev?.trim()) continue;
        const st = shiftByAbbrev.get(abbrev);
        pjesUsed += st ? getShiftWeight(st) : 1;
    }

    let diariaUsed = 0;
    for (const [key, typeId] of Object.entries(diariaSchedules)) {
        if (!key.startsWith(prefix) || !typeId) continue;
        diariaUsed += 1;
    }

    return { pjesUsed, diariaUsed };
}

/** Retorna os policiais já escalados em uma modalidade e dia específicos, ordenados por antiguidade. */
export function getAssignedPersonnelForModality(
    modality: CentralModalityItem,
    day: number,
    personnel: Person[],
    schedules: ScheduleMap,
    diariaSchedules: Record<string, string>
): Person[] {
    const map = modality.kind === 'DIARIA' ? diariaSchedules : schedules;
    const matchValue = modality.kind === 'DIARIA' ? modality.id : modality.abbreviation;

    return personnel
        .filter((p) => map[`${p.id}-${day}`] === matchValue)
        .sort((a, b) => {
            const weightDiff = getRankWeight(a.rank) - getRankWeight(b.rank);
            if (weightDiff !== 0) return weightDiff;
            return (a.war_name || '').localeCompare(b.war_name || '', 'pt-BR');
        });
}

function hasAbsenceOnDay(personId: string, absences: P1Absence[], dateIso: string): P1Absence | null {
    for (const a of absences) {
        if (a.personnel_id !== personId) continue;
        const start = String(a.start_date || '').trim().slice(0, 10);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(start)) continue;
        const end = a.end_date ? String(a.end_date).trim().slice(0, 10) : null;
        const validEnd = end && /^\d{4}-\d{2}-\d{2}$/.test(end) ? end : null;
        if (dateIso >= start && (validEnd === null || dateIso <= validEnd)) {
            return a;
        }
    }
    return null;
}

/** Avalia se um policial pode ser escalado manualmente em determinada modalidade e dia. */
export function evaluatePersonEligibility(params: {
    person: Person;
    modality: CentralModalityItem;
    day: number;
    currentMonth: string;
    volunteers: Record<string, MonthlyVolunteerRecord>;
    vacations: P1Vacation[];
    absences: P1Absence[];
    schedules: ScheduleMap;
    diariaSchedules: Record<string, string>;
    shiftTypes: ShiftType[];
    diariaTypes: DiariaType[];
    ordinaryOperationalDays: Record<string, number[]>;
    ordinaryOfficeServices: Record<string, Record<number, { start: number; end: number }>>;
    scheduleBlocks: Record<string, ScheduleBlock>;
    groupIndex: RosterGroupIndex;
    assignedInModality: Person[];
    allowOfficeConflict?: boolean;
}): EligibilityResult {
    const {
        person,
        modality,
        day,
        currentMonth,
        volunteers,
        vacations,
        absences,
        schedules,
        diariaSchedules,
        shiftTypes,
        diariaTypes,
        ordinaryOperationalDays,
        ordinaryOfficeServices,
        scheduleBlocks,
        groupIndex,
        assignedInModality,
        allowOfficeConflict,
    } = params;

    const isPriorityMatch =
        modality.targetGroupMode === 'PRIORITY' &&
        matchesModalityTarget(person.id, modality, groupIndex);

    const isFirstDayOff =
        day > 1 &&
        (Boolean(ordinaryOperationalDays[person.id]?.includes(day - 1)) ||
            Boolean(ordinaryOfficeServices[person.id]?.[day - 1]));

    const fail = (reason: string): EligibilityResult => ({
        ok: false,
        reason,
        isPriorityMatch,
        isFirstDayOff,
    });

    // 1. Prontidão mensal (Férias / INDISPONÍVEL)
    const readiness = resolvePersonReadiness(person, vacations, [], currentMonth);
    if (readiness.category === 'FERIAS') return fail('Em férias no mês');
    if (readiness.category === 'AFASTADO') return fail(readiness.type || 'Indisponível no efetivo');

    // 2. Afastamento específico no dia
    const dateIso = `${currentMonth}-${String(day).padStart(2, '0')}`;
    const absenceOnDay = hasAbsenceOnDay(person.id, absences, dateIso);
    if (absenceOnDay) return fail(`Afastado (${absenceOnDay.type})`);

    // 3. Voluntariado e saldo de cota no modo
    const vol = volunteers[person.id];
    const counts = getPersonMonthlyCounts(person.id, schedules, diariaSchedules, shiftTypes);
    if (modality.kind === 'PJES') {
        if (!vol?.is_volunteer) return fail('Não é voluntário PJES neste mês');
        const weight = getShiftWeight(modality.raw);
        if (counts.pjesUsed + weight > (vol.quota_limit || 0)) {
            return fail(`Cota PJES esgotada (${counts.pjesUsed}/${vol.quota_limit || 0})`);
        }
    } else {
        if (!vol?.is_diaria_volunteer) return fail('Não é voluntário de Diárias neste mês');
        if (counts.diariaUsed + 1 > (vol.diaria_quota_limit || 0)) {
            return fail(`Cota Diária esgotada (${counts.diariaUsed}/${vol.diaria_quota_limit || 0})`);
        }
    }

    // 4. Ordinária 24h, Bloqueio X e Conflitos de horário
    const key = `${person.id}-${day}`;
    const existingPjes = schedules[key];
    const existingDiaria = diariaSchedules[key];

    if (modality.kind === 'PJES' && existingPjes === modality.abbreviation) {
        return fail('Já escalado nesta modalidade');
    }
    if (modality.kind === 'DIARIA' && existingDiaria === modality.id) {
        return fail('Já escalado nesta diária');
    }

    const conflict = checkShiftConflict(
        person.id,
        day,
        modality.start_time,
        modality.end_time,
        schedules,
        diariaSchedules,
        shiftTypes,
        diariaTypes,
        ordinaryOperationalDays,
        ordinaryOfficeServices,
        scheduleBlocks,
        { allowOfficeConflict }
    );
    if (conflict.hasConflict) {
        return fail(conflict.reason);
    }

    // 5. Capacidade da modalidade no dia
    const remainingSlots = modality.target - assignedInModality.length;
    if (remainingSlots <= 0) {
        return fail('Modalidade completa neste dia');
    }

    // 6. Exigência de motorista
    if (modality.driverMode === 2 && person.is_driver !== 1) {
        return fail('Exige todos motoristas (CNH)');
    }
    if (modality.driverMode === 1) {
        const hasDriver = assignedInModality.some((a) => a.is_driver === 1);
        if (!hasDriver && remainingSlots === 1 && person.is_driver !== 1) {
            return fail('Última vaga exige motorista (CNH)');
        }
    }

    // 7. Exclusividade de grupo/serviço da escala ordinária
    if (modality.targetGroupMode === 'EXCLUSIVE' && !matchesModalityTarget(person.id, modality, groupIndex)) {
        return fail('Exclusivo de outro grupo/serviço');
    }

    return { ok: true, reason: '', isPriorityMatch, isFirstDayOff };
}

/** Calcula a saúde de preenchimento e pendência de motorista de um dia do mês. */
export function computeDayHealth(
    day: number,
    year: number,
    month: number,
    modalities: CentralModalityItem[],
    personnel: Person[],
    schedules: ScheduleMap,
    diariaSchedules: Record<string, string>
): DayHealth {
    let filled = 0;
    let needed = 0;
    let deficit = false;
    let missingDriver = false;

    for (const mod of modalities) {
        if (!isModalityActiveOnDay(mod.raw, year, month, day)) continue;
        const assigned = getAssignedPersonnelForModality(mod, day, personnel, schedules, diariaSchedules);
        filled += assigned.length;
        needed += mod.target;

        if (assigned.length < mod.target) {
            deficit = true;
        }
        if (mod.driverMode === 2 && assigned.some((p) => p.is_driver !== 1)) {
            missingDriver = true;
        } else if (mod.driverMode === 1 && assigned.length > 0 && !assigned.some((p) => p.is_driver === 1)) {
            missingDriver = true;
        }
    }

    return { day, filled, needed, deficit, missingDriver };
}
