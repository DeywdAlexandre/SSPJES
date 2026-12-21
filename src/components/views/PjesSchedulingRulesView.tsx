import React, { useState, useEffect } from 'react';
import { settingsService } from '../../services';
import { Settings, GitBranch, Calendar, FastForward, Sliders, Shield, Check } from 'lucide-react';
import { cn } from '../../lib/utils';
import { useAuth } from '../../context/AuthContext';
import { PageHeader } from '../ui/PageHeader';
import {
    DEFAULT_SCHEDULING_RULES,
    MonthlySchedulingRules as SchedulingRules,
    formatMonthIsoLabel,
    resolveMonthlySchedulingRules,
    schedulingRulesSettingKey,
} from '../../logic/monthlyModalities';

interface PjesSchedulingRulesViewProps {
    currentMonth: string;
}

export const PjesSchedulingRulesView = ({ currentMonth }: PjesSchedulingRulesViewProps) => {
    const [rules, setRules] = useState<SchedulingRules>(DEFAULT_SCHEDULING_RULES);
    const [ruleSource, setRuleSource] = useState<'month' | 'inherited' | 'default'>('default');
    const [inheritedFrom, setInheritedFrom] = useState<string | undefined>(undefined);
    const [loading, setLoading] = useState(true);
    const { canEditTab } = useAuth();
    const canEdit = canEditTab('pjes-rules');

    useEffect(() => {
        loadRules();
    }, [currentMonth]);

    const loadRules = async () => {
        setLoading(true);
        const settings = await settingsService.getAll();
        const resolved = resolveMonthlySchedulingRules(settings, currentMonth);
        setRules(resolved.rules);
        setRuleSource(resolved.source);
        setInheritedFrom(resolved.inheritedFrom);
        setLoading(false);
    };

    const handleUpdate = async (updates: Partial<SchedulingRules>) => {
        if (!canEdit) return;
        const newRules = { ...rules, ...updates };
        setRules(newRules);
        setRuleSource('month');
        setInheritedFrom(undefined);
        await settingsService.save(schedulingRulesSettingKey(currentMonth), newRules);
    };

    if (loading) return <div className="p-8 text-secondary">Carregando regras...</div>;

    return (
        <div className="space-y-6 animate-fade-in pb-10">
            <PageHeader
                icon={<Sliders size={22} />}
                title="Regras de Escalamento (Heurísticas)"
                badge={formatMonthIsoLabel(currentMonth)}
                subtitle="Regras salvas por mês. Ao abrir um mês novo, herda automaticamente a configuração do mês anterior."
            />

            {ruleSource === 'inherited' && (
                <div className="max-w-5xl px-4 py-3 rounded-xl border border-amber-500/30 bg-amber-500/10 text-xs text-amber-300">
                    Exibindo regras herdadas de{' '}
                    <strong>{inheritedFrom ? formatMonthIsoLabel(inheritedFrom) : 'mês anterior'}</strong>. Qualquer alteração feita aqui ficará salva apenas para{' '}
                    <strong>{formatMonthIsoLabel(currentMonth)}</strong>.
                </div>
            )}

            <div className="card-panel p-6 sm:p-8 space-y-10 max-w-5xl">

                {/* SEÇÃO PJES */}
                <div className="space-y-8">
                    <div className="flex items-center gap-4">
                        <h3 className="text-xs font-bold text-primary uppercase tracking-widest whitespace-nowrap">Configurações PJES</h3>
                        <div className="h-px bg-primary/20 w-full" />
                    </div>

                    {/* 1. Prioridade de Folga */}
                    <section className="space-y-3">
                        <div className="flex items-center gap-2 text-sm font-bold text-foreground uppercase tracking-wider">
                            <Calendar size={16} className="text-primary" />
                            Prioridade no Dia de Folga
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                            <button
                                onClick={() => handleUpdate({ day_off_priority: 'first' })}
                                disabled={!canEdit}
                                className={cn(
                                    "p-4 rounded-xl border text-left transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed",
                                    rules.day_off_priority === 'first'
                                        ? "bg-primary/10 border-primary shadow-sm"
                                        : "bg-elevated border-border hover:border-primary/40 hover:bg-surface-hover"
                                )}
                            >
                                <div className="font-bold text-foreground text-sm mb-1">1º Dia de Folga</div>
                                <p className="text-xs text-secondary">Prioriza escalar no primeiro dia após o serviço ordinário.</p>
                            </button>
                            <button
                                onClick={() => handleUpdate({ day_off_priority: 'second' })}
                                disabled={!canEdit}
                                className={cn(
                                    "p-4 rounded-xl border text-left transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed",
                                    rules.day_off_priority === 'second'
                                        ? "bg-primary/10 border-primary shadow-sm"
                                        : "bg-elevated border-border hover:border-primary/40 hover:bg-surface-hover"
                                )}
                            >
                                <div className="font-bold text-foreground text-sm mb-1">2º Dia de Folga</div>
                                <p className="text-xs text-secondary">Prioriza escalar no segundo dia, deixando o primeiro livre (descanso).</p>
                            </button>
                            <button
                                onClick={() => handleUpdate({ day_off_priority: 'none' })}
                                disabled={!canEdit}
                                className={cn(
                                    "p-4 rounded-xl border text-left transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed",
                                    rules.day_off_priority === 'none'
                                        ? "bg-primary/10 border-primary shadow-sm"
                                        : "bg-elevated border-border hover:border-primary/40 hover:bg-surface-hover"
                                )}
                            >
                                <div className="font-bold text-foreground text-sm mb-1">Indiferente</div>
                                <p className="text-xs text-secondary">Não há preferência, o robô escolhe o dia com menor efetivo.</p>
                            </button>
                        </div>
                    </section>

                    {/* 2. Distribuição e Agrupamento */}
                    <section className="space-y-3">
                        <div className="flex items-center gap-2 text-sm font-bold text-foreground uppercase tracking-wider">
                            <GitBranch size={16} className="text-primary" />
                            Sequência e Agrupamento
                        </div>
                        <div className="p-5 sm:p-6 bg-elevated/60 rounded-xl border border-border space-y-6">

                            {/* Modo */}
                            <div>
                                <label className="text-xs text-secondary font-bold uppercase mb-3 block">Estilo de Distribuição</label>
                                <div className="flex flex-col sm:flex-row gap-3">
                                    <button
                                        onClick={() => handleUpdate({ spacing_rule: 'distribute' })}
                                        disabled={!canEdit}
                                        className={cn(
                                            "flex-1 p-3 rounded-lg border text-center text-sm font-bold transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed",
                                            rules.spacing_rule === 'distribute'
                                                ? "bg-primary text-white border-primary shadow-sm"
                                                : "bg-surface text-secondary border-border hover:border-primary/40 hover:text-foreground"
                                        )}
                                    >
                                        Espalhar (Alternar Dias)
                                    </button>
                                    <button
                                        onClick={() => handleUpdate({ spacing_rule: 'consecutive' })}
                                        disabled={!canEdit}
                                        className={cn(
                                            "flex-1 p-3 rounded-lg border text-center text-sm font-bold transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed",
                                            rules.spacing_rule === 'consecutive'
                                                ? "bg-primary text-white border-primary shadow-sm"
                                                : "bg-surface text-secondary border-border hover:border-primary/40 hover:text-foreground"
                                        )}
                                    >
                                        Agrupar (Consecutivos)
                                    </button>
                                </div>
                                <p className="text-xs text-secondary mt-2.5 italic">
                                    {rules.spacing_rule === 'distribute'
                                        ? "O robô tentará evitar que o policial trabalhe dias seguidos."
                                        : "O robô tentará agendar os serviços em dias seguidos nas folgas, se possível."}
                                </p>
                            </div>

                            {/* Limite Consecutivo */}
                            {rules.spacing_rule === 'consecutive' && (
                                <div className="animate-fade-in">
                                    <label className="text-xs text-secondary font-bold uppercase mb-2 block">Máximo de Dias Consecutivos</label>
                                    <div className="flex items-center gap-4">
                                        <button
                                            onClick={() => handleUpdate({ consecutive_max: Math.max(1, rules.consecutive_max - 1) })}
                                            disabled={!canEdit}
                                            className="btn-secondary !p-0 w-9 h-9 font-bold"
                                        >
                                            -
                                        </button>
                                        <span className="text-xl font-bold font-mono tabular-nums text-foreground">{rules.consecutive_max}</span>
                                        <button
                                            onClick={() => handleUpdate({ consecutive_max: rules.consecutive_max + 1 })}
                                            disabled={!canEdit}
                                            className="btn-secondary !p-0 w-9 h-9 font-bold"
                                        >
                                            +
                                        </button>
                                        <span className="text-xs text-secondary">dias seguidos de PJES</span>
                                    </div>
                                </div>
                            )}

                        </div>
                    </section>
                </div>

                {/* SEÇÃO DIÁRIAS */}
                <div className="space-y-6 animate-fade-in">
                    <div className="flex items-center gap-4">
                        <h3 className="text-xs font-bold text-amber-500 uppercase tracking-widest whitespace-nowrap">Configurações Diárias</h3>
                        <div className="h-px bg-amber-500/20 w-full" />
                    </div>

                    <section className="space-y-3">
                        <div className="flex items-center gap-2 text-sm font-bold text-foreground uppercase tracking-wider">
                            <GitBranch size={16} className="text-amber-500" />
                            Proximidade com PJES
                        </div>
                        <p className="text-xs text-secondary mb-4">
                            Defina se o robô deve tentar concentrar diárias nos mesmos dias que o policial já possui PJES (respeitando compatibilidade de horário).
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                            <button
                                onClick={() => handleUpdate({ diaria_pjes_proximity: 'stick' })}
                                disabled={!canEdit}
                                className={cn(
                                    "p-4 rounded-xl border text-left transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed",
                                    rules.diaria_pjes_proximity === 'stick'
                                        ? "bg-amber-500/10 border-amber-500 shadow-sm"
                                        : "bg-elevated border-border hover:border-amber-500/40 hover:bg-surface-hover"
                                )}
                            >
                                <div className="font-bold text-foreground text-sm mb-1">Concentrar</div>
                                <p className="text-xs text-secondary">Prioriza lançar diária no mesmo dia que já houver PJES.</p>
                            </button>
                            <button
                                onClick={() => handleUpdate({ diaria_pjes_proximity: 'avoid' })}
                                disabled={!canEdit}
                                className={cn(
                                    "p-4 rounded-xl border text-left transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed",
                                    rules.diaria_pjes_proximity === 'avoid'
                                        ? "bg-amber-500/10 border-amber-500 shadow-sm"
                                        : "bg-elevated border-border hover:border-amber-500/40 hover:bg-surface-hover"
                                )}
                            >
                                <div className="font-bold text-foreground text-sm mb-1">Evitar Mesmos Dias</div>
                                <p className="text-xs text-secondary">Prefere dias livres para as diárias, distribuindo melhor a carga de trabalho.</p>
                            </button>
                            <button
                                onClick={() => handleUpdate({ diaria_pjes_proximity: 'none' })}
                                disabled={!canEdit}
                                className={cn(
                                    "p-4 rounded-xl border text-left transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed",
                                    rules.diaria_pjes_proximity === 'none'
                                        ? "bg-amber-500/10 border-amber-500 shadow-sm"
                                        : "bg-elevated border-border hover:border-amber-500/40 hover:bg-surface-hover"
                                )}
                            >
                                <div className="font-bold text-foreground text-sm mb-1">Indiferente</div>
                                <p className="text-xs text-secondary">O dia do PJES não influencia na decisão do robô para as diárias.</p>
                            </button>
                        </div>
                    </section>
                </div>

            </div>
        </div>
    );
};
