import React, { useEffect, useState } from 'react';
import {
    AlertTriangle,
    Layers,
    RefreshCw,
    RotateCcw,
    ShieldCheck,
    X,
} from 'lucide-react';
import { cn } from '../../../lib/utils';
import type { BackupRestoreMode } from '../../../services/migrationService';

interface BackupRestoreModeModalProps {
    isOpen: boolean;
    sourceLabel: string;
    busy: boolean;
    onClose: () => void;
    onConfirm: (mode: BackupRestoreMode) => void;
}

export const BackupRestoreModeModal: React.FC<BackupRestoreModeModalProps> = ({
    isOpen,
    sourceLabel,
    busy,
    onClose,
    onConfirm,
}) => {
    const [mode, setMode] = useState<BackupRestoreMode>('merge');
    const [confirmWord, setConfirmWord] = useState('');

    useEffect(() => {
        if (isOpen) {
            setMode('merge');
            setConfirmWord('');
        }
    }, [isOpen]);

    if (!isOpen) return null;

    const needsTextConfirm = mode === 'replace';
    const isReplaceConfirmed = confirmWord.trim().toUpperCase() === 'LIMPAR';
    const canSubmit = !busy && (!needsTextConfirm || isReplaceConfirmed);

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4">
            <div className="card-panel w-full max-w-xl border border-border shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
                <div className="px-5 py-4 border-b border-border flex items-center justify-between gap-3 bg-elevated/60">
                    <div className="flex items-center gap-2.5 min-w-0">
                        <div className="p-2 rounded-lg bg-primary/15 text-primary shrink-0">
                            <RotateCcw size={18} />
                        </div>
                        <div className="min-w-0">
                            <h3 className="text-sm font-bold text-foreground">
                                Como deseja restaurar o backup?
                            </h3>
                            <p className="text-xs text-secondary truncate font-mono">
                                {sourceLabel}
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={busy}
                        className="p-1.5 rounded-lg text-secondary hover:text-foreground hover:bg-surface-hover transition-colors"
                        aria-label="Fechar"
                    >
                        <X size={18} />
                    </button>
                </div>

                <div className="p-5 space-y-3.5">
                    <button
                        type="button"
                        onClick={() => setMode('merge')}
                        disabled={busy}
                        className={cn(
                            'w-full text-left p-4 rounded-xl border transition-all space-y-1.5',
                            mode === 'merge'
                                ? 'border-emerald-500/60 bg-emerald-500/10 ring-2 ring-emerald-500/20'
                                : 'border-border bg-elevated/40 hover:bg-surface-hover'
                        )}
                    >
                        <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 text-sm font-bold text-foreground">
                                <Layers size={16} className="text-emerald-400" />
                                <span>Restauração Aditiva (Segura)</span>
                            </div>
                            <span className="badge-pill bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 text-[10px]">
                                Recomendado
                            </span>
                        </div>
                        <p className="text-xs text-secondary leading-relaxed">
                            Recupera e atualiza os registros presentes no arquivo de backup,{' '}
                            <strong className="text-foreground">sem apagar</strong> escalas ou cadastros
                            criados depois daquela data. Ideal para recuperar algo excluído por engano.
                        </p>
                    </button>

                    <button
                        type="button"
                        onClick={() => setMode('replace')}
                        disabled={busy}
                        className={cn(
                            'w-full text-left p-4 rounded-xl border transition-all space-y-1.5',
                            mode === 'replace'
                                ? 'border-rose-500/60 bg-rose-500/10 ring-2 ring-rose-500/20'
                                : 'border-border bg-elevated/40 hover:bg-surface-hover'
                        )}
                    >
                        <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 text-sm font-bold text-foreground">
                                <AlertTriangle size={16} className="text-rose-400" />
                                <span>Restauração Limpa (Espelho Exato)</span>
                            </div>
                            <span className="badge-pill bg-rose-500/15 text-rose-400 border border-rose-500/30 text-[10px]">
                                Destrutivo
                            </span>
                        </div>
                        <p className="text-xs text-secondary leading-relaxed">
                            Volta os dados operacionais exatamente para a foto deste backup,{' '}
                            <strong className="text-rose-400">apagando</strong> escalas, voluntários ou
                            cadastros lançados depois dele. Ideal após erro em massa ou importação incorreta.
                        </p>
                    </button>

                    {needsTextConfirm && (
                        <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 space-y-2">
                            <label className="block text-xs font-semibold text-rose-300">
                                Para confirmar o Modo Limpo, digite <code className="font-mono font-bold">LIMPAR</code> abaixo:
                            </label>
                            <input
                                type="text"
                                value={confirmWord}
                                onChange={(e) => setConfirmWord(e.target.value)}
                                disabled={busy}
                                placeholder="LIMPAR"
                                className="input-field w-full text-xs font-mono uppercase"
                                autoFocus
                            />
                        </div>
                    )}

                    <div className="p-3 rounded-xl bg-blue-500/10 border border-blue-500/25 flex items-start gap-2.5 text-[11px] text-blue-300">
                        <ShieldCheck size={15} className="shrink-0 mt-0.5 text-blue-400" />
                        <span>
                            Em ambos os modos, contas de usuários, permissões por aba, convites, tokens MCP
                            e logs de auditoria <strong>nunca</strong> são apagados ou sobrescritos.
                        </span>
                    </div>
                </div>

                <div className="px-5 py-3.5 border-t border-border bg-elevated/40 flex items-center justify-end gap-2.5">
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={busy}
                        className="btn-secondary text-xs py-2 px-3.5"
                    >
                        Cancelar
                    </button>
                    <button
                        type="button"
                        disabled={!canSubmit}
                        onClick={() => onConfirm(mode)}
                        className={cn(
                            'btn-primary text-xs py-2 px-4 disabled:opacity-50',
                            mode === 'replace'
                                ? 'bg-rose-600 hover:bg-rose-500 text-white'
                                : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                        )}
                    >
                        {busy ? (
                            <RefreshCw size={14} className="animate-spin" />
                        ) : (
                            <RotateCcw size={14} />
                        )}
                        {busy
                            ? 'Restaurando...'
                            : mode === 'replace'
                            ? 'Confirmar Restauração Limpa'
                            : 'Confirmar Restauração Aditiva'}
                    </button>
                </div>
            </div>
        </div>
    );
};
