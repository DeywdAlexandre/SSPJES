import React, { useState, useEffect } from 'react';
import { settingsService } from '../../services';
import { Settings, GitBranch, Calendar, FastForward, Sliders, Shield, Check } from 'lucide-react';
import { cn } from '../../lib/utils';
import { useAuth } from '../../context/AuthContext';

interface SchedulingRules {
    day_off_priority: 'none' | 'first' | 'second';
    spacing_rule: 'distribute' | 'consecutive';
    consecutive_max: number;
    force_driver_balance: boolean;
    // Diárias Rules
    diaria_pjes_proximity?: 'stick' | 'avoid' | 'none';
}

const DEFAULT_RULES: SchedulingRules = {
    day_off_priority: 'first',
    spacing_rule: 'distribute',
    consecutive_max: 2,
    force_driver_balance: true,
    diaria_pjes_proximity: 'none'
};

export const PjesSchedulingRulesView = () => {
    const [rules, setRules] = useState<SchedulingRules>(DEFAULT_RULES);
    const [loading, setLoading] = useState(true);
    const { roles } = useAuth();
    const canEdit = roles.is_master || roles.module_pjes;

    useEffect(() => {
        loadRules();
    }, []);

    const loadRules = async () => {
        const settings = await settingsService.getAll();
        if (settings.scheduling_rules) {
            setRules({ ...DEFAULT_RULES, ...settings.scheduling_rules });
        }
        setLoading(false);
    };

    const handleUpdate = async (updates: Partial<SchedulingRules>) => {
        if (!canEdit) return;
        const newRules = { ...rules, ...updates };
        setRules(newRules);
        await settingsService.save('scheduling_rules', newRules);
    };

    if (loading) return <div className="p-8 text-secondary">Carregando regras...</div>;

    return (
        <div className="flex h-full gap-6">
            <div className="flex-1 bg-background border border-border rounded-xl flex flex-col overflow-hidden">
                <header className="p-6 border-b border-border bg-sidebar">
                    <h2 className="text-xl font-bold text-foreground flex items-center gap-2">
                        <Sliders className="text-primary" />
                        Regras de Escalamento (Heurísticas)
                    </h2>
                    <p className="text-sm text-secondary mt-1">
                        Defina como o robô deve tomar decisões quando houver múltiplos candidatos válidos ou conflitos de preferência.
                    </p>
                </header>

                <div className="p-8 overflow-y-auto space-y-12 max-w-4xl">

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
                            <div className="grid grid-cols-3 gap-4">
                                <button
                                    onClick={() => handleUpdate({ day_off_priority: 'first' })}
                                    disabled={!canEdit}
                                    className={cn(
                                        "p-4 rounded-lg border text-left transition-all hover:bg-surface-hover disabled:opacity-50 disabled:cursor-not-allowed",
                                        rules.day_off_priority === 'first' ? "bg-primary/10 border-primary" : "bg-sidebar border-transparent"
                                    )}
                                >
                                    <div className="font-bold text-foreground text-sm mb-1">1º Dia de Folga</div>
                                    <p className="text-[11px] text-secondary">Prioriza escalar no primeiro dia após o serviço ordinário.</p>
                                </button>
                                <button
                                    onClick={() => handleUpdate({ day_off_priority: 'second' })}
                                    disabled={!canEdit}
                                    className={cn(
                                        "p-4 rounded-lg border text-left transition-all hover:bg-surface-hover disabled:opacity-50 disabled:cursor-not-allowed",
                                        rules.day_off_priority === 'second' ? "bg-primary/10 border-primary" : "bg-sidebar border-transparent"
                                    )}
                                >
                                    <div className="font-bold text-foreground text-sm mb-1">2º Dia de Folga</div>
                                    <p className="text-[11px] text-secondary">Prioriza escalar no segundo dia, deixando o primeiro livre (descanso).</p>
                                </button>
                                <button
                                    onClick={() => handleUpdate({ day_off_priority: 'none' })}
                                    disabled={!canEdit}
                                    className={cn(
                                        "p-4 rounded-lg border text-left transition-all hover:bg-surface-hover disabled:opacity-50 disabled:cursor-not-allowed",
                                        rules.day_off_priority === 'none' ? "bg-primary/10 border-primary" : "bg-sidebar border-transparent"
                                    )}
                                >
                                    <div className="font-bold text-foreground text-sm mb-1">Indiferente</div>
                                    <p className="text-[11px] text-secondary">Não há preferência, o robô escolhe o dia com menor efetivo.</p>
                                </button>
                            </div>
                        </section>

                        {/* 2. Distribuição e Agrupamento */}
                        <section className="space-y-3">
                            <div className="flex items-center gap-2 text-sm font-bold text-foreground uppercase tracking-wider">
                                <GitBranch size={16} className="text-primary" />
                                Sequência e Agrupamento
                            </div>
                            <div className="p-6 bg-sidebar rounded-lg border border-border/50 space-y-6">

                                {/* Modo */}
                                <div>
                                    <label className="text-xs text-secondary font-bold uppercase mb-3 block">Estilo de Distribuição</label>
                                    <div className="flex gap-4">
                                        <button
                                            onClick={() => handleUpdate({ spacing_rule: 'distribute' })}
                                            disabled={!canEdit}
                                            className={cn(
                                                "flex-1 p-3 rounded border text-center text-sm font-bold transition-all disabled:opacity-50 disabled:cursor-not-allowed",
                                                rules.spacing_rule === 'distribute' ? "bg-primary text-white border-primary" : "bg-surface text-secondary border-border hover:border-primary/50"
                                            )}
                                        >
                                            Espalhar (Alternar Dias)
                                        </button>
                                        <button
                                            onClick={() => handleUpdate({ spacing_rule: 'consecutive' })}
                                            disabled={!canEdit}
                                            className={cn(
                                                "flex-1 p-3 rounded border text-center text-sm font-bold transition-all disabled:opacity-50 disabled:cursor-not-allowed",
                                                rules.spacing_rule === 'consecutive' ? "bg-primary text-white border-primary" : "bg-surface text-secondary border-border hover:border-primary/50"
                                            )}
                                        >
                                            Agrupar (Consecutivos)
                                        </button>
                                    </div>
                                    <p className="text-[10px] text-secondary mt-2 italic">
                                        {rules.spacing_rule === 'distribute'
                                            ? "O robô tentará evitar que o policial trabalhe dias seguidos."
                                            : "O robô tentará agendar os serviços em dias seguidos nas folgas, se possível."}
                                    </p>
                                </div>

                                {/* Limite Consecutivo */}
                                {rules.spacing_rule === 'consecutive' && (
                                    <div className="animate-in slide-in-from-top-2">
                                        <label className="text-xs text-secondary font-bold uppercase mb-2 block">Máximo de Dias Consecutivos</label>
                                        <div className="flex items-center gap-4">
                                            <button
                                                onClick={() => handleUpdate({ consecutive_max: Math.max(1, rules.consecutive_max - 1) })}
                                                disabled={!canEdit}
                                                className="w-8 h-8 rounded bg-surface border border-border flex items-center justify-center hover:text-foreground text-secondary disabled:opacity-50 disabled:cursor-not-allowed"
                                            >
                                                -
                                            </button>
                                            <span className="text-xl font-bold text-foreground">{rules.consecutive_max}</span>
                                            <button
                                                onClick={() => handleUpdate({ consecutive_max: rules.consecutive_max + 1 })}
                                                disabled={!canEdit}
                                                className="w-8 h-8 rounded bg-surface border border-border flex items-center justify-center hover:text-foreground text-secondary disabled:opacity-50 disabled:cursor-not-allowed"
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
                    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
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
                            <div className="grid grid-cols-3 gap-4">
                                <button
                                    onClick={() => handleUpdate({ diaria_pjes_proximity: 'stick' })}
                                    disabled={!canEdit}
                                    className={cn(
                                        "p-4 rounded-lg border text-left transition-all hover:bg-surface-hover disabled:opacity-50 disabled:cursor-not-allowed",
                                        rules.diaria_pjes_proximity === 'stick' ? "bg-amber-500/10 border-amber-500" : "bg-sidebar border-transparent"
                                    )}
                                >
                                    <div className="font-bold text-foreground text-sm mb-1">Concentrar</div>
                                    <p className="text-[11px] text-secondary">Prioriza lançar diária no mesmo dia que já houver PJES.</p>
                                </button>
                                <button
                                    onClick={() => handleUpdate({ diaria_pjes_proximity: 'avoid' })}
                                    disabled={!canEdit}
                                    className={cn(
                                        "p-4 rounded-lg border text-left transition-all hover:bg-surface-hover disabled:opacity-50 disabled:cursor-not-allowed",
                                        rules.diaria_pjes_proximity === 'avoid' ? "bg-amber-500/10 border-amber-500" : "bg-sidebar border-transparent"
                                    )}
                                >
                                    <div className="font-bold text-foreground text-sm mb-1">Evitar Mesmos Dias</div>
                                    <p className="text-[11px] text-secondary">Prefere dias livres para as diárias, distribuindo melhor a carga de trabalho.</p>
                                </button>
                                <button
                                    onClick={() => handleUpdate({ diaria_pjes_proximity: 'none' })}
                                    disabled={!canEdit}
                                    className={cn(
                                        "p-4 rounded-lg border text-left transition-all hover:bg-surface-hover disabled:opacity-50 disabled:cursor-not-allowed",
                                        rules.diaria_pjes_proximity === 'none' ? "bg-amber-500/10 border-amber-500" : "bg-sidebar border-transparent"
                                    )}
                                >
                                    <div className="font-bold text-foreground text-sm mb-1">Indiferente</div>
                                    <p className="text-[11px] text-secondary">O dia do PJES não influencia na decisão do robô para as diárias.</p>
                                </button>
                            </div>
                        </section>
                    </div>

                </div>
            </div>
        </div>
    );
};
