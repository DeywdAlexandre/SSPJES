import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
    AlertTriangle,
    ArrowLeft,
    ArrowRight,
    CheckCircle2,
    ShieldAlert,
    Trash2,
    X,
} from 'lucide-react';
import { cn } from '../../../lib/utils';
import { DiariaType, ScheduleMap, ShiftType } from '../../../types';

export interface ClearGradeSelection {
    pjesShiftCodes: string[] | 'ALL' | null;
    diariaTypeIds: string[] | 'ALL' | null;
    clearManualBlocks: boolean;
}

interface ClearGradeModalProps {
    isOpen: boolean;
    currentMonth: string;
    viewMode: 'PJES' | 'DIARIAS' | 'AMBOS';
    shiftTypes: ShiftType[];
    diariaTypes: DiariaType[];
    schedules: ScheduleMap;
    diariaSchedules: Record<string, string>;
    blocksCount: number;
    onClose: () => void;
    onConfirm: (selection: ClearGradeSelection) => Promise<void>;
}

function formatMonthLabel(monthIso: string): string {
    const [year, month] = monthIso.split('-').map(Number);
    if (!year || !month) return monthIso;
    const label = new Date(year, month - 1, 1).toLocaleString('pt-BR', {
        month: 'long',
        year: 'numeric',
    });
    return label.charAt(0).toUpperCase() + label.slice(1);
}

export const ClearGradeModal = ({
    isOpen,
    currentMonth,
    viewMode,
    shiftTypes,
    diariaTypes,
    schedules,
    diariaSchedules,
    blocksCount,
    onClose,
    onConfirm,
}: ClearGradeModalProps) => {
    const [selectedPjesIds, setSelectedPjesIds] = useState<string[]>([]);
    const [selectedDiariaIds, setSelectedDiariaIds] = useState<string[]>([]);
    const [clearBlocks, setClearBlocks] = useState(false);
    const [step, setStep] = useState<'select' | 'confirm'>('select');
    const [safetyConfirmed, setSafetyConfirmed] = useState(false);
    const [submitting, setSubmitting] = useState(false);

    const showPjesGroup = viewMode === 'PJES' || viewMode === 'AMBOS';
    const showDiariaGroup = viewMode === 'DIARIAS' || viewMode === 'AMBOS';

    useEffect(() => {
        if (isOpen) {
            setSelectedPjesIds(showPjesGroup ? shiftTypes.map((st) => st.id) : []);
            setSelectedDiariaIds(showDiariaGroup ? diariaTypes.map((dt) => dt.id) : []);
            setClearBlocks(false);
            setStep('select');
            setSafetyConfirmed(false);
            setSubmitting(false);
        }
    }, [isOpen, showPjesGroup, showDiariaGroup, shiftTypes, diariaTypes]);

    const pjesCountByCode = useMemo(() => {
        const counts: Record<string, number> = {};
        let total = 0;
        for (const val of Object.values(schedules)) {
            const code = String(val || '').trim().toUpperCase();
            if (!code) continue;
            counts[code] = (counts[code] || 0) + 1;
            total++;
        }
        return { counts, total };
    }, [schedules]);

    const diariaCountById = useMemo(() => {
        const counts: Record<string, number> = {};
        let total = 0;
        for (const val of Object.values(diariaSchedules)) {
            const id = String(val || '').trim();
            if (!id) continue;
            counts[id] = (counts[id] || 0) + 1;
            total++;
        }
        return { counts, total };
    }, [diariaSchedules]);

    if (!isOpen) return null;

    const selectedPjesItems = showPjesGroup
        ? shiftTypes.filter((st) => selectedPjesIds.includes(st.id))
        : [];
    const selectedDiariaItems = showDiariaGroup
        ? diariaTypes.filter((dt) => selectedDiariaIds.includes(dt.id))
        : [];

    const allPjesSelected =
        showPjesGroup && shiftTypes.length > 0 && selectedPjesIds.length === shiftTypes.length;
    const allDiariasSelected =
        showDiariaGroup && diariaTypes.length > 0 && selectedDiariaIds.length === diariaTypes.length;

    const totalPjesToRemove = allPjesSelected
        ? pjesCountByCode.total
        : selectedPjesItems.reduce((sum, st) => {
              const code = (st.abbreviation || '').trim().toUpperCase();
              return sum + (pjesCountByCode.counts[code] || 0);
          }, 0);

    const totalDiariasToRemove = allDiariasSelected
        ? diariaCountById.total
        : selectedDiariaItems.reduce((sum, dt) => sum + (diariaCountById.counts[dt.id] || 0), 0);

    const hasAnythingSelected =
        selectedPjesItems.length > 0 || selectedDiariaItems.length > 0 || clearBlocks;

    const togglePjes = (id: string) => {
        setSelectedPjesIds((prev) =>
            prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
        );
    };

    const toggleDiaria = (id: string) => {
        setSelectedDiariaIds((prev) =>
            prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
        );
    };

    const handleAdvanceToConfirm = () => {
        if (!hasAnythingSelected) return;
        setSafetyConfirmed(false);
        setStep('confirm');
    };

    const handleFinalConfirm = async () => {
        if (!safetyConfirmed || !hasAnythingSelected) return;
        setSubmitting(true);
        try {
            const pjesShiftCodes: string[] | 'ALL' | null =
                !showPjesGroup || selectedPjesItems.length === 0
                    ? null
                    : allPjesSelected
                      ? 'ALL'
                      : selectedPjesItems
                            .map((st) => (st.abbreviation || '').trim().toUpperCase())
                            .filter(Boolean);

            const diariaTypeIds: string[] | 'ALL' | null =
                !showDiariaGroup || selectedDiariaItems.length === 0
                    ? null
                    : allDiariasSelected
                      ? 'ALL'
                      : selectedDiariaItems.map((dt) => dt.id);

            await onConfirm({
                pjesShiftCodes,
                diariaTypeIds,
                clearManualBlocks: clearBlocks,
            });
            onClose();
        } finally {
            setSubmitting(false);
        }
    };

    return createPortal(
        <div
            className="fixed inset-0 z-[120] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
            onClick={() => !submitting && onClose()}
        >
            <div
                className="card-panel w-full max-w-2xl overflow-hidden animate-fade-in flex flex-col max-h-[90vh]"
                onClick={(e) => e.stopPropagation()}
            >
                {/* Header */}
                <div className="px-6 py-4 bg-elevated/85 border-b border-border flex items-center justify-between gap-3 shrink-0">
                    <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-danger/15 border border-danger/30 text-danger flex items-center justify-center shrink-0">
                            {step === 'select' ? <Trash2 size={18} /> : <ShieldAlert size={19} />}
                        </div>
                        <div className="min-w-0">
                            <h3 className="text-base font-bold text-foreground truncate">
                                {step === 'select'
                                    ? 'Zerar Escala do Mês — Selecionar Modalidades'
                                    : 'Confirmação Final de Segurança'}
                            </h3>
                            <p className="text-xs text-secondary truncate">
                                Referência: <strong className="text-foreground">{formatMonthLabel(currentMonth)}</strong>
                                {' • '}
                                {step === 'select'
                                    ? 'Etapa 1 de 2: escolha o que deseja limpar'
                                    : 'Etapa 2 de 2: revise e confirme a exclusão'}
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        disabled={submitting}
                        onClick={onClose}
                        className="text-secondary hover:text-foreground transition-colors cursor-pointer disabled:opacity-50 p-1"
                    >
                        <X size={18} />
                    </button>
                </div>

                {/* Body */}
                <div className="flex-1 overflow-y-auto p-6 space-y-5">
                    {step === 'select' && (
                        <>
                            <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-foreground flex items-start gap-2.5">
                                <AlertTriangle size={16} className="text-amber-400 shrink-0 mt-0.5" />
                                <span>
                                    Selecione exatamente quais modalidades deseja zerar neste mês. As modalidades desmarcadas permanecerão <strong>100% intactas</strong> na grade.
                                </span>
                            </div>

                            {showPjesGroup && (
                                <div className="space-y-2.5">
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-xs font-bold uppercase tracking-wider text-primary">
                                            Modalidades PJES ({selectedPjesItems.length}/{shiftTypes.length})
                                        </span>
                                        {shiftTypes.length > 0 && (
                                            <div className="flex items-center gap-2 text-[11px]">
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setSelectedPjesIds(shiftTypes.map((st) => st.id))
                                                    }
                                                    className="text-primary hover:underline font-semibold"
                                                >
                                                    Marcar todas
                                                </button>
                                                <span className="text-border">•</span>
                                                <button
                                                    type="button"
                                                    onClick={() => setSelectedPjesIds([])}
                                                    className="text-secondary hover:text-foreground font-semibold"
                                                >
                                                    Desmarcar todas
                                                </button>
                                            </div>
                                        )}
                                    </div>

                                    {shiftTypes.length === 0 ? (
                                        <p className="text-xs text-secondary italic p-3 rounded-xl border border-border bg-elevated/30">
                                            Nenhuma modalidade PJES cadastrada.
                                        </p>
                                    ) : (
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                            {shiftTypes.map((st) => {
                                                const isChecked = selectedPjesIds.includes(st.id);
                                                const code = (st.abbreviation || '').trim().toUpperCase();
                                                const count = pjesCountByCode.counts[code] || 0;

                                                return (
                                                    <div
                                                        key={st.id}
                                                        onClick={() => togglePjes(st.id)}
                                                        className={cn(
                                                            'p-3.5 rounded-xl border cursor-pointer transition-all flex items-center justify-between gap-3',
                                                            isChecked
                                                                ? 'bg-danger/10 border-danger/50'
                                                                : 'bg-elevated/50 border-border hover:border-danger/30'
                                                        )}
                                                    >
                                                        <div className="min-w-0">
                                                            <div className="flex items-center gap-2">
                                                                <span
                                                                    className="w-2.5 h-2.5 rounded-full shrink-0"
                                                                    style={{ backgroundColor: st.color || '#4ec9b0' }}
                                                                />
                                                                <span className="font-bold text-xs text-foreground truncate">
                                                                    {st.name}
                                                                </span>
                                                            </div>
                                                            <div className="text-[11px] text-secondary mt-0.5 flex items-center gap-2">
                                                                <span className="font-mono">{code}</span>
                                                                <span>•</span>
                                                                <span
                                                                    className={cn(
                                                                        count > 0
                                                                            ? 'text-foreground font-semibold'
                                                                            : 'text-secondary/70'
                                                                    )}
                                                                >
                                                                    {count > 0
                                                                        ? `${count} lançamento${count > 1 ? 's' : ''}`
                                                                        : 'vazia no mês'}
                                                                </span>
                                                            </div>
                                                        </div>
                                                        <div
                                                            className={cn(
                                                                'w-5 h-5 rounded border flex items-center justify-center transition-colors shrink-0',
                                                                isChecked
                                                                    ? 'bg-danger border-danger text-white'
                                                                    : 'border-secondary'
                                                            )}
                                                        >
                                                            {isChecked && <CheckCircle2 size={13} />}
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>
                            )}

                            {showDiariaGroup && (
                                <div className="space-y-2.5">
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-xs font-bold uppercase tracking-wider text-amber-500">
                                            Modalidades de Diárias ({selectedDiariaItems.length}/{diariaTypes.length})
                                        </span>
                                        {diariaTypes.length > 0 && (
                                            <div className="flex items-center gap-2 text-[11px]">
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setSelectedDiariaIds(diariaTypes.map((dt) => dt.id))
                                                    }
                                                    className="text-amber-500 hover:underline font-semibold"
                                                >
                                                    Marcar todas
                                                </button>
                                                <span className="text-border">•</span>
                                                <button
                                                    type="button"
                                                    onClick={() => setSelectedDiariaIds([])}
                                                    className="text-secondary hover:text-foreground font-semibold"
                                                >
                                                    Desmarcar todas
                                                </button>
                                            </div>
                                        )}
                                    </div>

                                    {diariaTypes.length === 0 ? (
                                        <p className="text-xs text-secondary italic p-3 rounded-xl border border-border bg-elevated/30">
                                            Nenhuma modalidade de Diária cadastrada.
                                        </p>
                                    ) : (
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                            {diariaTypes.map((dt) => {
                                                const isChecked = selectedDiariaIds.includes(dt.id);
                                                const count = diariaCountById.counts[dt.id] || 0;

                                                return (
                                                    <div
                                                        key={dt.id}
                                                        onClick={() => toggleDiaria(dt.id)}
                                                        className={cn(
                                                            'p-3.5 rounded-xl border cursor-pointer transition-all flex items-center justify-between gap-3',
                                                            isChecked
                                                                ? 'bg-danger/10 border-danger/50'
                                                                : 'bg-elevated/50 border-border hover:border-danger/30'
                                                        )}
                                                    >
                                                        <div className="min-w-0">
                                                            <div className="flex items-center gap-2">
                                                                <span
                                                                    className="w-2.5 h-2.5 rounded-full shrink-0"
                                                                    style={{ backgroundColor: dt.color || '#f59e0b' }}
                                                                />
                                                                <span className="font-bold text-xs text-foreground truncate">
                                                                    {dt.name}
                                                                </span>
                                                            </div>
                                                            <div className="text-[11px] text-secondary mt-0.5 flex items-center gap-2">
                                                                <span className="font-mono">{dt.abbreviation}</span>
                                                                <span>•</span>
                                                                <span
                                                                    className={cn(
                                                                        count > 0
                                                                            ? 'text-foreground font-semibold'
                                                                            : 'text-secondary/70'
                                                                    )}
                                                                >
                                                                    {count > 0
                                                                        ? `${count} lançamento${count > 1 ? 's' : ''}`
                                                                        : 'vazia no mês'}
                                                                </span>
                                                            </div>
                                                        </div>
                                                        <div
                                                            className={cn(
                                                                'w-5 h-5 rounded border flex items-center justify-center transition-colors shrink-0',
                                                                isChecked
                                                                    ? 'bg-danger border-danger text-white'
                                                                    : 'border-secondary'
                                                            )}
                                                        >
                                                            {isChecked && <CheckCircle2 size={13} />}
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>
                            )}

                            <label className="flex items-start gap-3 p-3.5 rounded-xl border border-border bg-elevated/50 cursor-pointer hover:bg-surface-hover transition-colors">
                                <input
                                    type="checkbox"
                                    checked={clearBlocks}
                                    onChange={(e) => setClearBlocks(e.target.checked)}
                                    className="mt-0.5 w-4 h-4 rounded border-border accent-danger cursor-pointer"
                                />
                                <div className="min-w-0 text-xs space-y-0.5">
                                    <span className="font-bold text-foreground block">
                                        Apagar também os bloqueios manuais (X) deste mês
                                    </span>
                                    <span className="text-secondary block">
                                        {blocksCount > 0
                                            ? `Há ${blocksCount} bloqueio(s) "X" marcado(s). Desmarcado = mantém os "X" intactos.`
                                            : 'Nenhum bloqueio manual "X" registrado neste mês.'}
                                    </span>
                                </div>
                            </label>
                        </>
                    )}

                    {step === 'confirm' && (
                        <div className="space-y-4">
                            <div className="p-4 rounded-xl bg-danger/10 border border-danger/35 space-y-3">
                                <div className="flex items-start gap-2.5 text-danger">
                                    <ShieldAlert size={20} className="shrink-0 mt-0.5" />
                                    <div className="space-y-1">
                                        <p className="text-sm font-bold">
                                            Atenção: ação irreversível na grade de {formatMonthLabel(currentMonth)}
                                        </p>
                                        <p className="text-xs text-foreground/90 leading-relaxed">
                                            Os lançamentos manuais e automáticos das modalidades listadas abaixo serão removidos permanentemente do banco de dados e não poderão ser recuperados.
                                        </p>
                                    </div>
                                </div>

                                <div className="space-y-2.5 pt-2 border-t border-danger/20 text-xs">
                                    {selectedPjesItems.length > 0 && (
                                        <div>
                                            <div className="text-secondary font-semibold mb-1.5">
                                                PJES ({selectedPjesItems.length} modalidade{selectedPjesItems.length > 1 ? 's' : ''} •{' '}
                                                <strong className="text-foreground">
                                                    {totalPjesToRemove} lançamento{totalPjesToRemove !== 1 ? 's' : ''}
                                                </strong>
                                                ):
                                            </div>
                                            <div className="flex flex-wrap gap-1.5">
                                                {selectedPjesItems.map((st) => (
                                                    <span
                                                        key={st.id}
                                                        className="px-2.5 py-1 rounded-md bg-surface border border-danger/30 text-foreground font-semibold"
                                                    >
                                                        {st.name} ({st.abbreviation})
                                                    </span>
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    {selectedDiariaItems.length > 0 && (
                                        <div>
                                            <div className="text-secondary font-semibold mb-1.5">
                                                Diárias ({selectedDiariaItems.length} modalidade{selectedDiariaItems.length > 1 ? 's' : ''} •{' '}
                                                <strong className="text-foreground">
                                                    {totalDiariasToRemove} lançamento{totalDiariasToRemove !== 1 ? 's' : ''}
                                                </strong>
                                                ):
                                            </div>
                                            <div className="flex flex-wrap gap-1.5">
                                                {selectedDiariaItems.map((dt) => (
                                                    <span
                                                        key={dt.id}
                                                        className="px-2.5 py-1 rounded-md bg-surface border border-amber-500/40 text-foreground font-semibold"
                                                    >
                                                        {dt.name} ({dt.abbreviation})
                                                    </span>
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    <div className="pt-1 text-secondary">
                                        Bloqueios manuais (X):{' '}
                                        {clearBlocks ? (
                                            <strong className="text-danger">
                                                SERÃO APAGADOS ({blocksCount} registro{blocksCount !== 1 ? 's' : ''})
                                            </strong>
                                        ) : (
                                            <strong className="text-success">
                                                Serão mantidos intactos
                                            </strong>
                                        )}
                                    </div>
                                </div>
                            </div>

                            <label className="flex items-start gap-3 p-4 rounded-xl border border-danger/30 bg-elevated/60 cursor-pointer hover:bg-surface-hover transition-colors">
                                <input
                                    type="checkbox"
                                    checked={safetyConfirmed}
                                    onChange={(e) => setSafetyConfirmed(e.target.checked)}
                                    disabled={submitting}
                                    className="mt-0.5 w-4 h-4 rounded border-border accent-danger cursor-pointer"
                                />
                                <span className="text-xs font-bold text-foreground leading-relaxed">
                                    Sim, confirmo que revisei as modalidades e quantidades acima e desejo zerar permanentemente estes lançamentos.
                                </span>
                            </label>
                        </div>
                    )}
                </div>

                {/* Footer */}
                <div className="px-6 py-4 bg-elevated/60 border-t border-border flex items-center justify-between gap-3 shrink-0">
                    {step === 'select' ? (
                        <>
                            <span className="text-xs text-secondary">
                                {totalPjesToRemove + totalDiariasToRemove} lançamento(s) na seleção atual
                            </span>
                            <div className="flex items-center gap-2.5">
                                <button
                                    type="button"
                                    onClick={onClose}
                                    className="btn-secondary px-4"
                                >
                                    Cancelar
                                </button>
                                <button
                                    type="button"
                                    disabled={!hasAnythingSelected}
                                    onClick={handleAdvanceToConfirm}
                                    className="inline-flex items-center justify-center gap-2 bg-danger hover:bg-rose-700 text-white px-4 py-2 rounded-lg text-sm font-semibold transition-all shadow-sm cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                                >
                                    <span>Avançar para Confirmação</span>
                                    <ArrowRight size={15} />
                                </button>
                            </div>
                        </>
                    ) : (
                        <>
                            <button
                                type="button"
                                disabled={submitting}
                                onClick={() => {
                                    setSafetyConfirmed(false);
                                    setStep('select');
                                }}
                                className="btn-secondary px-4 inline-flex items-center gap-1.5 disabled:opacity-50"
                            >
                                <ArrowLeft size={15} />
                                Voltar
                            </button>
                            <button
                                type="button"
                                disabled={submitting || !safetyConfirmed}
                                onClick={handleFinalConfirm}
                                className="inline-flex items-center justify-center gap-2 bg-danger hover:bg-rose-700 text-white px-5 py-2 rounded-lg text-sm font-semibold transition-all shadow-sm cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                            >
                                <Trash2 size={15} />
                                {submitting ? 'Zerando...' : 'Sim, Zerar Agora'}
                            </button>
                        </>
                    )}
                </div>
            </div>
        </div>,
        document.body
    );
};
