import React from 'react';
import { cn } from '../../lib/utils';
import { DiariaType } from '../../types';
import { Pencil, Trash2 } from 'lucide-react';
import { getShiftWeight, getExpectedQuota } from '../../logic/quotaService';
import { useAuth } from '../../context/AuthContext';

interface DiariaSummaryProps {
    diariaTypes: DiariaType[];
    diarias: Record<string, string>;
    daysInMonth: number;
    year: number;
    month: number;
    isWeekend: (day: number) => boolean;
    onEdit: (dt: DiariaType) => void;
    onDelete: (id: string) => void;
    onAdd: () => void;
}

export const DiariaSummary = ({
    diariaTypes,
    diarias,
    daysInMonth,
    year,
    month,
    isWeekend,
    onEdit,
    onDelete,
    onAdd,
}: DiariaSummaryProps) => {
    const { canEditTab } = useAuth();
    const canEdit = canEditTab('pjes-grade');

    return (
        <div className="bg-sidebar flex flex-col">
            <div className="px-4 py-2 bg-amber-500/10 flex items-center justify-between border-b border-amber-500/20">
                <span className="text-[11px] font-bold text-amber-500 uppercase tracking-wider">
                    Resumo de Atividades / Diárias
                </span>
                {canEdit && (
                    <button
                        onClick={onAdd}
                        className="text-[11px] text-amber-500 hover:underline font-semibold cursor-pointer"
                    >
                        + Adicionar Modalidade
                    </button>
                )}
            </div>

            <div className="overflow-x-auto overflow-y-auto max-h-[420px] relative text-[11px]">
                <table
                    className="min-w-full border-collapse table-fixed"
                    style={{ width: `${368 + daysInMonth * 32}px` }}
                >
                    <thead className="sticky top-0 z-30 bg-elevated">
                        <tr>
                            <th className="px-2 py-2 border-b border-r border-border w-16 sticky left-0 bg-elevated z-40"></th>
                            <th className="px-2 py-2 border-b border-r border-border text-secondary font-bold uppercase w-40 sticky left-16 bg-elevated z-40 text-left">
                                Modalidade
                            </th>
                            <th className="px-1 py-2 border-b border-r border-border text-secondary font-bold uppercase w-12 xl:sticky xl:left-[224px] bg-elevated xl:z-40 text-center">
                                Abrev.
                            </th>
                            <th className="px-1 py-1 border-b border-r border-border text-secondary font-bold uppercase w-24 xl:sticky xl:left-[272px] bg-elevated xl:z-40 text-[9px] text-center leading-tight">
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
                        {diariaTypes.map((dt) => {
                            const weight = getShiftWeight(dt);
                            const monthTotal =
                                Object.values(diarias).filter((val) => val === dt.id).length * weight;

                            const expected = getExpectedQuota(dt, year, month);
                            const diff = monthTotal - expected;

                            return (
                                <tr key={dt.id} className="hover:bg-surface-hover group transition-colors">
                                    <td className="px-2 py-1.5 border-r border-border bg-sidebar sticky left-0 z-20 group-hover:bg-surface-hover">
                                        {canEdit && (
                                            <div className="flex items-center justify-center gap-1 opacity-70 group-hover:opacity-100 transition-opacity">
                                                <button
                                                    onClick={() => onEdit(dt)}
                                                    className="p-1 hover:text-foreground text-secondary cursor-pointer"
                                                    title="Editar"
                                                >
                                                    <Pencil size={12} />
                                                </button>
                                                <button
                                                    onClick={() => onDelete(dt.id)}
                                                    className="p-1 hover:text-danger text-secondary cursor-pointer"
                                                    title="Excluir"
                                                >
                                                    <Trash2 size={12} />
                                                </button>
                                            </div>
                                        )}
                                    </td>
                                    <td className="px-2 py-1.5 border-r border-border bg-sidebar sticky left-16 z-20 font-semibold text-foreground truncate group-hover:bg-surface-hover">
                                        {dt.name}
                                    </td>
                                    <td className="px-2 py-1.5 border-r border-border bg-sidebar xl:sticky xl:left-[224px] xl:z-20 text-center text-amber-500 font-bold group-hover:bg-surface-hover">
                                        {dt.abbreviation}
                                    </td>
                                    <td className="px-1 py-1.5 border-r border-border bg-elevated xl:sticky xl:left-[272px] xl:z-20 text-center text-foreground font-bold group-hover:bg-surface-hover whitespace-nowrap">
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
                                        if (dt.specific_days && dt.specific_days.length > 0) {
                                            const specificDates = dt.specific_days.split(',').map(Number);
                                            if (specificDates.includes(day)) isTargetDay = true;
                                        } else {
                                            const mask = dt.days_mask
                                                ? dt.days_mask.split(',').map(Number)
                                                : [0, 1, 2, 3, 4, 5, 6];
                                            if (mask.includes(weekday)) isTargetDay = true;
                                        }

                                        const required = isTargetDay ? dt.personnel_count || 1 : 0;
                                        const count = Object.keys(diarias).filter((key) => {
                                            const d = key.slice(key.lastIndexOf('-') + 1);
                                            return parseInt(d, 10) === day && diarias[key] === dt.id;
                                        }).length;

                                        const isDeficit = isTargetDay && count < required;
                                        const isComplete = isTargetDay && count >= required && count > 0;

                                        return (
                                            <td
                                                key={day}
                                                className={cn(
                                                    'p-0 border-r border-border/20 text-center h-8 transition-colors font-mono',
                                                    count > 0
                                                        ? 'bg-amber-500/10 text-amber-500 font-bold'
                                                        : 'text-secondary/35',
                                                    isWeekend(day) && 'bg-warning/5',
                                                    isDeficit &&
                                                        'bg-rose-500/15 text-rose-500 font-bold ring-1 ring-inset ring-rose-500/30',
                                                    isComplete && 'bg-emerald-500/10 text-emerald-500 font-bold'
                                                )}
                                                title={isTargetDay ? `Meta: ${required} | Realizado: ${count}` : ''}
                                            >
                                                {count || 0}
                                            </td>
                                        );
                                    })}
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
                {diariaTypes.length === 0 && (
                    <div className="p-10 text-center text-secondary">
                        <p className="italic">Nenhuma modalidade de diária cadastrada.</p>
                        {canEdit && (
                            <button
                                onClick={onAdd}
                                className="mt-2 text-amber-500 font-semibold hover:underline cursor-pointer"
                            >
                                + Adicionar Agora
                            </button>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
};
