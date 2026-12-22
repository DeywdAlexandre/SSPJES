import { useEffect, useRef, useState } from 'react';
import { Cloud, Layers, Monitor, Palette, RotateCcw } from 'lucide-react';
import { useGradeDisplayConfig } from '../../../hooks/useGradeDisplayConfig';
import {
    GRADE_COLOR_PRESETS,
    GRADE_GROUP_COLOR_META,
    GradeColorSlot,
    GradeGroupColorMeta,
    hexToRgba,
} from '../../../logic/gradeDisplayConfig';
import { confirmDialog, toast } from '../../../lib/feedback';
import { cn } from '../../../lib/utils';

interface GradeDisplaySettingsCardProps {
    canSyncCloud: boolean;
}

const SECTION_META: {
    id: GradeGroupColorMeta['section'];
    title: string;
    note?: string;
}[] = [
    { id: 'PRINCIPAIS', title: 'Grupos Principais' },
    {
        id: 'GTS',
        title: 'GTs por Dia de Serviço',
        note: 'Dias 5 em diante repetem automaticamente este ciclo de 4 cores (Dia 5 = Dia 1, Dia 6 = Dia 2...).',
    },
    { id: 'OUTROS', title: 'Outros' },
];

export const GradeDisplaySettingsCard = ({ canSyncCloud }: GradeDisplaySettingsCardProps) => {
    const { config, updateConfig, resetConfig } = useGradeDisplayConfig();
    const [syncHint, setSyncHint] = useState<'idle' | 'saving' | 'synced' | 'local'>('idle');
    const debounceRef = useRef<number | null>(null);

    useEffect(() => {
        return () => {
            if (debounceRef.current !== null) {
                window.clearTimeout(debounceRef.current);
            }
        };
    }, []);

    const persistChange = (
        next: typeof config,
        { debounceCloud = false }: { debounceCloud?: boolean } = {}
    ) => {
        if (debounceRef.current !== null) {
            window.clearTimeout(debounceRef.current);
            debounceRef.current = null;
        }

        if (!canSyncCloud) {
            void updateConfig(next, false);
            setSyncHint('local');
            return;
        }

        if (debounceCloud) {
            void updateConfig(next, false);
            setSyncHint('saving');
            debounceRef.current = window.setTimeout(() => {
                debounceRef.current = null;
                void updateConfig(next, true).then(({ syncedToCloud }) => {
                    setSyncHint(syncedToCloud ? 'synced' : 'local');
                });
            }, 350);
            return;
        }

        setSyncHint('saving');
        void updateConfig(next, true).then(({ syncedToCloud }) => {
            setSyncHint(syncedToCloud ? 'synced' : 'local');
        });
    };

    const handleToggleDividers = () => {
        persistChange({
            ...config,
            showGroupDividers: !config.showGroupDividers,
        });
    };

    const handleToggleColors = () => {
        if (!config.showGroupDividers) return;
        persistChange({
            ...config,
            showGroupColors: !config.showGroupColors,
        });
    };

    const handleSelectColor = (slot: GradeColorSlot, hex: string, fromPicker = false) => {
        persistChange(
            {
                ...config,
                groupColors: {
                    ...config.groupColors,
                    [slot]: hex.toLowerCase(),
                },
            },
            { debounceCloud: fromPicker }
        );
    };

    const handleReset = async () => {
        const confirmed = await confirmDialog({
            title: 'Restaurar Padrão da Grade PJES',
            message:
                'Deseja restaurar a exibição das divisórias e todas as cores dos grupos da Grade PJES para os valores padrão?',
            confirmLabel: 'Restaurar',
            variant: 'warning',
        });
        if (!confirmed) return;

        if (debounceRef.current !== null) {
            window.clearTimeout(debounceRef.current);
            debounceRef.current = null;
        }
        const { syncedToCloud } = await resetConfig(canSyncCloud);
        setSyncHint(syncedToCloud ? 'synced' : 'local');
        toast.info('Divisórias e cores da Grade PJES restauradas para o padrão.');
    };

    const colorsInteractive = config.showGroupDividers && config.showGroupColors;

    return (
        <section className="card-panel p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                    <div className="p-2.5 bg-primary/10 rounded-xl text-primary shrink-0">
                        <Layers size={20} />
                    </div>
                    <div>
                        <h2 className="text-base font-bold text-foreground">
                            Grade PJES — Agrupamento e Cores
                        </h2>
                        <p className="text-xs text-secondary mt-0.5 leading-relaxed">
                            Exibe barras divisórias na ordem: <strong>Expediente</strong> →{' '}
                            <strong>Graduados de Operações</strong> →{' '}
                            <strong>Motoristas, Comando e Subcomando</strong> →{' '}
                            <strong>Malhas da Lei</strong> → <strong>GATI</strong> →{' '}
                            <strong>GTs por dia</strong> (e, ao final, sem escala ordinária e
                            efetivo externo).
                        </p>
                    </div>
                </div>

                {syncHint !== 'idle' && (
                    <span
                        className={cn(
                            'badge-pill border text-[10px] font-semibold',
                            syncHint === 'synced'
                                ? 'bg-emerald-500/15 text-emerald-500 border-emerald-500/25'
                                : syncHint === 'saving'
                                ? 'bg-blue-500/15 text-blue-500 border-blue-500/25'
                                : 'bg-surface border-border text-secondary'
                        )}
                    >
                        {syncHint === 'synced'
                            ? 'Sincronizado'
                            : syncHint === 'saving'
                            ? 'Salvando...'
                            : 'Salvo neste navegador'}
                    </span>
                )}
            </div>

            {/* Toggles */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                    type="button"
                    role="switch"
                    aria-checked={config.showGroupDividers}
                    onClick={handleToggleDividers}
                    className={cn(
                        'p-4 rounded-xl border text-left flex items-center justify-between gap-3 transition-all cursor-pointer',
                        config.showGroupDividers
                            ? 'border-primary/40 bg-primary/5'
                            : 'border-border bg-elevated hover:bg-surface-hover'
                    )}
                >
                    <div className="min-w-0">
                        <div className="text-sm font-bold text-foreground">
                            Mostrar divisões por grupo
                        </div>
                        <div className="text-xs text-secondary mt-0.5">
                            Agrupa e insere barras com o nome de cada seção na Grade PJES.
                        </div>
                    </div>
                    <span
                        className={cn(
                            'w-10 h-6 rounded-full p-0.5 transition-colors shrink-0 flex items-center',
                            config.showGroupDividers ? 'bg-primary justify-end' : 'bg-slate-600/60 justify-start'
                        )}
                    >
                        <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
                    </span>
                </button>

                <button
                    type="button"
                    role="switch"
                    aria-checked={config.showGroupColors}
                    disabled={!config.showGroupDividers}
                    onClick={handleToggleColors}
                    className={cn(
                        'p-4 rounded-xl border text-left flex items-center justify-between gap-3 transition-all',
                        !config.showGroupDividers
                            ? 'opacity-50 cursor-not-allowed border-border bg-elevated'
                            : config.showGroupColors
                            ? 'border-primary/40 bg-primary/5 cursor-pointer'
                            : 'border-border bg-elevated hover:bg-surface-hover cursor-pointer'
                    )}
                >
                    <div className="min-w-0">
                        <div className="text-sm font-bold text-foreground flex items-center gap-1.5">
                            <Palette size={14} className="text-primary shrink-0" />
                            <span>Cores sutis entre grupos</span>
                        </div>
                        <div className="text-xs text-secondary mt-0.5">
                            Aplica tonalidade leve nas divisórias e linhas de cada grupo.
                        </div>
                    </div>
                    <span
                        className={cn(
                            'w-10 h-6 rounded-full p-0.5 transition-colors shrink-0 flex items-center',
                            config.showGroupColors && config.showGroupDividers
                                ? 'bg-primary justify-end'
                                : 'bg-slate-600/60 justify-start'
                        )}
                    >
                        <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
                    </span>
                </button>
            </div>

            {/* Paleta de cores */}
            {colorsInteractive && (
                <div className="space-y-5 pt-1">
                    {SECTION_META.map((section) => {
                        const items = GRADE_GROUP_COLOR_META.filter(
                            (m) => m.section === section.id
                        );
                        return (
                            <div key={section.id} className="space-y-2.5">
                                <div>
                                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-secondary">
                                        {section.title}
                                    </h3>
                                    {section.note && (
                                        <p className="text-[11px] text-secondary/80 mt-0.5">
                                            {section.note}
                                        </p>
                                    )}
                                </div>

                                <div className="divide-y divide-border/60 rounded-xl border border-border overflow-hidden bg-elevated/40">
                                    {items.map((item) => {
                                        const hex = config.groupColors[item.slot];
                                        return (
                                            <div
                                                key={item.slot}
                                                className="p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                                            >
                                                <div className="flex-1 min-w-0">
                                                    <div
                                                        className="px-2.5 py-1.5 rounded-md flex items-center gap-2 border border-border/50"
                                                        style={{
                                                            backgroundColor: 'var(--bg-elevated)',
                                                            backgroundImage: `linear-gradient(${hexToRgba(hex, 0.14)}, ${hexToRgba(hex, 0.14)})`,
                                                            borderLeft: `3px solid ${hex}`,
                                                        }}
                                                    >
                                                        <span
                                                            className="w-2 h-2 rounded-full shrink-0"
                                                            style={{ backgroundColor: hex }}
                                                        />
                                                        <span className="text-[11px] font-extrabold uppercase tracking-wider text-foreground truncate">
                                                            {item.label}
                                                        </span>
                                                    </div>
                                                    <p className="text-[11px] text-secondary mt-1 pl-1">
                                                        {item.description}
                                                    </p>
                                                </div>

                                                <div className="flex flex-wrap items-center gap-2 shrink-0">
                                                    <div className="flex items-center gap-1">
                                                        {GRADE_COLOR_PRESETS.map((preset) => {
                                                            const active =
                                                                hex.toLowerCase() ===
                                                                preset.toLowerCase();
                                                            return (
                                                                <button
                                                                    key={preset}
                                                                    type="button"
                                                                    title={`Usar cor ${preset}`}
                                                                    aria-label={`Selecionar cor ${preset} para ${item.label}`}
                                                                    onClick={() =>
                                                                        handleSelectColor(
                                                                            item.slot,
                                                                            preset,
                                                                            false
                                                                        )
                                                                    }
                                                                    className={cn(
                                                                        'w-5 h-5 rounded-full transition-transform cursor-pointer border',
                                                                        active
                                                                            ? 'scale-110 ring-2 ring-foreground/60 border-white'
                                                                            : 'border-black/20 hover:scale-110'
                                                                    )}
                                                                    style={{
                                                                        backgroundColor: preset,
                                                                    }}
                                                                />
                                                            );
                                                        })}
                                                    </div>

                                                    <label className="flex items-center gap-1.5 px-2 py-1 rounded-lg border border-border bg-surface cursor-pointer">
                                                        <input
                                                            type="color"
                                                            value={hex}
                                                            onChange={(e) =>
                                                                handleSelectColor(
                                                                    item.slot,
                                                                    e.target.value,
                                                                    true
                                                                )
                                                            }
                                                            aria-label={`Escolher cor personalizada para ${item.label}`}
                                                            className="w-5 h-5 rounded cursor-pointer border-0 bg-transparent p-0"
                                                        />
                                                        <span className="font-mono text-[11px] text-secondary uppercase">
                                                            {hex}
                                                        </span>
                                                    </label>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {/* Rodapé */}
            <div className="pt-3 border-t border-border/60 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs text-secondary">
                    {canSyncCloud ? (
                        <>
                            <Cloud size={14} className="text-primary shrink-0" />
                            <span>
                                As alterações são salvas localmente e sincronizadas na nuvem para
                                todos os usuários.
                            </span>
                        </>
                    ) : (
                        <>
                            <Monitor size={14} className="text-secondary shrink-0" />
                            <span>
                                Modo visualização: suas preferências ficam salvas apenas neste
                                navegador.
                            </span>
                        </>
                    )}
                </div>

                <button
                    type="button"
                    onClick={handleReset}
                    className="btn-secondary text-xs py-1.5 px-3"
                >
                    <RotateCcw size={14} />
                    Restaurar Padrão
                </button>
            </div>
        </section>
    );
};
