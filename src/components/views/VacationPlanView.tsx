import { useState } from 'react';
import { Calendar, Plus, UserPlus, X, ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { Person, P1Vacation } from '../../types';
import { cn } from '../../lib/utils';
import { useAuth } from '../../context/AuthContext';
import { PageHeader } from '../ui/PageHeader';

interface VacationPlanViewProps {
    personnel: Person[];
    vacations: P1Vacation[];
    handleAddVacation: (personnelId: string, month: number, year: number) => Promise<void>;
    handleRemoveVacation: (personnelId: string, month: number, year: number) => Promise<void>;
}

const MONTHS = [
    "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
    "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"
];

export const VacationPlanView = ({
    personnel,
    vacations,
    handleAddVacation,
    handleRemoveVacation
}: VacationPlanViewProps) => {
    const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
    const [showAddModal, setShowAddModal] = useState<{ month: number } | null>(null);
    const [searchTerm, setSearchTerm] = useState("");
    const [globalSearch, setGlobalSearch] = useState("");
    const { canEditTab } = useAuth();
    const canEdit = canEditTab('p1-vacations');

    const filteredPersonnel = personnel.filter(p =>
        p.war_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        p.id_number.toLowerCase().includes(searchTerm.toLowerCase())
    );

    const getVacationsForMonth = (month: number) => {
        return vacations.filter(v => v.month === month + 1 && v.year === selectedYear);
    };

    const getPersonName = (id: string) => {
        const p = personnel.find(p => p.id === id);
        return p ? `${p.rank} ${p.war_name}` : "Desconhecido";
    };

    const pendingPersonnel = personnel.filter(p =>
        !vacations.some(v => v.personnel_id === p.id && v.year === selectedYear)
    );

    return (
        <div className="space-y-6 h-full flex flex-col animate-fade-in">
            <PageHeader
                icon={<Calendar size={22} />}
                title="Plano Anual de Férias"
                subtitle="Organização da escala de férias do efetivo."
                actions={
                    <div className="flex items-center gap-1 bg-elevated border border-border rounded-xl p-0.5">
                        <button
                            onClick={() => setSelectedYear(prev => prev - 1)}
                            className="p-2 hover:bg-surface-hover rounded-lg text-secondary hover:text-foreground transition-colors cursor-pointer"
                            title="Ano anterior"
                        >
                            <ChevronLeft size={18} />
                        </button>
                        <span className="font-mono tabular-nums text-base font-bold text-foreground min-w-[72px] text-center px-2">
                            {selectedYear}
                        </span>
                        <button
                            onClick={() => setSelectedYear(prev => prev + 1)}
                            className="p-2 hover:bg-surface-hover rounded-lg text-secondary hover:text-foreground transition-colors cursor-pointer"
                            title="Próximo ano"
                        >
                            <ChevronRight size={18} />
                        </button>
                    </div>
                }
            />

            <div className="card-panel p-4 flex items-center gap-4">
                <div className="flex-1 relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary" size={16} />
                    <input
                        type="text"
                        placeholder="Localizar policial no plano de férias (ex: 'Silva')..."
                        className="input-field w-full pl-10"
                        value={globalSearch}
                        onChange={(e) => setGlobalSearch(e.target.value)}
                    />
                </div>
                {globalSearch && (
                    <button
                        onClick={() => setGlobalSearch("")}
                        className="text-xs text-primary hover:underline font-bold uppercase tracking-widest cursor-pointer"
                    >
                        Limpar Busca
                    </button>
                )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {MONTHS.map((monthName, idx) => {
                    const monthVacations = getVacationsForMonth(idx);
                    return (
                        <div key={idx} className="card-panel flex flex-col h-[280px] overflow-hidden">
                            <div className="p-3 border-b border-border flex items-center justify-between bg-elevated">
                                <h3 className="font-bold text-primary uppercase text-xs tracking-wider">{monthName}</h3>
                                {canEdit && (
                                    <button
                                        onClick={() => setShowAddModal({ month: idx })}
                                        className="p-1.5 hover:bg-primary/15 rounded-lg text-primary transition-colors cursor-pointer"
                                        title="Adicionar Policial"
                                    >
                                        <UserPlus size={14} />
                                    </button>
                                )}
                            </div>

                            <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
                                {monthVacations.length === 0 ? (
                                    <div className="h-full flex flex-col items-center justify-center text-secondary/40 py-8">
                                        <Calendar size={30} />
                                        <span className="text-[11px] mt-2 font-medium">Sem férias lançadas</span>
                                    </div>
                                ) : (
                                    monthVacations.map(v => {
                                        const personName = getPersonName(v.personnel_id);
                                        const isMatch = globalSearch && personName.toLowerCase().includes(globalSearch.toLowerCase());

                                        return (
                                            <div
                                                key={v.id}
                                                className={cn(
                                                    "group flex items-center justify-between px-2.5 py-1.5 border rounded-lg text-[11px] transition-all",
                                                    isMatch
                                                        ? "bg-primary/15 border-primary text-foreground font-semibold ring-2 ring-primary/30"
                                                        : "bg-elevated border-border text-foreground hover:border-primary/50"
                                                )}
                                            >
                                                <span className="truncate flex-1">{personName}</span>
                                                {canEdit && (
                                                    <button
                                                        onClick={() => handleRemoveVacation(v.personnel_id, idx + 1, selectedYear)}
                                                        className="opacity-0 group-hover:opacity-100 text-danger hover:scale-110 transition-all ml-2 cursor-pointer"
                                                        title="Remover"
                                                    >
                                                        <X size={12} />
                                                    </button>
                                                )}
                                            </div>
                                        );
                                    })
                                )}
                            </div>

                            <div className="px-3 py-2 border-t border-border bg-elevated text-[10px] text-secondary flex justify-between items-center">
                                <span>Total no mês:</span>
                                <span className="font-mono tabular-nums font-bold text-foreground">{monthVacations.length}</span>
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* Relatório de Pendências */}
            <div className="card-panel overflow-hidden">
                <div className="px-4 py-3 border-b border-border bg-elevated flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-bold text-warning uppercase tracking-widest flex items-center gap-2">
                        <UserPlus size={14} />
                        Pendências de Agendamento ({selectedYear})
                    </h3>
                    <span className="text-[11px] text-secondary">Policiais sem férias marcadas neste ano</span>
                </div>
                <div className="p-4 grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-2 max-h-[200px] overflow-y-auto">
                    {pendingPersonnel.length === 0 ? (
                        <div className="col-span-full py-4 text-center text-xs text-success font-semibold">
                            ✓ Todo o efetivo está com férias agendadas para {selectedYear}!
                        </div>
                    ) : (
                        pendingPersonnel.map(p => (
                            <div key={p.id} className="px-3 py-2 bg-elevated border border-border rounded-lg text-[10px] text-secondary flex flex-col">
                                <span className="text-foreground font-bold truncate">{p.rank} {p.war_name}</span>
                                <span className="font-mono tabular-nums">{p.id_number}</span>
                            </div>
                        ))
                    )}
                </div>
            </div>

            {/* Modal de Adição Simplificado */}
            {showAddModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
                    <div className="card-panel w-full max-w-md flex flex-col max-h-[80vh] animate-fade-in">
                        <div className="p-4 border-b border-border flex items-center justify-between">
                            <h3 className="font-bold text-foreground flex items-center gap-2">
                                <Plus size={18} className="text-primary" />
                                Lançar Férias - {MONTHS[showAddModal.month]}
                            </h3>
                            <button onClick={() => setShowAddModal(null)} className="text-secondary hover:text-foreground cursor-pointer">
                                <X size={20} />
                            </button>
                        </div>

                        <div className="p-4 space-y-4 flex-1 flex flex-col overflow-hidden">
                            <div className="relative">
                                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary" size={15} />
                                <input
                                    autoFocus
                                    type="text"
                                    placeholder="Buscar policial..."
                                    className="input-field w-full pl-9"
                                    value={searchTerm}
                                    onChange={(e) => setSearchTerm(e.target.value)}
                                />
                            </div>

                            <div className="flex-1 overflow-y-auto space-y-1.5 pr-1">
                                {filteredPersonnel.map(p => {
                                    const isOnThisMonthVacation = vacations.some(v => v.personnel_id === p.id && v.month === showAddModal.month + 1 && v.year === selectedYear);
                                    const otherVacationMonths = vacations
                                        .filter(v => v.personnel_id === p.id && v.year === selectedYear && v.month !== showAddModal.month + 1)
                                        .map(v => MONTHS[v.month - 1]);

                                    return (
                                        <button
                                            key={p.id}
                                            disabled={isOnThisMonthVacation}
                                            onClick={() => {
                                                handleAddVacation(p.id, showAddModal.month + 1, selectedYear);
                                                setShowAddModal(null);
                                                setSearchTerm("");
                                            }}
                                            className={cn(
                                                "w-full text-left px-4 py-2.5 rounded-lg text-xs transition-colors border flex flex-col gap-1",
                                                isOnThisMonthVacation
                                                    ? "bg-surface border-border/50 text-secondary cursor-not-allowed opacity-60 italic"
                                                    : "bg-elevated border-border text-foreground hover:bg-primary/15 hover:border-primary/50 cursor-pointer"
                                            )}
                                        >
                                            <div className="flex justify-between items-center w-full">
                                                <span className="font-bold">{p.rank} {p.war_name}</span>
                                                <span className="text-[10px] text-secondary font-mono tabular-nums">{p.id_number}</span>
                                            </div>
                                            {otherVacationMonths.length > 0 && (
                                                <div className="text-[10px] text-warning font-medium flex items-center gap-1">
                                                    <Calendar size={10} />
                                                    Já agendado em: {otherVacationMonths.join(", ")}
                                                </div>
                                            )}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};
