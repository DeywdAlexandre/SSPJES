import React, { useState, useEffect } from 'react';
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
    onAdd
}: DiariaSummaryProps) => {
    const { roles } = useAuth();
    const canEdit = roles.is_master || roles.module_pjes;

    return (
        <div className="bg-[#252526] border-t border-border flex flex-col min-h-[200px]">
            <div className="px-4 py-1.5 bg-amber-900/20 flex items-center justify-between border-b border-amber-500/20">
                <span className="text-[10px] font-bold text-amber-500 uppercase tracking-widest">Resumo de Atividades / Diárias</span>
                {canEdit && (
                    <button
                        onClick={onAdd}
                        className="text-[10px] text-amber-500 hover:underline font-bold"
                    >
                        + ADICIONAR MODALIDADE
                    </button>
                )}
            </div>

            <div className="flex-1 overflow-auto relative text-[11px]">
                <table className="w-full border-collapse table-fixed">
                    <thead className="sticky top-0 z-30 bg-[#252526] shadow-inner">
                        <tr>
                            <th className="px-2 py-2 border-b border-r border-border w-16 sticky left-0 bg-[#252526] z-40"></th>
                            <th className="px-2 py-2 border-b border-r border-border text-[#bbbbbb] font-bold uppercase w-40 sticky left-16 bg-[#252526] z-40 text-left">Modalidade</th>
                            <th className="px-1 py-2 border-b border-r border-border text-[#bbbbbb] font-bold uppercase w-12 sticky left-[224px] bg-[#252526] z-40 text-center">Abrev.</th>
                            <th className="px-1 py-1 border-b border-r border-border text-[#bbbbbb] font-bold uppercase w-24 sticky left-[272px] bg-[#2d2d2d] z-40 text-[9px] text-center leading-tight">Meta / Real / Saldo</th>

                            {Array.from({ length: daysInMonth }, (_, i) => (
                                <th key={i + 1} className={cn(
                                    "px-0 py-2 border-b border-r border-border text-center text-[#999999] w-8 font-medium",
                                    isWeekend(i + 1) && "bg-warning/10"
                                )}>
                                    {i + 1}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-border/20">
                        {diariaTypes.map((dt) => {
                            const weight = getShiftWeight(dt);
                            const monthTotal = Object.values(diarias)
                                .filter(val => val === dt.id)
                                .length * weight;

                            const expected = getExpectedQuota(dt, year, month);
                            const diff = monthTotal - expected;

                            return (
                                <tr key={dt.id} className="hover:bg-[#2a2d2e] group transition-colors">
                                    <td className="px-2 py-1.5 border-r border-border bg-[#252526] sticky left-0 z-10 group-hover:bg-[#2a2d2e] flex items-center justify-center gap-1">
                                        {canEdit && (
                                            <div className="flex items-center opacity-0 group-hover:opacity-100 transition-opacity">
                                                <button
                                                    onClick={() => onEdit(dt)}
                                                    className="p-1 hover:text-white text-secondary"
                                                    title="Editar"
                                                >
                                                    <Pencil size={12} />
                                                </button>
                                                <button
                                                    onClick={() => onDelete(dt.id)}
                                                    className="p-1 hover:text-danger text-secondary"
                                                    title="Excluir"
                                                >
                                                    <Trash2 size={12} />
                                                </button>
                                            </div>
                                        )}
                                    </td>
                                    <td className="px-2 py-1.5 border-r border-border bg-[#252526] sticky left-16 z-10 font-bold text-secondary truncate group-hover:bg-[#2a2d2e]">
                                        {dt.name}
                                    </td>
                                    <td className="px-2 py-1.5 border-r border-border bg-[#252526] sticky left-[224px] z-10 text-center text-amber-500 font-bold group-hover:bg-[#2a2d2e]">
                                        {dt.abbreviation}
                                    </td>
                                    <td className="px-1 py-1.5 border-r border-border bg-[#2d2d2d] sticky left-[272px] z-10 text-center text-white font-bold group-hover:bg-[#333333] whitespace-nowrap">
                                        <div className="flex items-center justify-center gap-1 text-[10px]">
                                            <span className="text-secondary opacity-50" title={`Esperado (Meta): ${expected}`}>{expected}</span>
                                            <span className="text-secondary opacity-30">/</span>
                                            <span className="text-white" title={`No Mês: ${monthTotal}`}>{monthTotal}</span>
                                            <span className="text-secondary opacity-30">/</span>
                                            <span className={cn(
                                                "font-black",
                                                diff === 0 ? "text-success" : diff > 0 ? "text-primary" : "text-danger"
                                            )} title={`Diferença: ${diff > 0 ? '+' : ''}${diff}`}>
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
                                            const mask = dt.days_mask ? dt.days_mask.split(',').map(Number) : [0, 1, 2, 3, 4, 5, 6];
                                            if (mask.includes(weekday)) isTargetDay = true;
                                        }

                                        const required = isTargetDay ? (dt.personnel_count || 1) : 0;
                                        const count = Object.keys(diarias).filter(key => {
                                            const [_, d] = key.split('-');
                                            return parseInt(d) === day && diarias[key] === dt.id;
                                        }).length;

                                        const isDeficit = isTargetDay && count < required;
                                        const isComplete = isTargetDay && count >= required && count > 0;

                                        return (
                                            <td key={day} className={cn(
                                                "p-0 border-r border-border/10 text-center h-8 transition-colors",
                                                count > 0 ? "bg-amber-500/10 text-amber-500 font-bold" : "text-secondary/30",
                                                isWeekend(day) && "bg-warning/5",
                                                isDeficit && "bg-red-500/20 text-red-400 font-black ring-1 ring-inset ring-red-500/30",
                                                isComplete && "bg-green-500/10 text-green-500"
                                            )} title={isTargetDay ? `Meta: ${required} | Realizado: ${count}` : ''}>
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
                    <div className="p-12 text-center text-secondary">
                        <p className="opacity-50 italic">Nenhuma modalidade de diária cadastrada.</p>
                        {canEdit && <button onClick={onAdd} className="mt-2 text-amber-500 font-bold hover:underline">+ Adicionar Agora</button>}
                    </div>
                )}
            </div>
        </div>
    );
};
