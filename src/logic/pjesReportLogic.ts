import { Person, ShiftType, DiariaType, ScheduleMap } from '../types';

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

export const generateDailyAssignments = (
    schedules: ScheduleMap,
    personnelMap: Record<string, Person>,
    activeShiftType: ShiftType | DiariaType,
    ome: string,
    isDiaria: boolean = false
): DailyAssignment[] => {
    const assignments: DailyAssignment[] = [];

    const startTimeStr = activeShiftType.start_time || (isDiaria ? '00:00' : '07:00');
    const endTimeStr = activeShiftType.end_time || (isDiaria ? '23:59' : '19:00');

    for (let day = 1; day <= 31; day++) {
        // 1. Filtrar quem está escalado neste dia e nesta modalidade
        const rawDayAssignments = Object.entries(schedules)
            .filter(([key, value]) => {
                const parts = key.split('-');
                const d = parseInt(parts[parts.length - 1]);
                if (isDiaria) {
                    // No caso de diárias, o valor no ScheduleMap é o ID do DiariaType
                    return d === day && value === activeShiftType.id;
                } else {
                    // No caso de PJES, o valor no ScheduleMap é a abreviação do ShiftType
                    return d === day && value === (activeShiftType as ShiftType).abbreviation;
                }
            });

        // 2. Mapear para objetos de Person
        const peopleInDay = rawDayAssignments.map(([key]) => {
            const parts = key.split('-');
            const pId = parts.slice(0, -1).join('-');
            return personnelMap[pId];
        }).filter(Boolean);

        // 3. Logica de Funções (Role Inference)
        let driverId: string | null = null;
        // Robust check for requires_driver (handles 1, "1", true)
        const requiresDriver = activeShiftType.requires_driver === 1 || Boolean(activeShiftType.requires_driver);

        if (requiresDriver) {
            // Tenta achar motorista (Robust check for is_driver)
            const drivers = peopleInDay.filter(p => p.is_driver === 1 || Boolean(p.is_driver));
            if (drivers.length > 0) {
                // Se houver mais de um, pega o de menor graduação (reverse rank order ideally, but first found is OK for now)
                // Actually, usually drivers are SD/CB.
                driverId = drivers[0].id;
            }
        }

        // 4. Mapear para o formato da Tabela
        const dayAssignments = peopleInDay.map((p) => {
            // Calculo de horas dinâmico
            const startTime = new Date(`2000-01-01T${startTimeStr}:00`);
            let endTime = new Date(`2000-01-01T${endTimeStr}:00`);
            if (endTime <= startTime) {
                endTime.setDate(endTime.getDate() + 1);
            }
            const diff = endTime.getTime() - startTime.getTime();
            const hours = diff / (1000 * 60 * 60);

            let funcao = 'P.O';
            if (requiresDriver) {
                if (p.id === driverId) {
                    funcao = 'MOT.';
                } else {
                    // Se não é o motorista
                    const nonDrivers = peopleInDay.filter(pp => pp.id !== driverId);
                    // O mais antigo dos não-motoristas assume CMT (First in array assumes they are sorted by Rank)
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
                ome: ome,
                funcao: funcao,
                dia: day,
                cotas: cotas,
                jornada: `${startTimeStr} às ${endTimeStr} (${Math.round(hours)}h)`
            };
        });

        if (dayAssignments.length > 0) {
            assignments.push(...dayAssignments);
        } else {
            // Calcular horas mesmo no vazio
            const startTime = new Date(`2000-01-01T${startTimeStr}:00`);
            let endTime = new Date(`2000-01-01T${endTimeStr}:00`);
            if (endTime <= startTime) {
                endTime.setDate(endTime.getDate() + 1);
            }
            const diff = endTime.getTime() - startTime.getTime();
            const hours = diff / (1000 * 60 * 60);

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
