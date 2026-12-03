import { useMemo } from 'react';
import { Layers, Check } from 'lucide-react';
import {
    MonthlyRoster,
    TargetGroup,
    TargetGroupMode,
    normalizeServiceTitle,
    normalizeTargetGroup,
    normalizeTargetGroupMode,
    normalizeTargetServiceTitles,
} from '../../../types';
import { cn } from '../../../lib/utils';

interface ModalityTargetGroupCardProps {
    targetGroupMode?: TargetGroupMode;
    targetGroup?: TargetGroup;
    targetServiceTitles?: string[];
    activeRoster?: MonthlyRoster | null;
    isDiaria?: boolean;
    canEdit: boolean;
    onChange: (updates: {
        target_group_mode?: TargetGroupMode;
        target_group?: TargetGroup;
        target_service_titles?: string[];
    }) => void;
}

const MODE_OPTIONS: Array<{ value: TargetGroupMode; title: string; description: string }> = [
    {
        value: 'NONE',
        title: 'Todos (Sem Restrição)',
        description: 'Qualquer voluntário pode concorrer igualmente.',
    },
    {
        value: 'PRIORITY',
        title: 'Priorizar Grupo',
        description: 'Dá forte preferência ao grupo/serviço; completa com outros se faltar.',
    },
    {
        value: 'EXCLUSIVE',
        title: 'Exclusivo do Grupo',
        description: 'Somente integrantes do grupo/serviço selecionado podem ser escalados.',
    },
];

const GROUP_OPTIONS: Array<{ value: TargetGroup; label: string }> = [
    { value: 'EXPEDIENTE', label: 'Expediente' },
    { value: 'OPERACIONAL', label: 'Operacional' },
    { value: 'OFICIAIS', label: 'Oficiais' },
    { value: 'ALL', label: 'Qualquer Grupo' },
];

export const ModalityTargetGroupCard = ({
    targetGroupMode,
    targetGroup,
    targetServiceTitles,
    activeRoster,
    isDiaria = false,
    canEdit,
    onChange,
}: ModalityTargetGroupCardProps) => {
    const mode = normalizeTargetGroupMode(targetGroupMode);
    const group = normalizeTargetGroup(targetGroup);
    const selectedTitles = useMemo(
        () => normalizeTargetServiceTitles(targetServiceTitles),
        [targetServiceTitles]
    );

    const availableServices = useMemo(() => {
        const list: Array<{ normTitle: string; displayTitle: string; type: string }> = [];
        const seen = new Set<string>();

        if (activeRoster?.services) {
            for (const svc of activeRoster.services) {
                if (group !== 'ALL' && svc.type !== group) continue;
                const norm = normalizeServiceTitle(svc.title);
                if (!norm || seen.has(norm)) continue;
                seen.add(norm);
                list.push({
                    normTitle: norm,
                    displayTitle: svc.title.trim() || norm,
                    type: svc.type,
                });
            }
        }

        // Mantém visíveis eventuais títulos já salvos mesmo sem escala ordinária carregada no mês atual
        for (const saved of selectedTitles) {
            if (!seen.has(saved)) {
                seen.add(saved);
                list.push({
                    normTitle: saved,
                    displayTitle: saved,
                    type: group,
                });
            }
        }

        return list.sort((a, b) => a.displayTitle.localeCompare(b.displayTitle, 'pt-BR'));
    }, [activeRoster, group, selectedTitles]);

    const handleModeSelect = (nextMode: TargetGroupMode) => {
        if (!canEdit) return;
        if (nextMode === 'NONE') {
            onChange({
                target_group_mode: 'NONE',
                target_group: 'ALL',
                target_service_titles: [],
            });
            return;
        }
        onChange({
            target_group_mode: nextMode,
            target_group: group === 'ALL' ? 'EXPEDIENTE' : group,
        });
    };

    const handleGroupSelect = (nextGroup: TargetGroup) => {
        if (!canEdit) return;
        onChange({
            target_group: nextGroup,
            target_service_titles: [],
        });
    };

    const toggleServiceTitle = (normTitle: string) => {
        if (!canEdit) return;
        const exists = selectedTitles.includes(normTitle);
        const next = exists
            ? selectedTitles.filter((t) => t !== normTitle)
            : [...selectedTitles, normTitle];
        onChange({ target_service_titles: next });
    };

    const accentBorder = isDiaria ? 'border-amber-500/60 bg-amber-500/12' : 'border-primary/60 bg-primary/12';
    const accentDot = isDiaria ? 'bg-amber-500 border-amber-500 text-white' : 'bg-primary border-primary text-white';
    const accentPill = isDiaria
        ? 'bg-amber-500 text-white border-amber-500'
        : 'bg-primary text-white border-primary';

    return (
        <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-bold text-foreground uppercase tracking-wider">
                    <Layers size={16} className={cn(isDiaria ? 'text-amber-500' : 'text-primary')} />
                    Público-Alvo / Grupo da Escala
                </div>
                <span className="text-[11px] text-secondary">
                    Opcional: priorize ou restrinja a um grupo ou serviço da Escala Ordinária
                </span>
            </div>

            <div className="p-4 bg-elevated/60 rounded-xl border border-border space-y-4">
                {/* 1. Modo */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                    {MODE_OPTIONS.map((opt) => {
                        const isSelected = mode === opt.value;
                        return (
                            <button
                                key={opt.value}
                                type="button"
                                disabled={!canEdit}
                                onClick={() => handleModeSelect(opt.value)}
                                className={cn(
                                    'text-left p-3 rounded-lg border flex items-start gap-2.5 transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed',
                                    isSelected
                                        ? accentBorder
                                        : 'bg-surface/60 border-border hover:bg-surface-hover'
                                )}
                            >
                                <span
                                    className={cn(
                                        'mt-0.5 w-4 h-4 rounded-full border flex items-center justify-center shrink-0 transition-colors',
                                        isSelected ? accentDot : 'border-secondary bg-surface'
                                    )}
                                >
                                    {isSelected && <Check size={10} />}
                                </span>
                                <div className="min-w-0 flex-1">
                                    <span
                                        className={cn(
                                            'block text-xs font-bold leading-tight',
                                            isSelected ? 'text-foreground' : 'text-secondary'
                                        )}
                                    >
                                        {opt.title}
                                    </span>
                                    <span className="block text-[11px] text-secondary mt-0.5 leading-snug">
                                        {opt.description}
                                    </span>
                                </div>
                            </button>
                        );
                    })}
                </div>

                {/* 2. Grupo e Serviços Específicos */}
                {mode !== 'NONE' && (
                    <div className="pt-3 border-t border-border/60 space-y-4 animate-fade-in">
                        <div className="space-y-2">
                            <label className="text-[11px] font-bold text-secondary uppercase tracking-wider block">
                                Grupo da Escala Ordinária
                            </label>
                            <div className="flex flex-wrap gap-2">
                                {GROUP_OPTIONS.map((opt) => {
                                    const active = group === opt.value;
                                    return (
                                        <button
                                            key={opt.value}
                                            type="button"
                                            disabled={!canEdit}
                                            onClick={() => handleGroupSelect(opt.value)}
                                            className={cn(
                                                'px-3 py-1.5 rounded-lg border text-xs font-bold transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed',
                                                active
                                                    ? accentPill
                                                    : 'bg-surface text-secondary border-border hover:border-primary/40 hover:text-foreground'
                                            )}
                                        >
                                            {opt.label}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        <div className="space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <label className="text-[11px] font-bold text-secondary uppercase tracking-wider">
                                    Serviço Específico da Escala Ordinária
                                </label>
                                <span className="text-[10px] text-secondary">
                                    {selectedTitles.length === 0
                                        ? 'Aplicado a todo o grupo selecionado'
                                        : `${selectedTitles.length} serviço(s) selecionado(s)`}
                                </span>
                            </div>

                            <div className="flex flex-wrap gap-2">
                                <button
                                    type="button"
                                    disabled={!canEdit}
                                    onClick={() => onChange({ target_service_titles: [] })}
                                    className={cn(
                                        'px-3 py-1.5 rounded-lg border text-xs font-semibold transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed',
                                        selectedTitles.length === 0
                                            ? accentPill
                                            : 'bg-surface text-secondary border-border hover:text-foreground'
                                    )}
                                >
                                    Global (Todo o Grupo)
                                </button>

                                {availableServices.map((svc) => {
                                    const isChecked = selectedTitles.includes(svc.normTitle);
                                    return (
                                        <button
                                            key={svc.normTitle}
                                            type="button"
                                            disabled={!canEdit}
                                            onClick={() => toggleServiceTitle(svc.normTitle)}
                                            className={cn(
                                                'px-3 py-1.5 rounded-lg border text-xs font-semibold transition-all inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed',
                                                isChecked
                                                    ? accentBorder + ' text-foreground font-bold'
                                                    : 'bg-surface text-secondary border-border hover:text-foreground'
                                            )}
                                        >
                                            {isChecked && <Check size={12} className={isDiaria ? 'text-amber-500' : 'text-primary'} />}
                                            <span>{svc.displayTitle}</span>
                                        </button>
                                    );
                                })}
                            </div>

                            {availableServices.length === 0 && (
                                <p className="text-[11px] text-secondary italic">
                                    Nenhum serviço de {group.toLowerCase()} encontrado na Escala Ordinária do mês selecionado. Quando houver, aparecerão aqui para seleção específica.
                                </p>
                            )}
                        </div>
                    </div>
                )}
            </div>
        </section>
    );
};
