import React, { useMemo } from 'react';
import { ShiftType, DiariaType, ScheduleMap } from '../../types';
import { cn } from '../../lib/utils';
import { TrendingUp, Target, BarChart3, Shield, Coins } from 'lucide-react';
import { getShiftWeight, getExpectedQuota } from '../../logic/quotaService';
import { PageHeader } from '../ui/PageHeader';
import { StatCard } from '../ui/StatCard';

interface PjesComplianceViewProps {
    shiftTypes: ShiftType[];
    schedules: ScheduleMap;
    currentMonth: string;
    diariaData: {
        diariaTypes: DiariaType[];
    };
    diariaSchedules: {
        diarias: Record<string, string>;
    };
}

export const PjesComplianceView = ({
    shiftTypes,
    schedules,
    currentMonth,
    diariaData,
    diariaSchedules
}: PjesComplianceViewProps) => {
    const [year, month] = currentMonth.split('-').map(Number);
    const monthLabel = new Date(year, month - 1, 1).toLocaleString('pt-BR', { month: 'long', year: 'numeric' });

    // PJES Compliance Calculation
    const pjesCompliance = useMemo(() => {
        return shiftTypes.map(st => {
            const weight = getShiftWeight(st);
            const scheduledCount = Object.values(schedules)
                .filter(val => val === st.abbreviation)
                .length;

            const effectiveCotas = scheduledCount * weight;
            const target = getExpectedQuota(st, year, month);
            const diff = effectiveCotas - target;
            const percent = target > 0 ? (effectiveCotas / target) * 100 : 0;

            return {
                ...st,
                target,
                effectiveCotas,
                diff,
                percent,
                status: diff === 0 ? 'success' : diff > 0 ? 'exceeded' : 'pending'
            };
        });
    }, [shiftTypes, schedules, year, month]);

    // Diárias Compliance Calculation
    const diariaCompliance = useMemo(() => {
        return diariaData.diariaTypes.map(dt => {
            const weight = getShiftWeight(dt);
            const scheduledCount = Object.values(diariaSchedules.diarias)
                .filter(typeId => typeId === dt.id)
                .length;

            const effectiveCotas = scheduledCount * weight;
            const target = getExpectedQuota(dt, year, month);
            const diff = effectiveCotas - target;
            const percent = target > 0 ? (effectiveCotas / target) * 100 : 0;

            return {
                ...dt,
                target,
                effectiveCotas,
                diff,
                percent,
                status: diff === 0 ? 'success' : diff > 0 ? 'exceeded' : 'pending'
            };
        });
    }, [diariaData.diariaTypes, diariaSchedules.diarias, year, month]);

    const globalStats = useMemo(() => {
        const totalTarget = pjesCompliance.reduce((acc, curr) => acc + curr.target, 0) +
            diariaCompliance.reduce((acc, curr) => acc + curr.target, 0);
        const totalEffective = pjesCompliance.reduce((acc, curr) => acc + curr.effectiveCotas, 0) +
            diariaCompliance.reduce((acc, curr) => acc + curr.effectiveCotas, 0);
        return {
            totalTarget,
            totalEffective,
            percent: totalTarget > 0 ? (totalEffective / totalTarget) * 100 : 0
        };
    }, [pjesCompliance, diariaCompliance]);

    const TableSection = ({ title, icon: Icon, data, colorClass, badgeBgClass, typeLabel }: {
        title: string,
        icon: any,
        data: any[],
        colorClass: string,
        badgeBgClass: string,
        typeLabel: string
    }) => (
        <div className="space-y-3">
            <div className="flex items-center gap-2.5 px-1">
                <Icon size={18} className={colorClass} />
                <h3 className="font-bold text-foreground uppercase tracking-wider text-sm">{title}</h3>
                <div className="h-px bg-border flex-1 ml-2" />
            </div>

            <div className="card-panel overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-sm border-collapse min-w-[680px]">
                        <thead className="bg-elevated text-secondary uppercase text-[10px] font-bold tracking-widest">
                            <tr>
                                <th className="px-4 py-3 text-left border-b border-border">Modalidade</th>
                                <th className="px-4 py-3 text-center border-b border-border">Peso ({typeLabel}/Dia)</th>
                                <th className="px-4 py-3 text-center border-b border-border">Meta Planejada</th>
                                <th className="px-4 py-3 text-center border-b border-border">Total Efetivado</th>
                                <th className="px-4 py-3 text-center border-b border-border">Diferença (Saldo)</th>
                                <th className="px-4 py-3 text-center border-b border-border w-48">Status / Progresso</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border/50">
                            {data.map((item: any) => (
                                <tr key={item.id} className="hover:bg-surface-hover transition-colors group">
                                    <td className="px-4 py-3.5">
                                        <div className="flex items-center gap-3">
                                            <div className={cn("w-9 h-9 rounded-lg flex items-center justify-center font-bold text-xs shrink-0", badgeBgClass)}>
                                                {item.abbreviation}
                                            </div>
                                            <div>
                                                <p className="font-bold text-foreground group-hover:text-primary transition-colors">{item.name}</p>
                                                <p className="text-[10px] text-secondary uppercase tracking-tight">ID: {item.id}</p>
                                            </div>
                                        </div>
                                    </td>
                                    <td className="px-4 py-3.5 text-center">
                                        <span className={cn(
                                            "px-2.5 py-1 rounded-md text-[10px] font-bold inline-block",
                                            getShiftWeight(item) === 2
                                                ? "bg-purple-500/15 text-purple-500 border border-purple-500/25"
                                                : "bg-blue-500/15 text-blue-500 border border-blue-500/25"
                                        )}>
                                            {getShiftWeight(item)} {typeLabel.toUpperCase()}
                                        </span>
                                    </td>
                                    <td className="px-4 py-3.5 text-center font-bold font-mono tabular-nums text-secondary">
                                        {item.target > 0 ? item.target : <span className="text-secondary/60 italic font-sans font-normal text-xs">Não definida</span>}
                                    </td>
                                    <td className="px-4 py-3.5 text-center font-bold font-mono tabular-nums text-foreground">
                                        {item.effectiveCotas}
                                    </td>
                                    <td className={cn(
                                        "px-4 py-3.5 text-center font-black font-mono tabular-nums text-base",
                                        item.diff === 0 ? "text-success" : item.diff > 0 ? "text-primary" : "text-danger"
                                    )}>
                                        {item.diff > 0 ? `+${item.diff}` : item.diff}
                                    </td>
                                    <td className="px-4 py-3.5 min-w-[180px]">
                                        <div className="space-y-2">
                                            <div className="flex items-center justify-between text-[10px] font-bold uppercase">
                                                <span className={cn(
                                                    item.status === 'success' ? "text-success" : item.status === 'exceeded' ? "text-primary" : "text-warning"
                                                )}>
                                                    {item.status === 'success' ? 'Meta Atingida' : item.status === 'exceeded' ? 'Meta Excedida' : 'Pendente'}
                                                </span>
                                                <span className="text-secondary font-mono tabular-nums">{Math.round(item.percent)}%</span>
                                            </div>
                                            <div className="w-full bg-surface-hover border border-border/60 h-2 rounded-full overflow-hidden">
                                                <div
                                                    className={cn(
                                                        "h-full transition-all duration-500 rounded-full",
                                                        item.status === 'success' ? "bg-success" :
                                                            item.status === 'exceeded' ? "bg-primary" : "bg-warning"
                                                    )}
                                                    style={{ width: `${Math.min(100, item.percent)}%` }}
                                                />
                                            </div>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                {data.length === 0 && (
                    <div className="p-12 text-center text-secondary">
                        <BarChart3 className="mx-auto mb-3 opacity-30" size={40} />
                        <p className="text-sm">Nenhuma modalidade disponível para esta categoria.</p>
                    </div>
                )}
            </div>
        </div>
    );

    return (
        <div className="space-y-6 animate-fade-in pb-10">
            <PageHeader
                icon={<BarChart3 size={22} />}
                title="Conferência de Cotas"
                subtitle={
                    <>
                        Validando o efetivo planejado vs. escalado para{' '}
                        <span className="text-primary font-semibold uppercase">{monthLabel}</span>
                    </>
                }
            />

            {/* Cards de Resumo */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <StatCard
                    icon={<Target size={20} />}
                    label="Geral Planejado"
                    value={globalStats.totalTarget}
                    tone="blue"
                />
                <StatCard
                    icon={<TrendingUp size={20} />}
                    label="Geral Efetivado"
                    value={globalStats.totalEffective}
                    tone="emerald"
                />
                <StatCard
                    icon={<BarChart3 size={20} />}
                    label="Aproveitamento Global"
                    value={`${globalStats.percent.toFixed(1)}%`}
                    tone="purple"
                />
            </div>

            <TableSection
                title="Plantões Extras (PJES)"
                icon={Shield}
                data={pjesCompliance}
                colorClass="text-primary"
                badgeBgClass="bg-primary/15 text-primary border border-primary/20"
                typeLabel="Cotas"
            />

            <TableSection
                title="Atividades de Diárias"
                icon={Coins}
                data={diariaCompliance}
                colorClass="text-amber-500"
                badgeBgClass="bg-amber-500/15 text-amber-500 border border-amber-500/20"
                typeLabel="Diárias"
            />
        </div>
    );
};
