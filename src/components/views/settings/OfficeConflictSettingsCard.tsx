import React, { useState } from 'react';
import { AlertTriangle, ShieldCheck, Briefcase } from 'lucide-react';
import { useOfficeConflictConfig } from '../../../hooks/useOfficeConflictConfig';
import { toast } from '../../../lib/feedback';
import { cn } from '../../../lib/utils';

interface OfficeConflictSettingsCardProps {
    canSyncCloud: boolean;
}

export const OfficeConflictSettingsCard: React.FC<OfficeConflictSettingsCardProps> = ({
    canSyncCloud,
}) => {
    const { allowOfficeConflict, setAllowOfficeConflict } = useOfficeConflictConfig();
    const [saving, setSaving] = useState(false);

    const handleToggle = async (nextVal: boolean) => {
        if (!canSyncCloud || saving) return;
        setSaving(true);
        try {
            const { syncedToCloud } = await setAllowOfficeConflict(nextVal, canSyncCloud);
            if (nextVal) {
                toast.warning(
                    syncedToCloud
                        ? 'Choque com Expediente autorizado (salvo na nuvem). Operação manual e robô liberados para compensação posterior.'
                        : 'Choque com Expediente autorizado localmente (sem sincronização na nuvem).'
                );
            } else {
                toast.success(
                    syncedToCloud
                        ? 'Autorização removida (salvo na nuvem). A regra padrão de bloqueio por Expediente voltou a valer.'
                        : 'Autorização removida localmente.'
                );
            }
        } finally {
            setSaving(false);
        }
    };

    return (
        <section
            className={cn(
                'card-panel p-6 space-y-4 transition-colors',
                allowOfficeConflict && 'border-amber-500/45 bg-amber-500/[0.03]'
            )}
        >
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                    <div
                        className={cn(
                            'p-2.5 rounded-xl border shrink-0',
                            allowOfficeConflict
                                ? 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                                : 'bg-primary/10 text-primary border-primary/20'
                        )}
                    >
                        <Briefcase size={20} />
                    </div>
                    <div>
                        <h2 className="text-base font-bold text-foreground">
                            Autorização de Choque com Expediente
                        </h2>
                        <p className="text-xs text-secondary mt-0.5 leading-relaxed max-w-2xl">
                            Quando marcada, permite escalar pessoal do <strong>Expediente</strong> mesmo
                            havendo choque de horário — tanto na <strong>operação manual</strong> (Grade
                            PJES, Central de Escala e Diárias) quanto no{' '}
                            <strong>gerador automático (robô)</strong> — para fins de compensação
                            posterior.
                        </p>
                    </div>
                </div>

                <span
                    className={cn(
                        'badge-pill uppercase border shrink-0',
                        allowOfficeConflict
                            ? 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                            : 'bg-emerald-500/15 text-emerald-500 border-emerald-500/25'
                    )}
                >
                    {allowOfficeConflict ? (
                        <>
                            <AlertTriangle size={12} />
                            Autorizado (Compensação Posterior)
                        </>
                    ) : (
                        <>
                            <ShieldCheck size={12} />
                            Bloqueado (Regra Padrão)
                        </>
                    )}
                </span>
            </div>

            <label
                className={cn(
                    'flex items-start gap-3.5 p-4 rounded-xl border transition-all select-none',
                    allowOfficeConflict
                        ? 'bg-amber-500/10 border-amber-500/40'
                        : 'bg-elevated border-border hover:border-primary/40',
                    canSyncCloud && !saving ? 'cursor-pointer' : 'opacity-70 cursor-not-allowed'
                )}
            >
                <input
                    type="checkbox"
                    checked={allowOfficeConflict}
                    disabled={!canSyncCloud || saving}
                    onChange={(e) => handleToggle(e.target.checked)}
                    className="mt-0.5 w-4 h-4 accent-amber-500 rounded cursor-pointer disabled:cursor-not-allowed shrink-0"
                />
                <div className="space-y-1 min-w-0">
                    <div className="text-sm font-bold text-foreground">
                        Autorizar escalar pessoal do Expediente mesmo havendo choque de escala
                    </div>
                    <p className="text-xs text-secondary leading-relaxed">
                        {saving
                            ? 'Salvando preferência...'
                            : allowOfficeConflict
                              ? 'Ativo: você e o robô podem lançar PJES ou Diárias em horários coincidentes com o Expediente. Lembre-se de realizar a escala de compensação posteriormente.'
                              : 'Desativado: o sistema bloqueia automaticamente sobreposições de horário com o Expediente na Grade, Central e no robô.'}
                    </p>
                </div>
            </label>

            <div className="p-3.5 rounded-xl bg-elevated border border-border text-xs text-secondary leading-relaxed">
                <strong className="text-foreground">Demais travas permanecem ativas:</strong>{' '}
                escala Ordinária Operacional (24h), férias, afastamentos, bloqueios manuais (
                <span className="font-mono font-bold text-rose-400">X</span>) e duplicidade/choque
                entre PJES e Diárias continuam sendo bloqueados normalmente.
                {!canSyncCloud && (
                    <span className="block mt-1 text-amber-400 font-medium">
                        Modo somente leitura: apenas usuários com permissão de edição em
                        Configurações podem alterar esta opção.
                    </span>
                )}
            </div>
        </section>
    );
};
