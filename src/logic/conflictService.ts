import { ShiftType, DiariaType, ScheduleBlock } from "../types";

// Helper to convert time "HH:mm" or "HHhmm" to minutes from start of day
export const timeToMin = (str: string) => {
    if (!str) return 0;
    const clean = str.toLowerCase().replace('h', ':');
    const [h, m] = clean.split(':').map(Number);
    return (h * 60) + (m || 0);
};

export interface TimeRange {
    start: number; // in minutes
    end: number;   // in minutes (can be > 1440 for next day)
}

export interface ConflictResult {
    hasConflict: boolean;
    reason: string;
}

export interface ConflictCheckOptions {
    allowOfficeConflict?: boolean;
}

/**
 * Checks if a specific time range overlaps with any existing schedules for a person on a specific day.
 * 
 * @param pjesSchedules Current PJES schedules map (personnelId-day -> abbrev)
 * @param diariaSchedules Current Diárias map (personnelId-day -> typeId)
 * @param shiftTypes List of PJES shift types for metadata
 * @param diariaTypes List of Diária types for metadata
 * @param ordinaryOperationalDays P1 Operational days map
 * @param ordinaryOfficeServices P1 Office services map
 */
export const checkShiftConflict = (
    personId: string,
    day: number,
    targetStartTime: string,
    targetEndTime: string,
    pjesSchedules: Record<string, string>,
    diariaSchedules: Record<string, string>,
    shiftTypes: ShiftType[],
    diariaTypes: DiariaType[],
    ordinaryOperationalDays: Record<string, number[]>,
    ordinaryOfficeServices: Record<string, Record<number, { start: number, end: number }>>,
    scheduleBlocks?: Record<string, ScheduleBlock>,
    options?: ConflictCheckOptions
): ConflictResult => {

    // 0. Check Manual Block ('X' / futura autodeclaração de bloqueio)
    const manualBlock = scheduleBlocks?.[`${personId}-${day}`];
    if (manualBlock && manualBlock.reason !== 'PERMUTA_SAI') {
        return {
            hasConflict: true,
            reason: manualBlock.note
                ? `Dia bloqueado manualmente (${manualBlock.note})`
                : 'Dia bloqueado manualmente (X - Não escalar)',
        };
    }

    const start = timeToMin(targetStartTime);
    let end = timeToMin(targetEndTime);
    if (end <= start) end += 1440; // Spans across midnight

    // 1. Check P1 Operational (24h Shift)
    if (ordinaryOperationalDays[personId]?.includes(day)) {
        return { hasConflict: true, reason: "Conflito com Serviço Ordinário Operacional (24h)" };
    }

    // 2. Check P1 Office (Expediente)
    if (!options?.allowOfficeConflict) {
        const office = ordinaryOfficeServices[personId]?.[day];
        if (office) {
            // Expediente usually doesn't cross midnight
            if (!(end <= office.start || start >= office.end)) {
                return { hasConflict: true, reason: `Conflito com Expediente (${Math.floor(office.start / 60)}h-${Math.floor(office.end / 60)}h)` };
            }
        }
    }

    // 3. Check Other PJES on the same day
    const existingPjesAbbrev = pjesSchedules[`${personId}-${day}`];
    if (existingPjesAbbrev) {
        const otherSt = shiftTypes.find(st => st.abbreviation === existingPjesAbbrev);
        if (otherSt) {
            const oStart = timeToMin(otherSt.start_time);
            let oEnd = timeToMin(otherSt.end_time);
            if (oEnd <= oStart) oEnd += 1440;

            if (!(end <= oStart || start >= oEnd)) {
                return { hasConflict: true, reason: `Conflito com outro PJES: ${otherSt.abbreviation}` };
            }
        }
    }

    // 4. Check Diárias on the same day
    const existingDiariaId = diariaSchedules[`${personId}-${day}`];
    if (existingDiariaId) {
        const dt = diariaTypes.find(t => t.id === existingDiariaId);
        if (dt) {
            const dStart = timeToMin(dt.start_time || "00:00");
            let dEnd = timeToMin(dt.end_time || "23:59");
            if (dEnd <= dStart) dEnd += 1440;

            if (!(end <= dStart || start >= dEnd)) {
                return { hasConflict: true, reason: `Conflito com Diária: ${dt.name} (${dt.start_time || '00:00'} - ${dt.end_time || '23:59'})` };
            }
        }
    }

    return { hasConflict: false, reason: "" };
};
