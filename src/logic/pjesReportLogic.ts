import { Person, ShiftType, DiariaType, ScheduleMap, getRankWeight, normalizeDriverRequirement } from '../types';
import { timeToMin } from './quotaService';

export interface DailyAssignment {
    rank: string;
    matricula: string;
    warName: string;
    ome: string;
    funcao: string;
    dia: number;
    cotas: number | string;
    jornada: string;
}

const calcShiftHours = (startTimeStr: string, endTimeStr: string): number => {
    const startMin = timeToMin(startTimeStr);
    const endMin = timeToMin(endTimeStr);
    const durationMin = endMin <= startMin ? (1440 - startMin) + endMin : endMin - startMin;
    return durationMin / 60;
};

export const generateDailyAssignments = (
    schedules: ScheduleMap,
    personnelMap: Record<string, Person>,
    activeShiftType: ShiftType | DiariaType,
    ome: string,
    isDiaria: boolean = false,
    daysInMonth: number = 31
): DailyAssignment[] => {
    const assignments: DailyAssignment[] = [];

    const startTimeStr = activeShiftType.start_time || (isDiaria ? '00:00' : '07:00');
    const endTimeStr = activeShiftType.end_time || (isDiaria ? '23:59' : '19:00');
    const hours = calcShiftHours(startTimeStr, endTimeStr);

    for (let day = 1; day <= daysInMonth; day++) {
        // 1. Filtrar quem está escalado neste dia e nesta modalidade
        const rawDayAssignments = Object.entries(schedules)
            .filter(([key, value]) => {
                const parts = key.split('-');
                const d = parseInt(parts[parts.length - 1], 10);
                if (isDiaria) {
                    return d === day && value === activeShiftType.id;
                }
                return d === day && value === (activeShiftType as ShiftType).abbreviation;
            });

        // 2. Mapear para objetos de Person ordenados por antiguidade
        const peopleInDay = rawDayAssignments
            .map(([key]) => {
                const parts = key.split('-');
                const pId = parts.slice(0, -1).join('-');
                return personnelMap[pId];
            })
            .filter(Boolean)
            .sort((a, b) => {
                const weightDiff = getRankWeight(a.rank) - getRankWeight(b.rank);
                if (weightDiff !== 0) return weightDiff;
                return (a.full_name || a.war_name || '').localeCompare(b.full_name || b.war_name || '');
            });

        // 3. Logica de Funções (Role Inference)
        const driverMode = normalizeDriverRequirement(activeShiftType.requires_driver);
        let driverId: string | null = null;

        if (driverMode === 1) {
            const drivers = peopleInDay.filter(p => p.is_driver === 1 || Boolean(p.is_driver));
            if (drivers.length > 0) {
                // Prioriza o mais moderno entre os motoristas para dirigir, deixando o mais antigo como CMT
                driverId = drivers[drivers.length - 1].id;
            }
        }

        // 4. Mapear para o formato da Tabela
        const dayAssignments = peopleInDay.map((p, idx) => {
            let funcao = 'P.O';
            if (driverMode === 2) {
                funcao = peopleInDay.length > 1 && idx === 0 ? 'CMT.' : 'MOT.';
            } else if (driverMode === 1) {
                if (p.id === driverId) {
                    funcao = 'MOT.';
                } else {
                    const nonDrivers = peopleInDay.filter(pp => pp.id !== driverId);
                    if (nonDrivers.length > 0 && nonDrivers[0].id === p.id) {
                        funcao = 'CMT.';
                    } else {
                        funcao = 'PAT.';
                    }
                }
            }

            const cotas = isDiaria ? 1 : (hours >= 22 ? 2 : 1);

            return {
                rank: p?.rank || '#N/D',
                matricula: p?.id_number || '#N/D',
                warName: p?.war_name || '',
                ome: p?.is_external && p?.origin_ome ? p.origin_ome : ome,
                funcao: funcao,
                dia: day,
                cotas: cotas,
                jornada: `${startTimeStr} às ${endTimeStr} (${Math.round(hours)}h)`
            };
        });

        if (dayAssignments.length > 0) {
            assignments.push(...dayAssignments);
        } else {
            assignments.push({
                rank: '#N/D',
                matricula: '#N/D',
                warName: '',
                ome: ome,
                funcao: 'P.O',
                dia: day,
                cotas: '',
                jornada: `${startTimeStr} às ${endTimeStr} (${Math.round(hours)}h)`
            });
        }
    }
    return assignments;
};
