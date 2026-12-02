import React from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { ScheduleMap, ShiftType } from '../../../types';
import { cn } from '../../../lib/utils';
import { getExpectedQuota, getShiftWeight } from '../../../logic/quotaService';

interface PjesTotalsSectionProps {
    shiftTypes: ShiftType[];
    filteredSchedules: ScheduleMap;
    daysInMonth: number;
    year: number;
    month: number;
    highlightAbbrev: string;
    canEdit: boolean;
    hidden?: boolean;
    isWeekend: (day: number) => boolean;
    onAddShiftType: () => void;
    onEditShiftType: (shiftType: ShiftType) => void;
    onDeleteShiftType: (id: string) => void;
}

export const PjesTotalsSection: React.FC<PjesTotalsSectionProps> = ({
    shiftTypes,
    filteredSchedules,
    daysInMonth,
    year,
    month,
    highlightAbbrev,
    canEdit,
    hidden = false,
    isWeekend,
    onAddShiftType,
    onEditShiftType,
    onDeleteShiftType,
}) => {
    return (
        <div className={cn('flex flex-col', hidden && 'hidden')}>
            <div className="px-4 py-2 bg-elevated flex items-center justify-between border-b border-border gap-3">
                <span className="text-[11px] font-bold text-secondary uppercase tracking-wider">
                    Resumo de Atividades / Plantões Extras
                </span>
                {canEdit && (
                    <button
                        type="button"
                        onClick={onAddShiftType}
                        className="btn-secondary text-xs py-1 px-3"
                    >
                        <Plus size={13} />
                        Nova Modalidade
                    </button>
                )}
            </div>

            <div className="overflow-x-auto overflow-y-auto max-h-[420px] relative">
                <table
                    className="min-w-full text-[11px] border-collapse table-fixed"
                    style={{ width: `${464 + daysInMonth * 32}px` }}
                >
                    <thead className="sticky top-0 z-30 bg-elevated">
                        <tr>
                            <th className="px-2 py-2 border-b border-r border-border w-16 sticky left-0 bg-elevated z-40"></th>
                            <th className="px-2 py-2 border-b border-r border-border text-secondary font-bold uppercase w-24 xl:sticky xl:left-16 bg-elevated xl:z-40 text-center">
                                Horário
                            </th>
                            <th className="px-2 py-2 border-b border-r border-border text-secondary font-bold uppercase w-40 sticky left-16 xl:left-40 bg-elevated z-40 text-left">
                                Modalidade
                            </th>
                            <th className="px-1 py-2 border-b border-r border-border text-secondary font-bold uppercase w-12 xl:sticky xl:left-[320px] bg-elevated xl:z-40 text-center">
                                Abrev.
                            </th>
                            <th className="px-1 py-1 border-b border-r border-border text-secondary font-bold uppercase w-24 xl:sticky xl:left-[368px] bg-elevated xl:z-40 text-[9px] text-center leading-tight">
                                Meta / Real / Saldo
                            </th>

                            {Array.from({ length: daysInMonth }, (_, i) => (
                                <th
                                    key={i + 1}
                                    className={cn(
                                        'px-0 py-2 border-b border-r border-border text-center text-secondary w-8 font-semibold',
                                        isWeekend(i + 1) && 'bg-warning/10'
                                    )}
                                >
                                    {i + 1}
                                </th>
                            ))}
                        </tr>
                    </thead>

                    <tbody className="divide-y divide-border/40">
                        {shiftTypes.map((st) => {
                            const weight = getShiftWeight(st);
                            const monthTotal =
                                Object.values(filteredSchedules).filter((val) => val === st.abbreviation)
                                    .length * weight;

                            const expected = getExpectedQuota(st, year, month);
                            const diff = monthTotal - expected;
                            const isHighlighted = highlightAbbrev === st.abbreviation;

                            return (
                                <tr
                                    key={st.id}
                                    className={cn(
                                        'hover:bg-surface-hover group transition-colors',
                                        isHighlighted && 'bg-primary/10 border-l-4 border-l-primary'
                                    )}
                                >
                                    <td className="px-2 py-1.5 border-r border-border bg-sidebar sticky left-0 z-20 group-hover:bg-surface-hover">
                                        {canEdit && (
                                            <div className="flex items-center justify-center gap-1 opacity-70 group-hover:opacity-100 transition-opacity">
                                                <button
                                                    type="button"
                                                    onClick={() => onEditShiftType(st)}
                                                    className="p-1 hover:text-foreground text-secondary cursor-pointer"
                                                    title="Editar"
                                                >
                                                    <Pencil size={12} />
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => onDeleteShiftType(st.id)}
                                                    className="p-1 hover:text-danger text-secondary cursor-pointer"
                                                    title="Excluir"
                                                >
                                                    <Trash2 size={12} />
                                                </button>
                                            </div>
                                        )}
                                    </td>

                                    <td className="px-2 py-1.5 border-r border-border bg-sidebar xl:sticky xl:left-16 xl:z-20 text-center text-secondary text-[9px] group-hover:bg-surface-hover font-mono">
                                        {st.start_time} - {st.end_time}
                                    </td>

                                    <td className="px-2 py-1.5 border-r border-border bg-sidebar sticky left-16 xl:left-40 z-20 font-semibold text-foreground truncate group-hover:bg-surface-hover">
                                        {st.name}
                                    </td>

                                    <td className="px-2 py-1.5 border-r border-border bg-sidebar xl:sticky xl:left-[320px] xl:z-20 text-center text-primary font-bold group-hover:bg-surface-hover">
                                        {st.abbreviation}
                                    </td>

                                    <td className="px-1 py-1.5 border-r border-border bg-elevated xl:sticky xl:left-[368px] xl:z-20 text-center text-foreground font-bold group-hover:bg-surface-hover whitespace-nowrap">
                                        <div className="flex items-center justify-center gap-1 text-[10px] font-mono">
                                            <span className="text-secondary" title={`Esperado (Meta): ${expected}`}>
                                                {expected}
                                            </span>
                                            <span className="text-secondary/40">/</span>
                                            <span className="text-foreground" title={`No Mês: ${monthTotal}`}>
                                                {monthTotal}
                                            </span>
                                            <span className="text-secondary/40">/</span>
                                            <span
                                                className={cn(
                                                    'font-bold',
                                                    diff === 0
                                                        ? 'text-success'
                                                        : diff > 0
                                                            ? 'text-primary'
                                                            : 'text-danger'
                                                )}
                                                title={`Diferença: ${diff > 0 ? '+' : ''}${diff}`}
                                            >
                                                {diff > 0 ? `+${diff}` : diff}
                                            </span>
                                        </div>
                                    </td>

                                    {Array.from({ length: daysInMonth }, (_, i) => {
                                        const day = i + 1;
                                        const date = new Date(year, month - 1, day);
                                        const weekday = date.getDay();

                                        let isTargetDay = false;
                                        if (st.specific_days && st.specific_days.length > 0) {
                                            const specificDates = st.specific_days.split(',').map(Number);
                                            if (specificDates.includes(day)) isTargetDay = true;
                                        } else {
                                            const mask = st.days_mask
                                                ? st.days_mask.split(',').map(Number)
                                                : [0, 1, 2, 3, 4, 5, 6];
                                            if (mask.includes(weekday)) isTargetDay = true;
                                        }

                                        const required = isTargetDay ? st.personnel_count || 1 : 0;
                                        const count = Object.keys(filteredSchedules).filter((key) => {
                                            const d = key.slice(key.lastIndexOf('-') + 1);
                                            return parseInt(d, 10) === day && filteredSchedules[key] === st.abbreviation;
                                        }).length;

                                        const isDeficit = isTargetDay && count < required;
                                        const isComplete = isTargetDay && count >= required && count > 0;

                                        return (
                                            <td
                                                key={day}
                                                className={cn(
                                                    'p-0 border-r border-border/20 text-center h-8 transition-colors font-mono',
                                                    isComplete
                                                        ? 'bg-emerald-500/12 text-emerald-500 font-bold'
                                                        : isDeficit
                                                            ? 'bg-rose-500/15 text-rose-500 font-bold animate-pulse'
                                                            : 'text-secondary/35',
                                                    isWeekend(day) && 'bg-warning/5'
                                                )}
                                                title={isDeficit ? `Vagas não preenchidas: ${count}/${required}` : ''}
                                            >
                                                {count || 0}
                                            </td>
                                        );
                                    })}
                                </tr>
                            );
                        })}

                        <tr className="bg-elevated border-t-2 border-border">
                            <td
                                colSpan={5}
                                className="px-4 py-2.5 sticky left-0 z-30 bg-elevated font-bold text-foreground uppercase text-[10px] border-r border-border"
                            >
                                Total de Policiais em Atividade PJES (Diário)
                            </td>

                            {Array.from({ length: daysInMonth }, (_, i) => {
                                const dailyTotal = Object.keys(filteredSchedules).filter((key) => {
                                    const day = key.slice(key.lastIndexOf('-') + 1);
                                    return parseInt(day, 10) === i + 1 && filteredSchedules[key] !== '';
                                }).length;

                                return (
                                    <td
                                        key={i + 1}
                                        className={cn(
                                            'text-center font-bold font-mono text-foreground bg-elevated border-r border-border/20',
                                            isWeekend(i + 1) && 'bg-warning/15'
                                        )}
                                    >
                                        {dailyTotal}
                                    </td>
                                );
                            })}
                        </tr>
                    </tbody>
                </table>
            </div>
        </div>
    );
};
