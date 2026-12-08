import { ArrowLeftRight, CalendarCheck2, Play, RefreshCw, Users } from 'lucide-react';
import { cn } from '../../../lib/utils';

interface PermutaCampaignConfigBarProps {
    monthLabel: string;
    hasCampaign: boolean;
    collectOps: boolean;
    collectPermutas: boolean;
    opsMaxQuota: number;
    hasUnsavedConfig?: boolean;
    canEdit: boolean;
    busy: boolean;
    onChangeCollectOps: (val: boolean) => void;
    onChangeCollectPermutas: (val: boolean) => void;
    onChangeOpsMaxQuota: (val: number) => void;
    onApplyConfigAndSync: () => Promise<void>;
}

export const PermutaCampaignConfigBar = ({
    monthLabel,
    hasCampaign,
    collectOps,
    collectPermutas,
    opsMaxQuota,
    hasUnsavedConfig = false,
    canEdit,
    busy,
    onChangeCollectOps,
    onChangeCollectPermutas,
    onChangeOpsMaxQuota,
    onApplyConfigAndSync,
}: PermutaCampaignConfigBarProps) => {
    const toggleOps = () => {
        if (!canEdit || busy) return;
        if (collectOps && !collectPermutas) return; // impede deixar ambos desligados
        onChangeCollectOps(!collectOps);
    };

    const togglePermutas = () => {
        if (!canEdit || busy) return;
        if (collectPermutas && !collectOps) return; // impede deixar ambos desligados
        onChangeCollectPermutas(!collectPermutas);
    };

    return (
        <div className="card-panel p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold uppercase tracking-wider text-secondary">
                    O que a tropa preenche neste link ({monthLabel})
                </div>
                <div className="inline-flex items-center gap-1.5 text-[11px] text-secondary">
                    <Users size={13} className="text-primary shrink-0" />
                    <span>
                        {collectOps ? (
                            <>Público no link: <strong className="text-foreground">Todo o efetivo ativo do Pecúlio</strong></>
                        ) : (
                            <>Público no link: <strong className="text-foreground">Apenas voluntários habilitados no mês</strong></>
                        )}
                    </span>
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-stretch">
                {/* Toggle OPS */}
                <button
                    type="button"
                    disabled={!canEdit || busy}
                    onClick={toggleOps}
                    className={cn(
                        'md:col-span-4 p-3 rounded-xl border text-left transition-all flex items-center gap-3 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed',
                        collectOps
                            ? 'bg-amber-500/12 border-amber-500/60'
                            : 'bg-elevated/40 border-border hover:border-amber-500/30'
                    )}
                >
                    <input
                        type="checkbox"
                        checked={collectOps}
                        readOnly
                        className="w-4 h-4 rounded border-border accent-amber-500 pointer-events-none shrink-0"
                    />
                    <CalendarCheck2
                        size={17}
                        className={cn('shrink-0', collectOps ? 'text-amber-500' : 'text-secondary')}
                    />
                    <div className="min-w-0">
                        <div className="text-xs font-bold text-foreground truncate">
                            Voluntariado OPS (Diárias)
                        </div>
                        <div className="text-[11px] text-secondary truncate">
                            PM diz Sim/Não e qtd. de cotas
                        </div>
                    </div>
                </button>

                {/* Toggle Permutas */}
                <button
                    type="button"
                    disabled={!canEdit || busy}
                    onClick={togglePermutas}
                    className={cn(
                        'md:col-span-4 p-3 rounded-xl border text-left transition-all flex items-center gap-3 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed',
                        collectPermutas
                            ? 'bg-rose-500/12 border-rose-500/60'
                            : 'bg-elevated/40 border-border hover:border-rose-500/30'
                    )}
                >
                    <input
                        type="checkbox"
                        checked={collectPermutas}
                        readOnly
                        className="w-4 h-4 rounded border-border accent-rose-500 pointer-events-none shrink-0"
                    />
                    <ArrowLeftRight
                        size={17}
                        className={cn('shrink-0', collectPermutas ? 'text-rose-500' : 'text-secondary')}
                    />
                    <div className="min-w-0">
                        <div className="text-xs font-bold text-foreground truncate">
                            Dias de Permuta (X)
                        </div>
                        <div className="text-[11px] text-secondary truncate">
                            Calendário com ordinária travada
                        </div>
                    </div>
                </button>

                {/* Máximo de cotas OPS */}
                <div
                    className={cn(
                        'md:col-span-2 p-3 rounded-xl border bg-elevated/40 border-border flex flex-col justify-center',
                        !collectOps && 'opacity-45'
                    )}
                >
                    <label className="text-[10px] font-bold uppercase text-secondary block mb-1">
                        Máx. Cotas OPS
                    </label>
                    <input
                        type="number"
                        min={1}
                        max={31}
                        disabled={!canEdit || busy || !collectOps}
                        value={opsMaxQuota}
                        onChange={(e) => {
                            const val = parseInt(e.target.value, 10);
                            onChangeOpsMaxQuota(Number.isNaN(val) ? 1 : Math.max(1, Math.min(31, val)));
                        }}
                        className="input-field !py-1 !px-2 text-xs font-mono font-bold text-center w-full"
                    />
                </div>

                {/* Botão ação */}
                {canEdit && (
                    <div className="md:col-span-2 flex">
                        <button
                            type="button"
                            disabled={busy}
                            onClick={onApplyConfigAndSync}
                            className={cn(
                                'w-full rounded-xl px-3 py-2.5 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:opacity-50',
                                !hasCampaign || hasUnsavedConfig
                                    ? 'bg-primary hover:bg-primary/90 text-white shadow-sm'
                                    : 'bg-elevated hover:bg-surface-hover border border-border text-foreground'
                            )}
                            title={
                                hasCampaign
                                    ? 'Salvar configuração e sincronizar efetivo/escala mantendo o mesmo link'
                                    : 'Gerar o link público com a configuração acima'
                            }
                        >
                            {hasCampaign ? (
                                <>
                                    <RefreshCw size={14} className={cn(busy && 'animate-spin')} />
                                    <span>{hasUnsavedConfig ? 'Salvar & Sincronizar' : 'Sincronizar'}</span>
                                </>
                            ) : (
                                <>
                                    <Play size={14} />
                                    <span>Abrir Coleta</span>
                                </>
                            )}
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
};
