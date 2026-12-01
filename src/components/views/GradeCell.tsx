import React, { useState, useEffect } from 'react';
import { cn } from '../../lib/utils';
import { checkShiftConflict } from '../../logic/conflictService';
import { useAuth } from '../../context/AuthContext';

interface GradeCellProps {
    personId: string;
    day: number;
    value: string;
    isOrdinaryDuty: boolean;
    officeService: { start: number, end: number } | null;
    isWeekend: boolean;
    isHighlighted: boolean;
    diariaTypeId: string | null;
    diariaTypes: any[];
    shiftTypes: any[];
    pjesSchedules: Record<string, string>;
    ordinaryOperationalDays: Record<string, number[]>;
    ordinaryOfficeServices: Record<string, Record<number, { start: number, end: number }>>;
    diariaSchedules: Record<string, string>;
    viewMode: 'PJES' | 'DIARIAS' | 'AMBOS';
    onUpdatePJES: (val: string) => void;
    onUpdateDiaria: (typeId: string | null) => void;
}

export const GradeCell = ({
    personId,
    day,
    value,
    isOrdinaryDuty,
    officeService,
    isWeekend,
    isHighlighted,
    diariaTypeId,
    diariaTypes,
    shiftTypes,
    pjesSchedules,
    ordinaryOperationalDays,
    ordinaryOfficeServices,
    diariaSchedules,
    viewMode,
    onUpdatePJES,
    onUpdateDiaria
}: GradeCellProps) => {
    const [localValue, setLocalValue] = useState(value);
    const { roles } = useAuth();
    const canEdit = roles.is_master || roles.module_pjes;

    // Sync local state when the prop changes (e.g., from robot or other source)
    useEffect(() => {
        if (viewMode === 'DIARIAS') {
            const dt = diariaTypes.find(t => t.id === diariaTypeId);
            setLocalValue(dt?.abbreviation || '');
        } else {
            setLocalValue(value);
        }
    }, [value, diariaTypeId, viewMode, diariaTypes]);

    const handlePJESUpdate = (newVal: string) => {
        if (!newVal) {
            onUpdatePJES('');
            return;
        }

        const st = shiftTypes.find(s => s.abbreviation === newVal);
        if (st) {
            // Check conflict except with itself
            const tempSchedules = { ...pjesSchedules };
            delete tempSchedules[`${personId}-${day}`];

            const conflict = checkShiftConflict(
                personId, day, st.start_time, st.end_time,
                tempSchedules, diariaSchedules, shiftTypes, diariaTypes,
                ordinaryOperationalDays, ordinaryOfficeServices
            );

            if (conflict.hasConflict) {
                alert(`Impossível escalar: ${conflict.reason}`);
                setLocalValue(value); // Revert to previous value
                return;
            }
        }
        onUpdatePJES(newVal);
    };

    const handleDiariaUpdate = (typeId: string | null) => {
        if (typeId === null) {
            onUpdateDiaria(null);
            return;
        }

        const dt = diariaTypes.find(t => t.id === typeId);
        if (dt) {
            // Check conflict except with itself (if it was already a diária)
            const tempDiarias = { ...diariaSchedules };
            delete tempDiarias[`${personId}-${day}`];

            const conflict = checkShiftConflict(
                personId, day, dt.start_time || "00:00", dt.end_time || "23:59",
                pjesSchedules, tempDiarias, shiftTypes, diariaTypes,
                ordinaryOperationalDays, ordinaryOfficeServices
            );

            if (conflict.hasConflict) {
                alert(`Impossível lançar diária: ${conflict.reason}`);
                const prevDt = diariaTypes.find(t => t.id === diariaTypeId);
                setLocalValue(prevDt?.abbreviation || '');
                return;
            }
        }
        onUpdateDiaria(typeId);
    };

    const handleBlur = (newVal: string) => {
        if (viewMode === 'DIARIAS') {
            if (!newVal) {
                handleDiariaUpdate(null);
            } else {
                const dt = diariaTypes.find(t => t.abbreviation === newVal);
                if (dt) {
                    handleDiariaUpdate(dt.id);
                } else {
                    alert(`Modalidade de diária não encontrada: ${newVal}`);
                    const prevDt = diariaTypes.find(t => t.id === diariaTypeId);
                    setLocalValue(prevDt?.abbreviation || '');
                }
            }
        } else {
            // PJES or AMBOS (Amboso keeps PJES priority for manual text input)
            handlePJESUpdate(newVal);
        }
    };

    if (isOrdinaryDuty) {
        return (
            <td className={cn(
                "p-0 border-r border-border/20 relative w-8 h-8 select-none cursor-not-allowed italic bg-white/5",
                isWeekend && "bg-warning/10"
            )}>
                <div className="w-full h-full flex items-center justify-center text-secondary/40 font-bold text-xs">
                    X
                </div>
            </td>
        );
    }

    const currentDiaria = diariaTypes.find(dt => dt.id === diariaTypeId);

    return (
        <td className={cn(
            "p-0 border-r border-border/20 relative group/cell h-8",
            isWeekend && "bg-warning/5",
            officeService && "bg-primary/5",
            isHighlighted && "bg-primary/30 ring-1 ring-inset ring-primary z-10"
        )}>
            {officeService && (
                <div
                    className="absolute top-0.5 right-0.5 text-[8px] font-bold text-primary/40 select-none pointer-events-none"
                    title={`Expediente (${Math.floor(officeService.start / 60)}:${String(officeService.start % 60).padStart(2, '0')} - ${Math.floor(officeService.end / 60)}:${String(officeService.end % 60).padStart(2, '0')})`}
                >
                    EXP
                </div>
            )}

            {/* Diária Marker / Toggle */}
            {diariaTypeId ? (
                <div
                    onClick={() => canEdit && handleDiariaUpdate(null)}
                    className={cn(
                        "absolute top-0 right-0 w-0 h-0 border-t-[8px] border-l-[8px] border-t-amber-500 border-l-transparent z-20",
                        canEdit ? "cursor-pointer hover:border-t-danger" : "cursor-default",
                        "transition-colors",
                        viewMode !== 'PJES' && "opacity-0" // Hide marker if we are editing text in Diaria mode
                    )}
                    title={`Diária: ${currentDiaria?.name}${canEdit ? ' (Clique para remover)' : ''}`}
                />
            ) : canEdit && (viewMode === 'DIARIAS' || viewMode === 'AMBOS') && (
                <div className="absolute top-0 right-0 z-20 opacity-0 group-hover/cell:opacity-100 transition-opacity">
                    <select
                        className="w-4 h-4 bg-transparent border-none cursor-pointer text-[8px] text-amber-500 font-bold focus:outline-none appearance-none"
                        onChange={(e) => handleDiariaUpdate(e.target.value || null)}
                        value=""
                        title="Adicionar Diária"
                    >
                        <option value="">+</option>
                        {diariaTypes.map(dt => <option key={dt.id} value={dt.id}>{dt.abbreviation}</option>)}
                    </select>
                </div>
            )}

            {/* Main Content (PJES / DIARIA Input) */}
            <div className="w-full h-full relative group/cell">
                <input
                    maxLength={4}
                    placeholder="-"
                    list={viewMode === 'DIARIAS' ? "diaria-codes" : "pjes-codes"}
                    value={localValue}
                    onChange={(e) => setLocalValue(e.target.value.toUpperCase())}
                    disabled={!canEdit}
                    className={cn(
                        "w-full h-8 bg-transparent text-center focus:bg-primary/20 focus:outline-none border-none placeholder:opacity-20 uppercase text-[10px] transition-all relative z-20 disabled:cursor-not-allowed",
                        viewMode === 'DIARIAS' ? "text-amber-500 font-bold" : "text-white font-medium",
                        diariaTypeId && viewMode === 'PJES' && "border-b-2 border-amber-500/50"
                    )}
                    onBlur={(e) => handleBlur(localValue)}
                    onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
                />
            </div>
        </td>
    );
};
