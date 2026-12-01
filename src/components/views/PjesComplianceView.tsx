import React, { useMemo } from 'react';
import { ShiftType, DiariaType, ScheduleMap } from '../../types';
import { cn } from '../../lib/utils';
import { TrendingUp, Target, BarChart3, Shield, Coins } from 'lucide-react';
import { getShiftWeight, getExpectedQuota } from '../../logic/quotaService';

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

    const TableSection = ({ title, icon: Icon, data, colorClass, typeLabel }: {
        title: string,
        icon: any,
        data: any[],
        colorClass: string,
        typeLabel: string
    }) => (
        <div className="space-y-4">
            <div className="flex items-center gap-2 px-2">
                <Icon size={18} className={colorClass} />
                <h3 className="font-bold text-foreground uppercase tracking-wider text-sm">{title}</h3>
                <div className="h-px bg-border flex-1 ml-2 opacity-30" />
            </div>

            <div className="bg-background border border-border rounded-xl overflow-hidden shadow-2xl">
                <table className="w-full text-sm border-collapse">
                    <thead className="bg-sidebar text-secondary uppercase text-[10px] font-bold tracking-widest">
                        <tr>
                            <th className="px-4 py-3 text-left border-b border-border">Modalidade</th>
                            <th className="px-4 py-3 text-center border-b border-border">Peso ({typeLabel}/Dia)</th>
                            <th className="px-4 py-3 text-center border-b border-border">Meta Planejada</th>
                            <th className="px-4 py-3 text-center border-b border-border">Total Efetivado</th>
                            <th className="px-4 py-3 text-center border-b border-border">Diferença (Saldo)</th>
                            <th className="px-4 py-3 text-center border-b border-border w-48">Status / Progresso</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-border/20">
                        {data.map((item: any) => (
                            <tr key={item.id} className="hover:bg-surface-hover transition-colors group">
                                <td className="px-4 py-4">
                                    <div className="flex items-center gap-3">
                                        <div className={cn("w-8 h-8 rounded flex items-center justify-center font-bold text-xs bg-opacity-10", colorClass.replace('text-', 'bg-').replace('text-', 'text-'))}>
                                            <span className={colorClass}>{item.abbreviation}</span>
                                        </div>
                                        <div>
                                            <p className="font-bold text-foreground group-hover:text-primary transition-colors">{item.name}</p>
                                            <p className="text-[10px] text-secondary uppercase tracking-tighter opacity-70">ID: {item.id}</p>
                                        </div>
                                    </div>
                                </td>
                                <td className="px-4 py-4 text-center">
                                    <span className={cn(
                                        "px-2 py-1 rounded text-[10px] font-bold bg-opacity-20",
                                        getShiftWeight(item) === 2 ? "bg-purple-500 text-purple-400" : "bg-blue-500 text-blue-400"
                                    )}>
                                        {getShiftWeight(item)} {typeLabel.toUpperCase()}
                                    </span>
                                </td>
                                <td className="px-4 py-4 text-center font-bold text-secondary">
                                    {item.target > 0 ? item.target : <span className="opacity-20 italic">Não definida</span>}
                                </td>
                                <td className="px-4 py-4 text-center font-bold text-foreground">
                                    {item.effectiveCotas}
                                </td>
                                <td className={cn(
                                    "px-4 py-4 text-center font-black text-base",
                                    item.diff === 0 ? "text-success" : item.diff > 0 ? "text-primary" : "text-danger"
                                )}>
                                    {item.diff > 0 ? `+${item.diff}` : item.diff}
                                </td>
                                <td className="px-4 py-4 min-w-[180px]">
                                    <div className="space-y-2">
                                        <div className="flex items-center justify-between text-[10px] font-bold uppercase">
                                            <span className={cn(
                                                item.status === 'success' ? "text-success" : item.status === 'exceeded' ? "text-primary" : "text-warning"
                                            )}>
                                                {item.status === 'success' ? 'Meta Atingida' : item.status === 'exceeded' ? 'Meta Excedida' : 'Pendente'}
                                            </span>
                                            <span className="text-secondary">{Math.round(item.percent)}%</span>
                                        </div>
                                        <div className="w-full bg-[#333] h-1.5 rounded-full overflow-hidden">
                                            <div
                                                className={cn(
                                                    "h-full transition-all duration-500",
                                                    item.status === 'success' ? "bg-success shadow-[0_0_8px_rgba(34,197,94,0.4)]" :
                                                        item.status === 'exceeded' ? "bg-primary shadow-[0_0_8px_rgba(59,130,246,0.4)]" : "bg-warning shadow-[0_0_8px_rgba(234,179,8,0.4)]"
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
                {data.length === 0 && (
                    <div className="p-12 text-center text-secondary">
                        <BarChart3 className="mx-auto mb-4 opacity-10" size={48} />
                        <p>Nenhuma modalidade disponível para esta categoria.</p>
                    </div>
                )}
            </div>
        </div>
    );

    return (
        <div className="space-y-8 animate-fade-in p-2 pb-10">
            <div>
                <h2 className="text-2xl font-bold text-foreground uppercase tracking-tight">Conferência de Cotas</h2>
                <p className="text-secondary text-sm">Validando o efetivo planejado vs. escalado para <span className="text-primary font-bold uppercase">{monthLabel}</span></p>
            </div>

            {/* Cards de Resumo */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-sidebar border border-border/50 p-4 rounded-xl shadow-lg flex items-center gap-4 hover:border-primary/50 transition-colors">
                    <div className="p-3 bg-primary/10 rounded-lg text-primary">
                        <Target size={24} />
                    </div>
                    <div>
                        <p className="text-[10px] font-bold text-secondary uppercase tracking-widest text-shadow">Geral Planejado</p>
                        <p className="text-2xl font-black text-foreground">{globalStats.totalTarget}</p>
                    </div>
                </div>
                <div className="bg-sidebar border border-border/50 p-4 rounded-xl shadow-lg flex items-center gap-4 hover:border-success/50 transition-colors">
                    <div className="p-3 bg-success/10 rounded-lg text-success">
                        <TrendingUp size={24} />
                    </div>
                    <div>
                        <p className="text-[10px] font-bold text-secondary uppercase tracking-widest text-shadow">Geral Efetivado</p>
                        <p className="text-2xl font-black text-foreground">{globalStats.totalEffective}</p>
                    </div>
                </div>
                <div className="bg-sidebar border border-border/50 p-4 rounded-xl shadow-lg flex items-center gap-4 hover:border-purple-500/50 transition-colors">
                    <div className="p-3 bg-purple-500/10 rounded-lg text-purple-400">
                        <BarChart3 size={24} />
                    </div>
                    <div>
                        <p className="text-[10px] font-bold text-secondary uppercase tracking-widest text-shadow">Aproveitamento Global</p>
                        <p className="text-2xl font-black text-foreground">{globalStats.percent.toFixed(1)}%</p>
                    </div>
                </div>
            </div>

            <TableSection
                title="Plantões Extras (PJES)"
                icon={Shield}
                data={pjesCompliance}
                colorClass="text-primary"
                typeLabel="Cotas"
            />

            <TableSection
                title="Atividades de Diárias"
                icon={Coins}
                data={diariaCompliance}
                colorClass="text-amber-500"
                typeLabel="Diárias"
            />
        </div>
    );
};
