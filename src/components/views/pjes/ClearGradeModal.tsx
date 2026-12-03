import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Trash2, X } from 'lucide-react';

interface ClearGradeModalProps {
    isOpen: boolean;
    viewMode: 'PJES' | 'DIARIAS' | 'AMBOS';
    blocksCount: number;
    onClose: () => void;
    onConfirm: (clearManualBlocks: boolean) => Promise<void>;
}

export const ClearGradeModal = ({
    isOpen,
    viewMode,
    blocksCount,
    onClose,
    onConfirm,
}: ClearGradeModalProps) => {
    const [clearBlocks, setClearBlocks] = useState(false);
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        if (isOpen) {
            setClearBlocks(false);
            setSubmitting(false);
        }
    }, [isOpen]);

    if (!isOpen) return null;

    const scopeLabel =
        viewMode === 'PJES'
            ? 'somente os lançamentos de PJES'
            : viewMode === 'DIARIAS'
                ? 'somente os lançamentos de Diárias'
                : 'todos os lançamentos de PJES e Diárias';

    const handleConfirm = async () => {
        setSubmitting(true);
        try {
            await onConfirm(clearBlocks);
            onClose();
        } finally {
            setSubmitting(false);
        }
    };

    return createPortal(
        <div
            className="fixed inset-0 z-[120] flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
            onClick={() => !submitting && onClose()}
        >
            <div
                className="card-panel w-full max-w-md overflow-hidden animate-fade-in flex flex-col"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="px-6 py-4 bg-elevated/80 border-b border-border flex items-center justify-between gap-3">
                    <h3 className="text-base font-bold text-foreground flex items-center gap-2">
                        <AlertTriangle size={18} className="text-danger shrink-0" />
                        <span>Limpar Grade do Mês</span>
                    </h3>
                    <button
                        type="button"
                        disabled={submitting}
                        onClick={onClose}
                        className="text-secondary hover:text-foreground transition-colors cursor-pointer disabled:opacity-50"
                    >
                        <X size={18} />
                    </button>
                </div>

                <div className="p-6 space-y-4">
                    <p className="text-sm text-foreground leading-relaxed">
                        Esta ação apagará <strong>{scopeLabel}</strong> do mês atual (lançamentos manuais e automáticos). Não é possível desfazer.
                    </p>

                    <label className="flex items-start gap-3 p-3.5 rounded-xl border border-border bg-elevated/50 cursor-pointer hover:bg-surface-hover transition-colors">
                        <input
                            type="checkbox"
                            checked={clearBlocks}
                            onChange={(e) => setClearBlocks(e.target.checked)}
                            disabled={submitting}
                            className="mt-0.5 w-4 h-4 rounded border-border accent-danger cursor-pointer"
                        />
                        <div className="min-w-0 text-xs space-y-0.5">
                            <span className="font-bold text-foreground block">
                                Apagar também os bloqueios manuais (X) deste mês
                            </span>
                            <span className="text-secondary block">
                                {blocksCount > 0
                                    ? `Há ${blocksCount} bloqueio(s) "X" marcado(s). Desmarcado = mantém os "X" intactos ao regerar.`
                                    : 'Nenhum bloqueio manual "X" registrado neste mês.'}
                            </span>
                        </div>
                    </label>
                </div>

                <div className="px-6 py-4 bg-elevated/50 border-t border-border flex justify-end gap-3">
                    <button
                        type="button"
                        disabled={submitting}
                        onClick={onClose}
                        className="btn-secondary px-4"
                    >
                        Cancelar
                    </button>
                    <button
                        type="button"
                        disabled={submitting}
                        onClick={handleConfirm}
                        className="inline-flex items-center justify-center gap-2 bg-danger hover:bg-rose-700 text-white px-4 py-2 rounded-lg text-sm font-semibold transition-all shadow-sm cursor-pointer disabled:opacity-50"
                    >
                        <Trash2 size={15} />
                        {submitting ? 'Limpando...' : 'Confirmar Limpeza'}
                    </button>
                </div>
            </div>
        </div>,
        document.body
    );
};
