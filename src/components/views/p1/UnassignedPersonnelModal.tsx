import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, Search, UserX, X } from 'lucide-react';
import { Person } from '../../../types';

export interface UnassignedPersonItem {
    person: Person;
    obsText?: string;
}

interface UnassignedPersonnelModalProps {
    isOpen: boolean;
    onClose: () => void;
    personnel: UnassignedPersonItem[];
    currentMonth: string;
    hasActiveRoster: boolean;
}

export const UnassignedPersonnelModal = ({
    isOpen,
    onClose,
    personnel,
    currentMonth,
    hasActiveRoster,
}: UnassignedPersonnelModalProps) => {
    const [searchTerm, setSearchTerm] = useState('');

    const filtered = useMemo(() => {
        const q = searchTerm.trim().toLowerCase();
        if (!q) return personnel;
        return personnel.filter(({ person, obsText }) => {
            const haystack = `${person.rank} ${person.war_name} ${person.full_name || ''} ${person.id_number} ${obsText || ''}`.toLowerCase();
            return haystack.includes(q);
        });
    }, [personnel, searchTerm]);

    if (!isOpen) return null;

    return createPortal(
        <div
            className="fixed inset-0 z-[110] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
            onClick={onClose}
        >
            <div
                className="card-panel w-full max-w-2xl overflow-hidden animate-fade-in flex flex-col max-h-[88vh]"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="bg-elevated/80 px-6 py-4 border-b border-border flex items-center justify-between gap-3 shrink-0">
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-base font-bold text-foreground flex items-center gap-2">
                                <UserX size={18} className="text-purple-500 shrink-0" />
                                <span>Policiais Fora de Escala</span>
                            </h3>
                            <span className="badge-pill bg-purple-500/15 text-purple-500 border border-purple-500/25">
                                {personnel.length} {personnel.length === 1 ? 'policial' : 'policiais'}
                            </span>
                        </div>
                        <p className="text-xs text-secondary mt-0.5">
                            Prontos (não indisponíveis) sem alocação na escala ordinária de {currentMonth}.
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="text-secondary hover:text-foreground transition-colors cursor-pointer shrink-0"
                        title="Fechar"
                    >
                        <X size={20} />
                    </button>
                </div>

                <div className="p-4 border-b border-border space-y-3 shrink-0 bg-elevated/30">
                    {!hasActiveRoster && (
                        <div className="flex items-start gap-2.5 p-3 rounded-lg border border-amber-500/30 bg-amber-500/10 text-xs text-amber-400">
                            <AlertCircle size={16} className="shrink-0 mt-0.5" />
                            <span>
                                Nenhuma escala ordinária encontrada para este mês; todos os policiais prontos constam fora de escala.
                            </span>
                        </div>
                    )}

                    <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary" size={15} />
                        <input
                            type="text"
                            placeholder="Buscar por posto/graduação, nome ou matrícula..."
                            className="input-field w-full pl-9"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                        />
                    </div>
                </div>

                <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-border/60">
                    {filtered.length === 0 ? (
                        <div className="px-6 py-12 text-center text-sm text-secondary">
                            {personnel.length === 0
                                ? 'Todos os policiais prontos estão escalados neste mês.'
                                : 'Nenhum policial encontrado para a busca informada.'}
                        </div>
                    ) : (
                        filtered.map(({ person, obsText }) => (
                            <div
                                key={person.id}
                                className="px-6 py-3 flex items-center justify-between gap-3 hover:bg-surface-hover transition-colors"
                            >
                                <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className="text-xs font-bold text-purple-500 uppercase">
                                            {person.rank}
                                        </span>
                                        <span className="text-sm font-bold text-foreground truncate">
                                            {person.war_name}
                                        </span>
                                        <span className="text-[11px] font-mono text-secondary">
                                            Mat. {person.id_number}
                                        </span>
                                    </div>
                                    {person.full_name && (
                                        <div className="text-xs text-secondary truncate mt-0.5">
                                            {person.full_name}
                                        </div>
                                    )}
                                </div>

                                {obsText && (
                                    <span
                                        className="px-2 py-0.5 rounded-full bg-elevated border border-border text-[10px] font-medium text-secondary max-w-[180px] truncate shrink-0"
                                        title={obsText}
                                    >
                                        {obsText}
                                    </span>
                                )}
                            </div>
                        ))
                    )}
                </div>

                <div className="px-6 py-3.5 bg-elevated/50 border-t border-border flex items-center justify-between gap-3 shrink-0">
                    <span className="text-xs text-secondary">
                        Exibindo <strong className="text-foreground">{filtered.length}</strong> de{' '}
                        <strong className="text-foreground">{personnel.length}</strong>
                    </span>
                    <button type="button" onClick={onClose} className="btn-secondary px-5">
                        Fechar
                    </button>
                </div>
            </div>
        </div>,
        document.body
    );
};
