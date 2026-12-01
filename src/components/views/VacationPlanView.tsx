import { useState } from 'react';
import { Calendar, Plus, UserPlus, X, ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { Person, P1Vacation } from '../../types';
import { cn } from '../../lib/utils';
import { useAuth } from '../../context/AuthContext';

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
    const { roles } = useAuth();
    const canEdit = roles.is_master || roles.module_p1;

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
        <div className="space-y-6 h-full flex flex-col">
            <header className="flex items-center justify-between">
                <div>
                    <h2 className="text-2xl font-bold text-foreground flex items-center gap-2">
                        <Calendar className="text-primary" />
                        Plano Anual de Férias
                    </h2>
                    <p className="text-secondary text-sm">Organização da escala de férias do efetivo.</p>
                </div>

                <div className="flex items-center gap-4 bg-sidebar border border-border rounded px-4 py-2">
                    <button onClick={() => setSelectedYear(prev => prev - 1)} className="text-secondary hover:text-foreground transition-colors">
                        <ChevronLeft size={20} />
                    </button>
                    <span className="text-xl font-bold text-foreground min-w-[80px] text-center">{selectedYear}</span>
                    <button onClick={() => setSelectedYear(prev => prev + 1)} className="text-secondary hover:text-foreground transition-colors">
                        <ChevronRight size={20} />
                    </button>
                </div>
            </header>

            <div className="bg-sidebar border border-border rounded-lg p-4 flex items-center gap-4">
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
                        className="text-xs text-primary hover:underline font-bold uppercase tracking-widest"
                    >
                        Limpar Busca
                    </button>
                )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {MONTHS.map((monthName, idx) => {
                    const monthVacations = getVacationsForMonth(idx);
                    return (
                        <div key={idx} className="bg-sidebar border border-border rounded-lg flex flex-col h-[280px]">
                            <div className="p-3 border-b border-border flex items-center justify-between bg-surface/30">
                                <h3 className="font-bold text-primary uppercase text-xs tracking-wider">{monthName}</h3>
                                {canEdit && (
                                    <button
                                        onClick={() => setShowAddModal({ month: idx })}
                                        className="p-1 hover:bg-primary/20 rounded text-primary transition-colors"
                                        title="Adicionar Policial"
                                    >
                                        <UserPlus size={14} />
                                    </button>
                                )}
                            </div>

                            <div className="flex-1 overflow-y-auto p-2 space-y-1 custom-scrollbar">
                                {monthVacations.length === 0 ? (
                                    <div className="h-full flex flex-col items-center justify-center opacity-20 py-8">
                                        <Calendar size={32} />
                                        <span className="text-[10px] mt-2 font-medium">Sem férias lançadas</span>
                                    </div>
                                ) : (
                                    monthVacations.map(v => {
                                        const personName = getPersonName(v.personnel_id);
                                        const isMatch = globalSearch && personName.toLowerCase().includes(globalSearch.toLowerCase());

                                        return (
                                            <div
                                                key={v.id}
                                                className={cn(
                                                    "group flex items-center justify-between px-2 py-1.5 border rounded text-[11px] transition-all",
                                                    isMatch
                                                        ? "bg-primary/20 border-primary text-foreground shadow-[0_0_10px_rgba(78,201,176,0.3)]"
                                                        : "bg-sidebar border-border/30 text-secondary hover:text-foreground hover:border-primary/50"
                                                )}
                                            >
                                                <span className="truncate flex-1">{personName}</span>
                                                {canEdit && (
                                                    <button
                                                        onClick={() => handleRemoveVacation(v.personnel_id, idx + 1, selectedYear)}
                                                        className="opacity-0 group-hover:opacity-100 text-danger hover:scale-110 transition-all ml-2"
                                                    >
                                                        <X size={12} />
                                                    </button>
                                                )}
                                            </div>
                                        );
                                    })
                                )}
                            </div>

                            <div className="p-2 border-t border-border bg-surface/10 text-[10px] text-secondary flex justify-between">
                                <span>Total no mês:</span>
                                <span className="font-bold text-foreground">{monthVacations.length}</span>
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* Relatório de Pendências */}
            <div className="bg-sidebar border border-border rounded-lg overflow-hidden">
                <div className="px-4 py-3 border-b border-border bg-surface/30 flex items-center justify-between">
                    <h3 className="text-xs font-bold text-warning uppercase tracking-widest flex items-center gap-2">
                        <UserPlus size={14} />
                        Pendências de Agendamento ({selectedYear})
                    </h3>
                    <span className="text-[10px] text-secondary">Policiais sem férias marcadas neste ano</span>
                </div>
                <div className="p-4 grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-2 max-h-[200px] overflow-y-auto custom-scrollbar">
                    {pendingPersonnel.length === 0 ? (
                        <div className="col-span-full py-4 text-center text-xs text-success font-medium">
                            ✓ Todo o efetivo está com férias agendadas para {selectedYear}!
                        </div>
                    ) : (
                        pendingPersonnel.map(p => (
                            <div key={p.id} className="px-3 py-2 bg-surface/20 border border-border/30 rounded text-[10px] text-secondary flex flex-col">
                                <span className="text-foreground font-bold truncate">{p.rank} {p.war_name}</span>
                                <span className="opacity-50 font-mono">{p.id_number}</span>
                            </div>
                        ))
                    )}
                </div>
            </div>

            {/* Modal de Adição Simplificado */}
            {showAddModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
                    <div className="bg-sidebar border border-border rounded-xl shadow-2xl w-full max-w-md flex flex-col max-h-[80vh]">
                        <div className="p-4 border-b border-border flex items-center justify-between">
                            <h3 className="font-bold text-foreground flex items-center gap-2">
                                <Plus size={18} className="text-primary" />
                                Lançar Férias - {MONTHS[showAddModal.month]}
                            </h3>
                            <button onClick={() => setShowAddModal(null)} className="text-secondary hover:text-foreground">
                                <X size={20} />
                            </button>
                        </div>

                        <div className="p-4 space-y-4 flex-1 flex flex-col overflow-hidden">
                            <div className="relative">
                                <input
                                    autoFocus
                                    type="text"
                                    placeholder="Buscar policial..."
                                    className="input-field w-full pl-4"
                                    value={searchTerm}
                                    onChange={(e) => setSearchTerm(e.target.value)}
                                />
                            </div>

                            <div className="flex-1 overflow-y-auto space-y-1 pr-2 custom-scrollbar">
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
                                                "w-full text-left px-4 py-2 rounded text-xs transition-colors border flex flex-col gap-1",
                                                isOnThisMonthVacation
                                                    ? "bg-surface/20 border-border/20 text-secondary cursor-not-allowed italic"
                                                    : "bg-surface/50 border-border/30 text-foreground hover:bg-primary/20 hover:border-primary/50"
                                            )}
                                        >
                                            <div className="flex justify-between items-center w-full">
                                                <span className="font-bold">{p.rank} {p.war_name}</span>
                                                <span className="text-[9px] opacity-50 font-mono">{p.id_number}</span>
                                            </div>
                                            {otherVacationMonths.length > 0 && (
                                                <div className="text-[9px] text-warning font-medium flex items-center gap-1">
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
