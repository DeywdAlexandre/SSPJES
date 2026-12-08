import {
    Person,
    ShiftType,
    ScheduleMap,
    DiariaType,
    RobotWeights,
    SchedulingRules,
    P1Vacation,
    P1Absence,
    MonthlyRoster,
    ScheduleBlock,
    normalizeDriverRequirement,
    normalizeServiceTitle,
    normalizeTargetGroup,
    normalizeTargetGroupMode,
    normalizeTargetServiceTitles,
} from "../types";
import { checkShiftConflict } from "./conflictService";

const DEFAULT_WEIGHTS: RobotWeights = {
    general_leveling: -100,
    quota_hunger: 10,
    day_off_first: 500,
    day_off_second: 500,
    spacing_penalty: -1000,
    consecutive_bonus: 300,
    driver_required: 1000,
    driver_preservation: -500,
    location_match: 1500,
    proximity_match: 2500,
    night_shift_penalty: -500,
};

// Tipos Internos do Algoritmo
interface ShiftTarget {
    day: number;
    shiftTypeId: number;
    requiredCount: number;
    requiresDriver: boolean;
    currentFilled: number;
    hasDriver: boolean;
}

interface CandidateScore {
    personId: string;
    score: number;
    reasons: string[];
}


export const runPjesGenerator = async (
    currentMonth: string,
    personnel: Person[],
    volunteers: Record<string, { is_volunteer: number, quota_limit: number, is_diaria_volunteer?: number, diaria_quota_limit?: number }>,
    shiftTypes: ShiftType[],
    selectedModes: (ShiftType | DiariaType)[],
    schedules: ScheduleMap,
    rules: SchedulingRules,
    ordinaryOfficeServices: Record<string, Record<number, { start: number, end: number }>>,
    ordinaryOperationalDays: Record<string, number[]>,
    diariaSchedules: Record<string, string> = {},
    diariaTypes: DiariaType[] = [],
    personnelAssignments: Record<string, string> = {},
    generatorMode: 'PJES' | 'DIARIAS' = 'PJES',
    vacations: P1Vacation[] = [],
    absences: P1Absence[] = [],
    activeRoster: MonthlyRoster | null = null,
    scheduleBlocks: Record<string, ScheduleBlock> = {}
): Promise<{ schedule: ScheduleMap, stats: { unfilled: number, details: string[], diagnostics: string[] } }> => {
    const weights = rules.weights || DEFAULT_WEIGHTS;

    const [year, month] = currentMonth.split('-').map(Number);
    const daysInMonth = new Date(year, month, 0).getDate();

    // O resultado será um ScheduleMap (PJES) ou um Record<string, number> (Diárias)
    // Para simplificar a unificação, o gerador retorna um ScheduleMap de strings. No caso de DIARIAS, a string é o ID do tipo.
    const resultSchedules: ScheduleMap = generatorMode === 'PJES' ? { ...schedules } : { ...diariaSchedules as any };

    const stats = { unfilled: 0, details: [] as string[], diagnostics: [] as string[] };

    const STOPWORDS = new Set([
        'PARA', 'COMO', 'COM', 'FORUM', 'EXTRA', 'MINISTERIO',
        'PUBLICO', 'POLICIA', 'EXP', 'OPER', 'OFIC'
    ]);

    // Helper para extrair palavras-chave normalizadas (sem acentos, hífen ou colchetes)
    const getKeywords = (str: string) => {
        if (!str) return [];
        return str
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toUpperCase()
            .replace(/[^A-Z0-9]+/g, ' ')
            .split(' ')
            .filter(w => w.length > 3 && !STOPWORDS.has(w));
    };

    const modalityKeywords = selectedModes.reduce((acc, st) => {
        acc[st.id.toString()] = getKeywords(st.name);
        return acc;
    }, {} as Record<string, string[]>);

    const allSelectedKeywords = Array.from(
        new Set(Object.values(modalityKeywords).flat())
    );

    const extractIsoDate = (raw?: string | null): string | null => {
        if (!raw) return null;
        const trimmed = String(raw).trim().slice(0, 10);
        return /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : null;
    };

    const blockedMonthReasonByPerson: Record<string, string> = {};
    const absencesByPerson: Record<string, Array<{ start: string; end: string | null; type: string }>> = {};

    for (const a of absences) {
        const start = extractIsoDate(a.start_date);
        if (!start) continue;
        const end = extractIsoDate(a.end_date);
        if (!absencesByPerson[a.personnel_id]) absencesByPerson[a.personnel_id] = [];
        absencesByPerson[a.personnel_id].push({ start, end, type: a.type });
    }

    for (const p of personnel) {
        const hasVacation = vacations.some(
            v => v.personnel_id === p.id && v.month === month && v.year === year
        );
        if (hasVacation) {
            blockedMonthReasonByPerson[p.id] = 'Férias no mês';
            continue;
        }
        const obsNorm = (p.status_obs || '')
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toUpperCase();
        if (obsNorm.includes('INDISPONIVEL')) {
            blockedMonthReasonByPerson[p.id] = obsNorm.includes('FERIAS')
                ? 'Férias (observação do efetivo)'
                : 'Marcado como INDISPONÍVEL no efetivo';
        }
    }

    // Helper de Conversão de Hora
    const timeToMin = (str: string) => {
        if (!str) return 0;
        const clean = str.toLowerCase().replace('h', ':');
        const [h, m] = clean.split(':').map(Number);
        return (h * 60) + (m || 0);
    };

    // Helper: É turno da noite/cansativo?
    const isNightShift = (startTime: string) => {
        const min = timeToMin(startTime);
        return min >= 1080; // 18:00
    };

    // Helper de Peso da Cota (8/12h = 1 cota, 24h = 2 cotas)
    const getShiftWeight = (st?: ShiftType | DiariaType) => {
        if (!st) return 1;
        // Diárias sempre pesam 1 por enquanto na contagem separada
        if (generatorMode === 'DIARIAS') return 1;

        const start = timeToMin((st as ShiftType).start_time);
        const end = timeToMin((st as ShiftType).end_time);
        let durationMin = 0;
        if (end <= start) {
            durationMin = (1440 - start) + end; // Virada do dia
        } else {
            durationMin = end - start;
        }
        return durationMin > 1320 ? 2 : 1;
    };

    const personShiftCounts: Record<string, number> = {};
    const personNightShiftCounts: Record<string, number> = {};

    personnel.forEach(p => {
        personShiftCounts[p.id] = 0;
        personNightShiftCounts[p.id] = 0;
    });

    const extractPersonId = (key: string) => {
        const lastDash = key.lastIndexOf('-');
        return lastDash > 0 ? key.slice(0, lastDash) : key;
    };

    // Se estivermos em modo PJES, contamos escalas PJES já existentes
    if (generatorMode === 'PJES') {
        const shiftTypeMap = new Map<string, ShiftType>();
        shiftTypes.forEach(st => shiftTypeMap.set(st.abbreviation, st));

        for (const [key, abbrev] of Object.entries(schedules)) {
            if (!abbrev) continue;
            const pId = extractPersonId(key);
            const stFound = shiftTypeMap.get(abbrev);
            if (personShiftCounts[pId] !== undefined) {
                personShiftCounts[pId] += getShiftWeight(stFound);
            }
            if (stFound && isNightShift(stFound.start_time)) {
                if (personNightShiftCounts[pId] !== undefined) personNightShiftCounts[pId]++;
            }
        }
    } else {
        // Se estivermos em modo DIARIAS, contamos diárias já existentes
        for (const [key, typeId] of Object.entries(diariaSchedules)) {
            if (!typeId) continue;
            const pId = extractPersonId(key);
            if (personShiftCounts[pId] !== undefined) {
                personShiftCounts[pId] += 1; // Diária sempre 1
            }
        }
    }

    interface VolDiag {
        blockedMonthReason?: string;
        absenceDays: number;
        manualBlockedDays: number;
        groupBlockedDays: number;
        conflictDays: number;
        sampleConflictReason?: string;
        driverBlockedDays: number;
        eligibleDays: number;
        bestLossGap: number | null;
        hadLocationMatch: boolean;
    }

    // Mapeia grupos (EXPEDIENTE / OPERACIONAL / OFICIAIS) e títulos de serviços da escala ordinária
    const personGroupsMap = new Map<string, Set<string>>();
    const personServiceTitlesMap = new Map<string, Set<string>>();

    const addGroup = (pid: string, grp: string) => {
        if (!personGroupsMap.has(pid)) personGroupsMap.set(pid, new Set());
        personGroupsMap.get(pid)!.add(grp);
    };

    if (activeRoster) {
        for (const service of activeRoster.services) {
            const normTitle = normalizeServiceTitle(service.title);
            for (const line of service.roster_lines) {
                for (const assign of line.assignments) {
                    const pid = assign.personnel_id;
                    if (!pid) continue;
                    addGroup(pid, service.type);
                    if (normTitle) {
                        if (!personServiceTitlesMap.has(pid)) personServiceTitlesMap.set(pid, new Set());
                        personServiceTitlesMap.get(pid)!.add(normTitle);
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

    const matchesModalityTarget = (personId: string, modality: ShiftType | DiariaType): boolean => {
        const mode = normalizeTargetGroupMode(modality.target_group_mode);
        if (mode === 'NONE') return true;
        const group = normalizeTargetGroup(modality.target_group);
        if (group !== 'ALL') {
            if (!personGroupsMap.get(personId)?.has(group)) return false;
        }
        const titles = normalizeTargetServiceTitles(modality.target_service_titles);
        if (titles.length > 0) {
            const pTitles = personServiceTitlesMap.get(personId);
            if (!pTitles || !titles.some((t) => pTitles.has(t))) return false;
        }
        return true;
    };

    const diagMap: Record<string, VolDiag> = {};
    for (const p of personnel) {
        const vol = volunteers[p.id];
        if (!vol) continue;
        const isVolInMode = generatorMode === 'PJES' ? !!vol.is_volunteer : !!(vol as any).is_diaria_volunteer;
        const myLimit = generatorMode === 'DIARIAS' ? Number((vol as any).diaria_quota_limit || 0) : Number(vol.quota_limit || 0);
        if (!isVolInMode || myLimit <= 0) continue;

        diagMap[p.id] = {
            blockedMonthReason: blockedMonthReasonByPerson[p.id],
            absenceDays: 0,
            manualBlockedDays: 0,
            groupBlockedDays: 0,
            conflictDays: 0,
            driverBlockedDays: 0,
            eligibleDays: 0,
            bestLossGap: null,
            hadLocationMatch: false,
        };
    }

    const seenDiagSlot = new Set<string>();

    for (let day = 1; day <= daysInMonth; day++) {
        const date = new Date(year, month - 1, day);
        const weekday = date.getDay();
        const dateIso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

        for (const modality of selectedModes) {
            // Regras de dias (máscara ou específicos)
            if (modality.specific_days && modality.specific_days.length > 0) {
                const specificDates = modality.specific_days.split(',').map(Number);
                if (!specificDates.includes(day)) continue;
            } else {
                const mask = modality.days_mask ? modality.days_mask.split(',').map(Number) : [0, 1, 2, 3, 4, 5, 6];
                if (!mask.includes(weekday)) continue;
            }

            const targetCount = (modality as any).personnel_count || 1;
            const driverMode = normalizeDriverRequirement((modality as any).requires_driver);
            const targetGroupMode = normalizeTargetGroupMode(modality.target_group_mode);

            let currentFilled = 0;
            let hasDriver = false;

            personnel.forEach(p => {
                const key = `${p.id}-${day}`;
                if (generatorMode === 'PJES') {
                    if (resultSchedules[key] === (modality as ShiftType).abbreviation) {
                        currentFilled++;
                        if (p.is_driver === 1) hasDriver = true;
                    }
                } else {
                    if (resultSchedules[key] === modality.id.toString()) {
                        currentFilled++;
                        if (p.is_driver === 1) hasDriver = true;
                    }
                }
            });

            if (currentFilled >= targetCount) continue;

            let slotsToFill = targetCount - currentFilled;

            while (slotsToFill > 0) {
                let candidates: Person[] = [];
                let attemptType: 'strict' | 'relaxed' = 'strict';

                const findCandidates = (isStrict: boolean) => {
                    const list: Person[] = [];
                    for (const p of personnel) {
                        const vol = volunteers[p.id];
                        if (!vol) continue;

                        // Isolação de Voluntariado
                        if (generatorMode === 'PJES' && !vol.is_volunteer) continue;
                        if (generatorMode === 'DIARIAS' && !(vol as any).is_diaria_volunteer) continue;

                        const myLimit = generatorMode === 'DIARIAS' ? (vol as any).diaria_quota_limit : vol.quota_limit;
                        const weight = getShiftWeight(modality);
                        if (personShiftCounts[p.id] + weight > myLimit) continue;

                        const diag = diagMap[p.id];
                        const diagKey = `${p.id}-${day}-${modality.id}`;
                        const shouldTrack = isStrict && diag && !seenDiagSlot.has(diagKey);
                        if (shouldTrack) seenDiagSlot.add(diagKey);

                        if (blockedMonthReasonByPerson[p.id]) continue;

                        // Verifica afastamento exatamente no dia da escala (suporta afastamento parcial no mês)
                        const hasAbsenceOnDay = absencesByPerson[p.id]?.some(
                            a => dateIso >= a.start && (a.end === null || dateIso <= a.end)
                        );
                        if (hasAbsenceOnDay) {
                            if (shouldTrack) diag.absenceDays++;
                            continue;
                        }

                        const key = `${p.id}-${day}`;
                        // Bloqueio manual explícito ('X' / futura permuta)
                        const manualBlock = scheduleBlocks[key];
                        if (manualBlock && manualBlock.reason !== 'PERMUTA_SAI') {
                            if (shouldTrack) diag.manualBlockedDays++;
                            continue;
                        }

                        // Restrição exclusiva por grupo/serviço da escala ordinária
                        if (targetGroupMode === 'EXCLUSIVE' && !matchesModalityTarget(p.id, modality)) {
                            if (shouldTrack) diag.groupBlockedDays++;
                            continue;
                        }

                        // No modo PJES, não escala onde já tem PJES. No modo DIARIAS, não escala onde já tem DIARIA.
                        if (resultSchedules[key]) continue;

                        // Checagem de Conflitos Cross-Mode (Importante!)
                        const currentPjesSchedules = generatorMode === 'PJES' ? resultSchedules : schedules;
                        const currentDiariaSchedules = generatorMode === 'DIARIAS' ? (resultSchedules as any) : diariaSchedules;

                        const conflict = checkShiftConflict(
                            p.id, day,
                            (modality as any).start_time || "08:00",
                            (modality as any).end_time || "18:00",
                            currentPjesSchedules,
                            currentDiariaSchedules,
                            shiftTypes,
                            diariaTypes,
                            ordinaryOperationalDays,
                            ordinaryOfficeServices,
                            scheduleBlocks
                        );
                        if (conflict.hasConflict) {
                            if (shouldTrack) {
                                diag.conflictDays++;
                                if (!diag.sampleConflictReason) diag.sampleConflictReason = conflict.reason;
                            }
                            continue;
                        }

                        if (isStrict) {
                            // Espaçamento Inteligente
                            if (rules.spacing_rule === 'distribute' && resultSchedules[`${p.id}-${day - 1}`]) continue;

                            if (rules.spacing_rule === 'consecutive') {
                                let consecutiveCount = 0;
                                let checkDay = day - 1;
                                while (checkDay > 0 && resultSchedules[`${p.id}-${checkDay}`]) {
                                    consecutiveCount++;
                                    checkDay--;
                                }
                                if (consecutiveCount >= rules.consecutive_max) continue;
                            }
                        }

                        if (driverMode === 2 && p.is_driver !== 1) {
                            if (shouldTrack) diag.driverBlockedDays++;
                            continue;
                        }
                        const needsDriverNow = driverMode === 1 && !hasDriver;
                        if (slotsToFill === 1 && needsDriverNow && p.is_driver !== 1) {
                            if (shouldTrack) diag.driverBlockedDays++;
                            continue;
                        }

                        if (shouldTrack) diag.eligibleDays++;
                        list.push(p);
                    }
                    return list;
                };

                candidates = findCandidates(true);

                if (candidates.length === 0) {
                    candidates = findCandidates(false);
                    if (candidates.length > 0) {
                        attemptType = 'relaxed';
                        for (const c of candidates) {
                            const diag = diagMap[c.id];
                            if (diag && diag.eligibleDays === 0) diag.eligibleDays++;
                        }
                    }
                }

                if (candidates.length === 0) {
                    const needsDriverOnly = driverMode === 2 || (driverMode === 1 && !hasDriver && slotsToFill === 1);
                    const reason = needsDriverOnly
                        ? "Falta de motoristas voluntários disponíveis"
                        : "Falta de voluntários disponíveis";
                    stats.unfilled++;
                    stats.details.push(`Dia ${day} - ${modality.name}: ${reason} (Vaga ${targetCount - slotsToFill + 1}/${targetCount})`);
                    break;
                }

                // Prioridade absoluta ao efetivo orgânico da 9ª CIPM:
                // só escala policial externo se não houver nenhum PM da casa elegível para a vaga.
                const organicCandidates = candidates.filter((c) => !c.is_external);
                const candidatePool = organicCandidates.length > 0 ? organicCandidates : candidates;

                let bestCandidate: Person | null = null;
                let bestScore = -Infinity;
                const candidateScores: Array<{ id: string; score: number; hasCityMatch: boolean }> = [];

                for (const cand of candidatePool) {
                    let score = 0;

                    // H1: Nivelamento Geral
                    const myScales = personShiftCounts[cand.id];
                    score += (myScales * weights.general_leveling);

                    // H1.1: Bônus de "Fome de Cota"
                    const myLimit = generatorMode === 'DIARIAS' ? (volunteers[cand.id] as any).diaria_quota_limit : volunteers[cand.id].quota_limit;
                    const remainingQuota = myLimit - myScales;
                    score += (remainingQuota * weights.quota_hunger);

                    // H2: Prioridade de Folga (P1)
                    if (attemptType === 'strict') {
                        const workedYesterdayOper = ordinaryOperationalDays[cand.id]?.includes(day - 1);
                        const workedYesterdayOffice = ordinaryOfficeServices[cand.id]?.[day - 1];

                        if (workedYesterdayOper || workedYesterdayOffice) {
                            if (rules.day_off_priority === 'first') score += weights.day_off_first;
                            if (rules.day_off_priority === 'second') score -= (weights.day_off_second * 0.4); // Penalidade proporcional
                        } else {
                            const workedBeforeYesterday = ordinaryOperationalDays[cand.id]?.includes(day - 2) || ordinaryOfficeServices[cand.id]?.[day - 2];
                            if (workedBeforeYesterday && rules.day_off_priority === 'second') score += weights.day_off_second;
                        }

                        if (rules.spacing_rule === 'consecutive' && resultSchedules[`${cand.id}-${day - 1}`]) {
                            score += weights.consecutive_bonus;
                        }
                    } else {
                        if (resultSchedules[`${cand.id}-${day - 1}`]) score += weights.spacing_penalty;
                    }

                    // H2.1: Nivelamento de Noturnos (PESO ALTO)
                    const myNightShifts = personNightShiftCounts[cand.id] || 0;
                    score += (myNightShifts * weights.night_shift_penalty);

                    // H3: Motorista (Desempate / Equilíbrio)
                    if (cand.is_driver === 1) {
                        if (driverMode === 1 && !hasDriver) {
                            score += weights.driver_required;
                        } else if (driverMode !== 2 && rules.force_driver_balance) {
                            score += weights.driver_preservation;
                        } else if (driverMode === 0) {
                            score += 10;
                        }
                    }

                    // H5: Proximidade Diária/PJES
                    if (rules.diaria_pjes_proximity && rules.diaria_pjes_proximity !== 'none') {
                        const hasPjesThisDay = generatorMode === 'PJES' ? !!resultSchedules[`${cand.id}-${day}`] : !!schedules[`${cand.id}-${day}`];
                        const hasDiariaThisDay = generatorMode === 'DIARIAS' ? !!resultSchedules[`${cand.id}-${day}`] : !!diariaSchedules[`${cand.id}-${day}`];

                        const hasOtherService = generatorMode === 'PJES' ? hasDiariaThisDay : hasPjesThisDay;

                        if (hasOtherService) {
                            if (rules.diaria_pjes_proximity === 'stick') score += weights.proximity_match;
                            if (rules.diaria_pjes_proximity === 'avoid') score -= weights.proximity_match;
                        }
                    }

                    // H4: Prioridade de Localidade (Cidade) - PESO MUITO ALTO
                    const myUnit = personnelAssignments[cand.id] || "";
                    let hasCityMatch = false;
                    if (myUnit) {
                        const myKeywords = getKeywords(myUnit);
                        const keywordsList = modalityKeywords[modality.id.toString()] || [];
                        hasCityMatch = myKeywords.some(kw => keywordsList.includes(kw));
                        if (hasCityMatch) score += weights.location_match;
                    }

                    // H6: Prioridade de Grupo / Serviço da Escala Ordinária
                    if (targetGroupMode === 'PRIORITY' && matchesModalityTarget(cand.id, modality)) {
                        score += 2000;
                    }

                    candidateScores.push({ id: cand.id, score, hasCityMatch });

                    if (score > bestScore) {
                        bestScore = score;
                        bestCandidate = cand;
                    }
                }

                if (bestCandidate) {
                    for (const cs of candidateScores) {
                        if (cs.id === bestCandidate.id) continue;
                        const diag = diagMap[cs.id];
                        if (!diag) continue;
                        if (cs.hasCityMatch) diag.hadLocationMatch = true;
                        const gap = bestScore - cs.score;
                        if (diag.bestLossGap === null || gap < diag.bestLossGap) {
                            diag.bestLossGap = gap;
                        }
                    }

                    const key = `${bestCandidate.id}-${day}`;
                    if (generatorMode === 'PJES') {
                        resultSchedules[key] = (modality as ShiftType).abbreviation;
                    } else {
                        resultSchedules[key] = modality.id.toString();
                    }

                    personShiftCounts[bestCandidate.id] += getShiftWeight(modality);

                    // Contabilizar noturno se for o caso
                    if (generatorMode === 'PJES' && isNightShift((modality as ShiftType).start_time)) {
                        personNightShiftCounts[bestCandidate.id]++;
                    }

                    if (bestCandidate.is_driver === 1) hasDriver = true;
                    currentFilled++;
                    slotsToFill--;
                }
            }
        }
    }

    // Diagnóstico explicativo para voluntários habilitados com cota > 0 que terminaram zerados
    const keywordsPreview = allSelectedKeywords.length > 0 ? allSelectedKeywords.join(', ') : 'nenhuma palavra-chave';
    for (const p of personnel) {
        const diag = diagMap[p.id];
        if (!diag || personShiftCounts[p.id] > 0) continue;

        if (diag.blockedMonthReason) {
            stats.diagnostics.push(`⚠️ ${p.rank} ${p.war_name}: bloqueado o mês inteiro (${diag.blockedMonthReason}).`);
        } else if (diag.eligibleDays === 0) {
            const reasons: string[] = [];
            if (diag.absenceDays > 0) reasons.push(`${diag.absenceDays} oportunidade(s) em afastamento`);
            if (diag.manualBlockedDays > 0) reasons.push(`${diag.manualBlockedDays} dia(s) com bloqueio manual (X)`);
            if (diag.groupBlockedDays > 0) reasons.push(`${diag.groupBlockedDays} vaga(s) restrita(s) por grupo/serviço exclusivo`);
            if (diag.conflictDays > 0) {
                reasons.push(
                    `${diag.conflictDays} conflito(s) de horário` +
                    (diag.sampleConflictReason ? ` (ex: ${diag.sampleConflictReason})` : '')
                );
            }
            if (diag.driverBlockedDays > 0) reasons.push(`${diag.driverBlockedDays} vaga(s) restrita(s) a motorista`);
            const summary = reasons.length > 0 ? reasons.join('; ') : 'sem vagas compatíveis nos dias ativos';
            stats.diagnostics.push(`⚠️ ${p.rank} ${p.war_name}: 0 dias elegíveis (${summary}).`);
        } else {
            const myUnit = (personnelAssignments[p.id] || '').trim();
            const locationNote = diag.hadLocationMatch
                ? 'com casamento de localidade'
                : `sem casamento de localidade com ${keywordsPreview}`;
            const gapNote = diag.bestLossGap !== null ? `; menor diferença: ${Math.round(diag.bestLossGap)} pts` : '';
            stats.diagnostics.push(
                `⚠️ ${p.rank} ${p.war_name}: elegível em ${diag.eligibleDays} oportunidade(s), mas superado na pontuação (lotação: '${myUnit || 'sem escala ordinária'}' — ${locationNote}${gapNote}).`
            );
        }
    }

    return { schedule: resultSchedules, stats };
};
