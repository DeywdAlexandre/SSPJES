import {
    ConflictItem,
    DiariaScheduleDoc,
    DiariaType,
    MonthlyRoster,
    P1Absence,
    P1Vacation,
    Person,
    PjesVolunteerDoc,
    ScheduleBlock,
    ScheduleDoc,
    ShiftType,
    normalizeDriverRequirement,
} from '../types.js';
import { normalizeText } from './search.js';

export interface ParsedRosterData {
    ordinaryOperationalDays: Record<string, number[]>;
    ordinaryOfficeServices: Record<string, Record<number, { start: number; end: number; title: string }>>;
    ordinaryEntriesByPersonDay: Record<string, Array<{ type: string; title: string; shift_time: string }>>;
    personnelAssignments: Record<string, string[]>;
}

export function timeToMin(str: string | undefined): number {
    if (!str) return 0;
    const clean = str.toLowerCase().replace('h', ':');
    const [h, m] = clean.split(':').map(Number);
    return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
}

export function parseRosterForMonth(roster: MonthlyRoster | null): ParsedRosterData {
    const ordinaryOperationalDays: Record<string, number[]> = {};
    const ordinaryOfficeServices: Record<string, Record<number, { start: number; end: number; title: string }>> = {};
    const ordinaryEntriesByPersonDay: Record<string, Array<{ type: string; title: string; shift_time: string }>> = {};
    const personnelAssignments: Record<string, string[]> = {};

    if (!roster || !Array.isArray(roster.services)) {
        return {
            ordinaryOperationalDays,
            ordinaryOfficeServices,
            ordinaryEntriesByPersonDay,
            personnelAssignments,
        };
    }

    for (const service of roster.services) {
        const typePrefix =
            service.type === 'EXPEDIENTE'
                ? '[EXP]'
                : service.type === 'OFICIAIS'
                  ? '[OFIC]'
                  : '[OPER]';
        const titleWithType = `${typePrefix} ${service.title}`;

        let expStart = 420;
        let expEnd = 780;
        if (service.type === 'EXPEDIENTE' && service.shift_time) {
            const times = service.shift_time.match(/(\d{1,2}[h:]\d{2})/gi);
            if (times && times.length >= 2) {
                expStart = timeToMin(times[0]);
                expEnd = timeToMin(times[1]);
            }
        }

        for (const line of service.roster_lines || []) {
            const days = String(line.days || '')
                .split(',')
                .map((d) => Number(d.trim()))
                .filter((d) => Number.isInteger(d) && d >= 1 && d <= 31);

            for (const assign of line.assignments || []) {
                const pid = assign.personnel_id;
                if (!pid) continue;

                if (!personnelAssignments[pid]) personnelAssignments[pid] = [];
                if (!personnelAssignments[pid].includes(titleWithType)) {
                    personnelAssignments[pid].push(titleWithType);
                }

                for (const day of days) {
                    const key = `${pid}-${day}`;
                    if (!ordinaryEntriesByPersonDay[key]) ordinaryEntriesByPersonDay[key] = [];
                    ordinaryEntriesByPersonDay[key].push({
                        type: service.type,
                        title: service.title,
                        shift_time: service.shift_time || '',
                    });
                }

                if (service.type === 'OPERACIONAL' || service.type === 'OFICIAIS') {
                    const curr = ordinaryOperationalDays[pid] || [];
                    ordinaryOperationalDays[pid] = Array.from(new Set([...curr, ...days]));
                } else if (service.type === 'EXPEDIENTE') {
                    if (!ordinaryOfficeServices[pid]) ordinaryOfficeServices[pid] = {};
                    for (const day of days) {
                        ordinaryOfficeServices[pid][day] = {
                            start: expStart,
                            end: expEnd,
                            title: service.title,
                        };
                    }
                }
            }
        }
    }

    return {
        ordinaryOperationalDays,
        ordinaryOfficeServices,
        ordinaryEntriesByPersonDay,
        personnelAssignments,
    };
}

export function isCnhExpiredOn(cnhValidity: string | null | undefined, dateIso: string): boolean {
    if (!cnhValidity) return false;
    const clean = String(cnhValidity).trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return false;
    return clean < dateIso;
}

export function evaluateStatusObsRestriction(
    statusObs?: string | null
): { code: 'FERIAS' | 'AFASTAMENTO'; message: string } | null {
    const rawObs = String(statusObs || '').trim();
    const obsNorm = normalizeText(rawObs);
    if (!obsNorm || obsNorm === 'DISPONIVEL') return null;

    if (/\bINDISPONIVEL\b/.test(obsNorm) && /\bFERIAS\b/.test(obsNorm)) {
        return {
            code: 'FERIAS',
            message: `Indisponível por férias no Pecúlio (${rawObs}).`,
        };
    }

    if (
        /\b(INDISPONIVEL|LICENCA|LTS|PSIQUIATRIC[OA]|AFASTAMENTO|AFASTADO|DECISAO JUDICIAL|BAIXADO|AGREGADO|CEDIDO)\b/.test(
            obsNorm
        )
    ) {
        return {
            code: 'AFASTAMENTO',
            message: `Restrição/indisponibilidade no Pecúlio (${rawObs}).`,
        };
    }

    return null;
}

export interface EvaluateConflictsParams {
    person: Person;
    dateIso: string;
    category: 'PJES' | 'DIARIA';
    targetMode: ShiftType | DiariaType;
    shiftTypes: ShiftType[];
    diariaTypes: DiariaType[];
    pjesSchedules: ScheduleDoc[];
    diariaSchedules: DiariaScheduleDoc[];
    scheduleBlocks: ScheduleBlock[];
    vacations: P1Vacation[];
    absences: P1Absence[];
    roster: MonthlyRoster | null;
    volunteers: PjesVolunteerDoc[];
}

export function evaluateScheduleConflicts(params: EvaluateConflictsParams): {
    hasConflicts: boolean;
    conflicts: ConflictItem[];
    warnings: string[];
} {
    const {
        person,
        dateIso,
        category,
        targetMode,
        shiftTypes,
        diariaTypes,
        pjesSchedules,
        diariaSchedules,
        scheduleBlocks,
        vacations,
        absences,
        roster,
        volunteers,
    } = params;

    const conflicts: ConflictItem[] = [];
    const warnings: string[] = [];

    const [year, month, day] = dateIso.split('-').map(Number);

    // 1. Férias no mês
    const onVacationDoc = vacations.some(
        (v) => v.personnel_id === person.id && v.year === year && v.month === month
    );
    const statusNorm = normalizeText(person.current_status);
    if (onVacationDoc || statusNorm.includes('FERIAS')) {
        conflicts.push({
            code: 'FERIAS',
            message: `Policial consta em FÉRIAS em ${String(month).padStart(2, '0')}/${year}.`,
        });
    }

    // 2. Afastamentos (P1 Absences e current_status)
    const activeAbsence = absences.find((a) => {
        if (a.personnel_id !== person.id) return false;
        if (!a.start_date) return false;
        const afterStart = dateIso >= a.start_date;
        const beforeEnd = !a.end_date || dateIso <= a.end_date;
        return afterStart && beforeEnd;
    });
    if (activeAbsence) {
        conflicts.push({
            code: 'AFASTAMENTO',
            message: `Afastamento P1 ativo (${activeAbsence.type}: ${activeAbsence.start_date} até ${activeAbsence.end_date || 'indeterminado'}).`,
        });
    } else if (
        statusNorm &&
        statusNorm !== 'ATIVO' &&
        statusNorm !== 'APTO' &&
        statusNorm !== 'EXPEDIENTE' &&
        statusNorm !== 'OPERACIONAL' &&
        !statusNorm.includes('FERIAS')
    ) {
        const withinStatusWindow =
            (!person.status_start_date || dateIso >= person.status_start_date) &&
            (!person.status_end_date || dateIso <= person.status_end_date);
        if (withinStatusWindow) {
            conflicts.push({
                code: 'AFASTAMENTO',
                message: `Situação atual na P1 incompatível (${person.current_status}${person.status_obs ? ` — ${person.status_obs}` : ''}).`,
            });
        }
    }

    // 2b. Restrição explícita em status_obs (ex.: "INDISPONÍVEL, PORÉM LICENÇA TRAT. SAÚDE PRÓPRIA")
    const obsRestriction = evaluateStatusObsRestriction(person.status_obs);
    if (
        obsRestriction &&
        !conflicts.some((c) => c.code === obsRestriction.code)
    ) {
        conflicts.push({
            code: obsRestriction.code,
            message: obsRestriction.message,
        });
    }

    // 3. Bloqueio / Permuta ('X')
    const block = scheduleBlocks.find(
        (b) => b.personnel_id === person.id && b.date_iso === dateIso
    );
    if (block && block.reason !== 'PERMUTA_SAI') {
        conflicts.push({
            code: 'BLOQUEIO_PERMUTA',
            message: `Dia bloqueado na grade (${block.reason}${block.note ? `: ${block.note}` : ''}).`,
        });
    }

    // 4. Escala Ordinária (Operacional 24h ou Expediente com choque de horário)
    const parsedRoster = parseRosterForMonth(roster);
    const targetStartStr = targetMode.start_time || (category === 'PJES' ? '07:00' : '00:00');
    const targetEndStr = targetMode.end_time || (category === 'PJES' ? '19:00' : '23:59');
    const start = timeToMin(targetStartStr);
    let end = timeToMin(targetEndStr);
    if (end <= start) end += 1440;

    if (parsedRoster.ordinaryOperationalDays[person.id]?.includes(day)) {
        const entries = parsedRoster.ordinaryEntriesByPersonDay[`${person.id}-${day}`] || [];
        const titles = entries.map((e) => e.title).filter(Boolean).join(', ');
        conflicts.push({
            code: 'ORDINARIA_OPERACIONAL',
            message: `Escalado na Ordinária Operacional/Oficiais neste dia${titles ? ` (${titles})` : ''}.`,
        });
    }

    const office = parsedRoster.ordinaryOfficeServices[person.id]?.[day];
    if (office && !(end <= office.start || start >= office.end)) {
        conflicts.push({
            code: 'EXPEDIENTE_SOBREPOSICAO',
            message: `Conflito de horário com Expediente (${office.title}: ${Math.floor(office.start / 60)}h-${Math.floor(office.end / 60)}h).`,
        });
    }

    // 5. Duplicidade / Choque com PJES ou Diárias no mesmo dia
    const existingPjes = pjesSchedules.find(
        (s) => s.personnel === person.id && s.date_iso === dateIso
    );
    if (existingPjes) {
        if (category === 'PJES') {
            conflicts.push({
                code: 'DUPLICIDADE_PJES',
                message: `Policial já está escalado no PJES neste dia (${existingPjes.shift_code}).`,
            });
        } else {
            const otherSt = shiftTypes.find(
                (st) => st.abbreviation.toUpperCase() === existingPjes.shift_code.toUpperCase()
            );
            if (otherSt) {
                const oStart = timeToMin(otherSt.start_time);
                let oEnd = timeToMin(otherSt.end_time);
                if (oEnd <= oStart) oEnd += 1440;
                if (!(end <= oStart || start >= oEnd)) {
                    conflicts.push({
                        code: 'DUPLICIDADE_PJES',
                        message: `Sobreposição com PJES ${otherSt.abbreviation} (${otherSt.start_time}-${otherSt.end_time}).`,
                    });
                }
            }
        }
    }

    const existingDiaria = diariaSchedules.find(
        (d) => d.personnel === person.id && d.date_iso === dateIso
    );
    if (existingDiaria) {
        const otherDt = diariaTypes.find((dt) => dt.id === existingDiaria.diaria_type);
        if (category === 'DIARIA') {
            conflicts.push({
                code: 'DUPLICIDADE_DIARIA',
                message: `Policial já possui Diária/OPS neste dia (${otherDt?.abbreviation || existingDiaria.diaria_type}).`,
            });
        } else if (otherDt) {
            const dStart = timeToMin(otherDt.start_time || '00:00');
            let dEnd = timeToMin(otherDt.end_time || '23:59');
            if (dEnd <= dStart) dEnd += 1440;
            if (!(end <= dStart || start >= dEnd)) {
                conflicts.push({
                    code: 'DUPLICIDADE_DIARIA',
                    message: `Sobreposição com Diária ${otherDt.name} (${otherDt.start_time || '00:00'}-${otherDt.end_time || '23:59'}).`,
                });
            }
        }
    }

    // 6. Cota e Voluntariado no mês
    const vol = volunteers.find((v) => v.personnel === person.id);
    if (category === 'PJES') {
        const isVol = vol ? Boolean(vol.is_volunteer) : Boolean(person.is_volunteer);
        const quotaLimit = vol ? vol.quota_limit : person.quota_limit || 0;
        const used = pjesSchedules.filter((s) => s.personnel === person.id).length;
        const alreadyOnThisDay = Boolean(existingPjes);
        const projected = alreadyOnThisDay ? used : used + 1;

        if (!isVol) {
            conflicts.push({
                code: 'NAO_VOLUNTARIO',
                message: 'Policial não está marcado como voluntário ao PJES neste mês.',
            });
        } else if (quotaLimit > 0 && projected > quotaLimit) {
            conflicts.push({
                code: 'COTA_ESTOURADA',
                message: `Cota PJES excedida: já possui ${used}/${quotaLimit} cotas escaladas no mês.`,
            });
        }
    } else {
        const isVol = vol ? Boolean(vol.is_diaria_volunteer) : Boolean(person.is_diaria_volunteer);
        const quotaLimit = vol ? vol.diaria_quota_limit : person.diaria_quota_limit || 0;
        const used = diariaSchedules.filter((d) => d.personnel === person.id).length;
        const alreadyOnThisDay = Boolean(existingDiaria);
        const projected = alreadyOnThisDay ? used : used + 1;

        if (!isVol) {
            conflicts.push({
                code: 'NAO_VOLUNTARIO',
                message: 'Policial não está marcado como voluntário para Diárias/OPS neste mês.',
            });
        } else if (quotaLimit > 0 && projected > quotaLimit) {
            conflicts.push({
                code: 'COTA_ESTOURADA',
                message: `Cota de Diárias/OPS excedida: já possui ${used}/${quotaLimit} no mês.`,
            });
        }
    }

    // 7. Regra de Motorista / CNH
    const reqDriver = normalizeDriverRequirement(targetMode.requires_driver);
    const isDriver = person.is_driver === 1 || Boolean(person.is_driver);
    const cnhExpired = isCnhExpiredOn(person.cnh_validity, dateIso);

    if (reqDriver === 2) {
        if (!isDriver) {
            conflicts.push({
                code: 'EXIGE_MOTORISTA',
                message: `A modalidade "${targetMode.name}" exige que TODOS os integrantes sejam motoristas habilitados.`,
            });
        } else if (cnhExpired) {
            conflicts.push({
                code: 'CNH_VENCIDA',
                message: `CNH do motorista vencida em ${person.cnh_validity}.`,
            });
        }
    } else if (reqDriver === 1 && !isDriver) {
        warnings.push(
            `A modalidade "${targetMode.name}" exige pelo menos 1 motorista na guarnição e este policial não possui CNH ativa cadastrada.`
        );
    }

    return {
        hasConflicts: conflicts.length > 0,
        conflicts,
        warnings,
    };
}
