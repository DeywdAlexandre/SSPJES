import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, Save, X } from 'lucide-react';
import { cn } from '../../../lib/utils';
import { PermutaCampaignVolunteer } from '../../../types';

interface PermutaEditModalProps {
    isOpen: boolean;
    monthIso: string;
    volunteer: PermutaCampaignVolunteer | null;
    initialDays: number[];
    onClose: () => void;
    onSave: (days: number[], noPermutas: boolean) => Promise<void>;
}

const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

export const PermutaEditModal = ({
    isOpen,
    monthIso,
    volunteer,
    initialDays,
    onClose,
    onSave,
}: PermutaEditModalProps) => {
    const [selectedDays, setSelectedDays] = useState<number[]>([]);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (isOpen && volunteer) {
            const ordSet = new Set(volunteer.ordinary_days);
            setSelectedDays(initialDays.filter((d) => !ordSet.has(d)));
            setSaving(false);
        }
    }, [isOpen, volunteer, initialDays]);

    const monthMeta = useMemo(() => {
        const [year, month] = monthIso.split('-').map(Number);
        const daysInMonth = new Date(year, month, 0).getDate();
        const firstWeekday = new Date(year, month - 1, 1).getDay();
        const label = new Date(year, month - 1, 1).toLocaleString('pt-BR', {
            month: 'long',
            year: 'numeric',
        });
        return { daysInMonth, firstWeekday, label };
    }, [monthIso]);

    if (!isOpen || !volunteer) return null;

    const toggleDay = (day: number) => {
        if (volunteer.ordinary_days.includes(day)) return;
        setSelectedDays((prev) =>
            prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort((a, b) => a - b)
        );
    };

    const handleSubmit = async (forceNoPermutas = false) => {
        setSaving(true);
        try {
            const days = forceNoPermutas ? [] : selectedDays;
            await onSave(days, days.length === 0);
            onClose();
        } finally {
            setSaving(false);
        }
    };

    return createPortal(
        <div
            className="fixed inset-0 z-[120] flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
            onClick={() => !saving && onClose()}
        >
            <div
                className="card-panel w-full max-w-lg overflow-hidden animate-fade-in flex flex-col max-h-[90vh]"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="px-6 py-4 bg-elevated/80 border-b border-border flex items-center justify-between gap-3 shrink-0">
                    <div className="min-w-0">
                        <h3 className="text-base font-bold text-foreground truncate">
                            Editar Permutas — {volunteer.rank} {volunteer.war_name}
                        </h3>
                        <p className="text-xs text-secondary capitalize mt-0.5">{monthMeta.label}</p>
                    </div>
                    <button
                        type="button"
                        disabled={saving}
                        onClick={onClose}
                        className="text-secondary hover:text-foreground transition-colors cursor-pointer"
                    >
                        <X size={20} />
                    </button>
                </div>

                <div className="p-5 space-y-4 overflow-y-auto flex-1 min-h-0">
                    <div className="flex flex-wrap gap-3 text-[11px] bg-elevated/60 p-3 rounded-xl border border-border">
                        <span className="inline-flex items-center gap-1.5 text-secondary">
                            <span className="w-4 h-4 rounded bg-surface-hover border border-border text-[9px] font-bold flex items-center justify-center">
                                X
                            </span>
                            Ordinária 24h (travado)
                        </span>
                        <span className="inline-flex items-center gap-1.5 text-rose-500 font-semibold">
                            <span className="w-4 h-4 rounded bg-rose-500/20 border border-rose-500 text-[9px] font-extrabold flex items-center justify-center">
                                X
                            </span>
                            Permuta marcada ({selectedDays.length})
                        </span>
                    </div>

                    <div className="space-y-1.5">
                        <div className="grid grid-cols-7 gap-1.5 text-center text-[10px] font-bold uppercase text-secondary">
                            {WEEKDAYS.map((w) => (
                                <div key={w} className="py-1">
                                    {w}
                                </div>
                            ))}
                        </div>

                        <div className="grid grid-cols-7 gap-1.5">
                            {Array.from({ length: monthMeta.firstWeekday }, (_, idx) => (
                                <div key={`empty-${idx}`} className="h-11" />
                            ))}

                            {Array.from({ length: monthMeta.daysInMonth }, (_, i) => {
                                const day = i + 1;
                                const isOrdinary = volunteer.ordinary_days.includes(day);
                                const isOffice = volunteer.office_days.includes(day);
                                const isPermuta = selectedDays.includes(day);

                                return (
                                    <button
                                        key={day}
                                        type="button"
                                        disabled={isOrdinary || saving}
                                        onClick={() => toggleDay(day)}
                                        className={cn(
                                            'h-11 rounded-xl border flex flex-col items-center justify-center transition-all select-none',
                                            isOrdinary
                                                ? 'bg-surface-hover/80 border-border text-secondary/60 cursor-not-allowed'
                                                : isPermuta
                                                    ? 'bg-rose-500/18 border-rose-500 text-rose-500 cursor-pointer'
                                                    : 'bg-elevated/50 border-border text-foreground hover:border-primary/50 cursor-pointer'
                                        )}
                                    >
                                        <span className="text-[11px] font-mono font-bold leading-none">
                                            {day}
                                        </span>
                                        {isOrdinary ? (
                                            <span className="text-[8px] font-bold uppercase mt-0.5 opacity-75">
                                                ORD
                                            </span>
                                        ) : isPermuta ? (
                                            <span className="text-xs font-extrabold leading-none mt-0.5">
                                                X
                                            </span>
                                        ) : isOffice ? (
                                            <span className="text-[8px] font-bold text-primary/70 mt-0.5">
                                                EXP
                                            </span>
                                        ) : null}
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                </div>

                <div className="px-6 py-4 bg-elevated/50 border-t border-border flex flex-wrap justify-between gap-2 shrink-0">
                    <button
                        type="button"
                        disabled={saving}
                        onClick={() => handleSubmit(true)}
                        className="btn-secondary text-xs px-3"
                    >
                        <CheckCircle2 size={14} className="text-emerald-500" />
                        Marcar Sem Permutas
                    </button>

                    <div className="flex gap-2">
                        <button
                            type="button"
                            disabled={saving}
                            onClick={onClose}
                            className="btn-secondary px-4"
                        >
                            Cancelar
                        </button>
                        <button
                            type="button"
                            disabled={saving}
                            onClick={() => handleSubmit(false)}
                            className="btn-primary px-4"
                        >
                            <Save size={14} />
                            {saving ? 'Salvando...' : 'Salvar Alteração'}
                        </button>
                    </div>
                </div>
            </div>
        </div>,
        document.body
    );
};
