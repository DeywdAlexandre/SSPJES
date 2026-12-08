import { CalendarCheck2, Minus, Plus, ShieldCheck } from 'lucide-react';
import { cn } from '../../lib/utils';

interface PublicOpsCardProps {
    monthLabel: string;
    maxQuota: number;
    opsVolunteer: boolean | null;
    opsQuota: number;
    onChangeVolunteer: (val: boolean) => void;
    onChangeQuota: (quota: number) => void;
}

export const PublicOpsCard = ({
    monthLabel,
    maxQuota,
    opsVolunteer,
    opsQuota,
    onChangeVolunteer,
    onChangeQuota,
}: PublicOpsCardProps) => {
    const safeMax = Math.max(1, Math.min(31, maxQuota || 12));
    const quickNumbers = Array.from({ length: safeMax }, (_, i) => i + 1);

    return (
        <div className="card-panel p-5 space-y-4">
            <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-500 flex items-center justify-center shrink-0">
                    <CalendarCheck2 size={20} />
                </div>
                <div className="min-w-0">
                    <h2 className="text-sm font-bold text-foreground">
                        Voluntariado OPS (Diárias)
                    </h2>
                    <p className="text-xs text-secondary leading-relaxed mt-0.5">
                        Informe se deseja concorrer às escalas de <strong className="text-foreground">OPS (Diárias)</strong> em <strong className="capitalize text-foreground">{monthLabel}</strong> e quantas cotas deseja fazer.
                    </p>
                </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                    type="button"
                    onClick={() => onChangeVolunteer(true)}
                    className={cn(
                        'p-3.5 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-2',
                        opsVolunteer === true
                            ? 'bg-amber-500/15 border-amber-500 text-foreground shadow-sm'
                            : 'bg-elevated/50 border-border text-secondary hover:border-amber-500/40 hover:text-foreground'
                    )}
                >
                    <div>
                        <span className="text-xs font-bold block text-foreground">
                            Sim, sou voluntário à OPS
                        </span>
                        <span className="text-[11px] text-secondary">
                            Definir quantidade de cotas abaixo
                        </span>
                    </div>
                    {opsVolunteer === true && (
                        <ShieldCheck size={18} className="text-amber-500 shrink-0" />
                    )}
                </button>

                <button
                    type="button"
                    onClick={() => onChangeVolunteer(false)}
                    className={cn(
                        'p-3.5 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-2',
                        opsVolunteer === false
                            ? 'bg-danger/10 border-danger/50 text-foreground shadow-sm'
                            : 'bg-elevated/50 border-border text-secondary hover:border-danger/30 hover:text-foreground'
                    )}
                >
                    <div>
                        <span className="text-xs font-bold block text-foreground">
                            Não sou voluntário à OPS
                        </span>
                        <span className="text-[11px] text-secondary">
                            Não escalar em Diárias este mês
                        </span>
                    </div>
                    {opsVolunteer === false && (
                        <span className="w-4 h-4 rounded-full bg-danger text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                            ✕
                        </span>
                    )}
                </button>
            </div>

            {opsVolunteer === true && (
                <div className="p-4 rounded-xl bg-amber-500/8 border border-amber-500/30 space-y-3 animate-fade-in">
                    <div className="flex items-center justify-between gap-3">
                        <div>
                            <div className="text-xs font-bold text-foreground">
                                Quantidade de cotas de OPS
                            </div>
                            <div className="text-[11px] text-secondary">
                                Até <strong className="text-amber-400">{opsQuota}</strong> cota{opsQuota !== 1 ? 's' : ''} de Diária/OPS neste mês (máx. {safeMax})
                            </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                            <button
                                type="button"
                                onClick={() => onChangeQuota(Math.max(1, opsQuota - 1))}
                                disabled={opsQuota <= 1}
                                className="w-8 h-8 rounded-lg border border-border bg-surface hover:bg-surface-hover flex items-center justify-center text-foreground disabled:opacity-40 cursor-pointer"
                                aria-label="Diminuir cotas"
                            >
                                <Minus size={14} />
                            </button>
                            <span className="w-10 text-center font-mono font-extrabold text-base text-amber-400 tabular-nums">
                                {opsQuota}
                            </span>
                            <button
                                type="button"
                                onClick={() => onChangeQuota(Math.min(safeMax, opsQuota + 1))}
                                disabled={opsQuota >= safeMax}
                                className="w-8 h-8 rounded-lg border border-border bg-surface hover:bg-surface-hover flex items-center justify-center text-foreground disabled:opacity-40 cursor-pointer"
                                aria-label="Aumentar cotas"
                            >
                                <Plus size={14} />
                            </button>
                        </div>
                    </div>

                    {safeMax <= 16 && (
                        <div className="grid grid-cols-6 gap-1.5">
                            {quickNumbers.map((num) => (
                                <button
                                    key={num}
                                    type="button"
                                    onClick={() => onChangeQuota(num)}
                                    className={cn(
                                        'h-9 rounded-lg font-mono text-xs font-bold border transition-all cursor-pointer',
                                        opsQuota === num
                                            ? 'bg-amber-500 text-white border-amber-500 shadow-sm'
                                            : 'bg-surface border-border text-secondary hover:text-foreground hover:border-amber-500/40'
                                    )}
                                >
                                    {num}
                                </button>
                            ))}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};
