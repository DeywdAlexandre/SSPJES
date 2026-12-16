import React, { memo, useEffect, useRef, useState } from 'react';
import { cn } from '../../lib/utils';
import { DiariaType, ScheduleBlockReason } from '../../types';

export interface GradeCellProps {
    personId: string;
    day: number;
    value: string;
    diariaTypeId: string | null;
    diariaAbbrev: string;
    diariaName: string;
    isOrdinaryDuty: boolean;
    officeStart: number | null;
    officeEnd: number | null;
    isWeekend: boolean;
    isHighlighted: boolean;
    blockReason: ScheduleBlockReason | null;
    blockNote: string | null;
    viewMode: 'PJES' | 'DIARIAS' | 'AMBOS';
    canEdit: boolean;
    diariaTypes: DiariaType[];
    onCommitPjes: (personId: string, day: number, rawVal: string) => boolean;
    onCommitDiaria: (
        personId: string,
        day: number,
        rawAbbrOrId: string | null,
        byAbbrev?: boolean
    ) => boolean;
    onToggleBlock: (personId: string, day: number, shouldBlock: boolean) => void;
}

const GradeCellComponent: React.FC<GradeCellProps> = ({
    personId,
    day,
    value,
    diariaTypeId,
    diariaAbbrev,
    diariaName,
    isOrdinaryDuty,
    officeStart,
    officeEnd,
    isWeekend,
    isHighlighted,
    blockReason,
    blockNote,
    viewMode,
    canEdit,
    diariaTypes,
    onCommitPjes,
    onCommitDiaria,
    onToggleBlock,
}) => {
    const [isEditing, setIsEditing] = useState(false);
    const [isHovered, setIsHovered] = useState(false);
    const [draftValue, setDraftValue] = useState('');
    const inputRef = useRef<HTMLInputElement | null>(null);

    const displayValue = viewMode === 'DIARIAS' ? diariaAbbrev : value;

    useEffect(() => {
        if (!isEditing) return;
        setDraftValue(displayValue);
        const timer = window.requestAnimationFrame(() => {
            inputRef.current?.select();
        });
        return () => window.cancelAnimationFrame(timer);
    }, [isEditing, displayValue]);

    if (isOrdinaryDuty) {
        return (
            <td
                className={cn(
                    'p-0 border-r border-border/30 relative w-8 h-8 select-none cursor-not-allowed italic bg-surface-hover/50',
                    isWeekend && 'bg-warning/10'
                )}
            >
                <div
                    className="w-full h-full flex items-center justify-center text-secondary/50 font-bold text-xs"
                    title="Escala Ordinária (24h)"
                >
                    X
                </div>
            </td>
        );
    }

    if (blockReason && blockReason !== 'PERMUTA_SAI') {
        const defaultReasonText =
            blockReason === 'PERMUTA_ENTRA'
                ? 'Permuta declarada (X)'
                : 'Dia bloqueado manualmente (X - Não escalar)';
        const blockTitle = `${blockNote || defaultReasonText}${
            canEdit ? ' · Clique ou botão direito para liberar' : ''
        }`;
        return (
            <td
                onClick={() => canEdit && onToggleBlock(personId, day, false)}
                onContextMenu={(e) => {
                    e.preventDefault();
                    if (canEdit) onToggleBlock(personId, day, false);
                }}
                title={blockTitle}
                className={cn(
                    'p-0 border-r border-border/30 relative w-8 h-8 select-none bg-rose-500/12',
                    isWeekend && 'bg-rose-500/15',
                    canEdit ? 'cursor-pointer hover:bg-rose-500/22' : 'cursor-default'
                )}
            >
                <div className="w-full h-full flex items-center justify-center text-rose-500 font-extrabold text-xs">
                    X
                </div>
            </td>
        );
    }

    const commitEdit = () => {
        const cleanVal = draftValue.trim().toUpperCase();
        setIsEditing(false);

        if (cleanVal === displayValue) return;

        if (cleanVal === 'X') {
            if (canEdit) onToggleBlock(personId, day, true);
            return;
        }

        if (viewMode === 'DIARIAS') {
            onCommitDiaria(personId, day, cleanVal || null, true);
        } else {
            onCommitPjes(personId, day, cleanVal);
        }
    };

    const hasOffice = officeStart !== null && officeEnd !== null;
    const officeTitle = hasOffice
        ? `Expediente (${Math.floor(officeStart / 60)}:${String(officeStart % 60).padStart(
              2,
              '0'
          )} - ${Math.floor(officeEnd / 60)}:${String(officeEnd % 60).padStart(2, '0')})`
        : undefined;

    return (
        <td
            onMouseEnter={canEdit ? () => setIsHovered(true) : undefined}
            onMouseLeave={canEdit ? () => setIsHovered(false) : undefined}
            onContextMenu={(e) => {
                if (!canEdit) return;
                e.preventDefault();
                onToggleBlock(personId, day, true);
            }}
            className={cn(
                'p-0 border-r border-border/30 relative h-8 w-8',
                isWeekend && 'bg-warning/5',
                hasOffice && 'bg-primary/5',
                isHighlighted && 'bg-primary/25 ring-1 ring-inset ring-primary z-10'
            )}
        >
            {hasOffice && (
                <div
                    className="absolute top-0.5 right-0.5 text-[8px] font-bold text-primary/50 select-none pointer-events-none"
                    title={officeTitle}
                >
                    EXP
                </div>
            )}

            {diariaTypeId ? (
                <div
                    onClick={() => canEdit && onCommitDiaria(personId, day, null, false)}
                    className={cn(
                        'absolute top-0 right-0 w-0 h-0 border-t-[8px] border-l-[8px] border-t-amber-500 border-l-transparent z-30',
                        canEdit ? 'cursor-pointer hover:border-t-danger' : 'cursor-default',
                        viewMode !== 'PJES' && 'opacity-0 pointer-events-none'
                    )}
                    title={`Diária: ${diariaName}${canEdit ? ' (Clique para remover)' : ''}`}
                />
            ) : (
                isHovered &&
                canEdit &&
                (viewMode === 'DIARIAS' || viewMode === 'AMBOS') && (
                    <div className="absolute top-0 right-0 z-30">
                        <select
                            className="w-4 h-4 bg-transparent border-none cursor-pointer text-[8px] text-amber-500 font-bold focus:outline-none appearance-none"
                            onChange={(e) => {
                                onCommitDiaria(personId, day, e.target.value || null, false);
                                setIsHovered(false);
                            }}
                            value=""
                            title="Adicionar Diária"
                        >
                            <option value="">+</option>
                            {diariaTypes.map((dt) => (
                                <option key={dt.id} value={dt.id}>
                                    {dt.abbreviation}
                                </option>
                            ))}
                        </select>
                    </div>
                )
            )}

            {isEditing ? (
                <input
                    ref={inputRef}
                    autoFocus
                    maxLength={4}
                    placeholder="-"
                    list={viewMode === 'DIARIAS' ? 'diaria-codes' : 'pjes-codes'}
                    value={draftValue}
                    onChange={(e) => setDraftValue(e.target.value.toUpperCase())}
                    onBlur={commitEdit}
                    onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                            (e.target as HTMLInputElement).blur();
                        } else if (e.key === 'Escape') {
                            setIsEditing(false);
                        }
                    }}
                    className={cn(
                        'w-full h-8 bg-primary/15 text-center focus:outline-none border-none uppercase text-[10px] relative z-20',
                        viewMode === 'DIARIAS'
                            ? 'text-amber-500 font-bold'
                            : 'text-foreground font-semibold',
                        diariaTypeId && viewMode === 'PJES' && 'border-b-2 border-amber-500/50'
                    )}
                />
            ) : (
                <div
                    tabIndex={canEdit ? 0 : -1}
                    role={canEdit ? 'button' : undefined}
                    onClick={() => canEdit && setIsEditing(true)}
                    onFocus={() => canEdit && setIsEditing(true)}
                    className={cn(
                        'w-full h-8 flex items-center justify-center text-center uppercase text-[10px] select-none relative z-20',
                        canEdit ? 'cursor-text hover:bg-primary/10' : 'cursor-not-allowed',
                        !displayValue
                            ? 'text-secondary/30'
                            : viewMode === 'DIARIAS'
                            ? 'text-amber-500 font-bold'
                            : 'text-foreground font-semibold',
                        diariaTypeId && viewMode === 'PJES' && 'border-b-2 border-amber-500/50'
                    )}
                >
                    {displayValue || '-'}
                </div>
            )}
        </td>
    );
};

export const GradeCell = memo(GradeCellComponent);
