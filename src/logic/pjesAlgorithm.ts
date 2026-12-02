import { Person, ShiftType, ScheduleMap, DiariaType, RobotWeights, SchedulingRules } from "../types";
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
    generatorMode: 'PJES' | 'DIARIAS' = 'PJES'
): Promise<{ schedule: ScheduleMap, stats: { unfilled: number, details: string[] } }> => {
    const weights = rules.weights || DEFAULT_WEIGHTS;

    const [year, month] = currentMonth.split('-').map(Number);
    const daysInMonth = new Date(year, month, 0).getDate();

    // O resultado será um ScheduleMap (PJES) ou um Record<string, number> (Diárias)
    // Para simplificar a unificação, o gerador retorna um ScheduleMap de strings. No caso de DIARIAS, a string é o ID do tipo.
    const resultSchedules: ScheduleMap = generatorMode === 'PJES' ? { ...schedules } : { ...diariaSchedules as any };

    const stats = { unfilled: 0, details: [] as string[] };

    // Helper para extrair palavras-chave de uma string (Cidades/Unidades)
    const getKeywords = (str: string) => {
        if (!str) return [];
        return str.toUpperCase()
            .replace(/[.,/()]/g, ' ')
            .split(' ')
            .filter(w => w.length > 3 && !['PARA', 'COMO', 'COM', 'FÓRUM', 'FORUM', 'EXTRA', 'MINISTÉRIO', 'PÚBLICO', 'GT', 'POLÍCIA', 'POLICIA'].includes(w));
    };

    const modalityKeywords = selectedModes.reduce((acc, st) => {
        acc[st.id.toString()] = getKeywords(st.name);
        return acc;
    }, {} as Record<string, string[]>);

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

    for (let day = 1; day <= daysInMonth; day++) {
        const date = new Date(year, month - 1, day);
        const weekday = date.getDay();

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
            const requiresDriver = (modality as any).requires_driver === 1;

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

                        const obsNorm = (p.status_obs || '')
                            .normalize('NFD')
                            .replace(/[\u0300-\u036f]/g, '')
                            .toUpperCase();
                        if (obsNorm.includes('INDISPONIVEL')) continue;

                        // Isolação de Voluntariado
                        if (generatorMode === 'PJES' && !vol.is_volunteer) continue;
                        if (generatorMode === 'DIARIAS' && !(vol as any).is_diaria_volunteer) continue;

                        const myLimit = generatorMode === 'DIARIAS' ? (vol as any).diaria_quota_limit : vol.quota_limit;
                        const weight = getShiftWeight(modality);
                        if (personShiftCounts[p.id] + weight > myLimit) continue;

                        const key = `${p.id}-${day}`;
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
                            ordinaryOfficeServices
                        );
                        if (conflict.hasConflict) continue;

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

                        const needsDriverNow = requiresDriver && !hasDriver;
                        if (slotsToFill === 1 && needsDriverNow && p.is_driver !== 1) continue;

                        list.push(p);
                    }
                    return list;
                };

                candidates = findCandidates(true);

                if (candidates.length === 0) {
                    candidates = findCandidates(false);
                    if (candidates.length > 0) attemptType = 'relaxed';
                }

                if (candidates.length === 0) {
                    let reason = "Falta de voluntários disponíveis";
                    stats.unfilled++;
                    stats.details.push(`Dia ${day} - ${modality.name}: ${reason} (Vaga ${targetCount - slotsToFill + 1}/${targetCount})`);
                    break;
                }

                let bestCandidate: Person | null = null;
                let bestScore = -Infinity;

                for (const cand of candidates) {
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
                        if (requiresDriver) {
                            score += weights.driver_required;
                        } else if (rules.force_driver_balance) {
                            score += weights.driver_preservation;
                        } else {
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
                    if (myUnit) {
                        const myKeywords = getKeywords(myUnit);
                        const keywordsList = modalityKeywords[modality.id.toString()] || [];
                        const hasCityMatch = myKeywords.some(kw => keywordsList.includes(kw));
                        if (hasCityMatch) score += weights.location_match;
                    }

                    if (score > bestScore) {
                        bestScore = score;
                        bestCandidate = cand;
                    }
                }

                if (bestCandidate) {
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

    return { schedule: resultSchedules, stats };
};
