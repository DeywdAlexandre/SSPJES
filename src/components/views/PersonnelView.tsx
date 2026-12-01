import { Search, Trash2, Plus, Clock, Calendar, Upload } from 'lucide-react';
import { Person, P1Vacation, P1Absence } from '../../types';
import { differenceInDays, parseISO, startOfDay, endOfMonth, isBefore, format } from 'date-fns';
import { useAuth } from '../../context/AuthContext';

interface PersonnelViewProps {
    filteredPersonnel: Person[];
    searchTerm: string;
    setSearchTerm: (term: string) => void;
    handleAddPerson: () => void;
    handleUpdatePerson: (id: string, field: string, value: string) => void;
    handleDeletePerson: (id: string) => void;
    vacations: P1Vacation[];
    absences: P1Absence[];
    currentMonth: string; // YYYY-MM
    personnelAssignments?: Record<string, string>;
    onImportCSV?: () => void;
}

export const PersonnelView = ({
    filteredPersonnel,
    searchTerm,
    setSearchTerm,
    handleAddPerson,
    handleUpdatePerson,
    handleDeletePerson,
    vacations,
    absences,
    currentMonth,
    personnelAssignments = {},
    onImportCSV
}: PersonnelViewProps) => {
    const { roles } = useAuth();
    const canEdit = roles.is_master || roles.module_p1;

    const getStatusForPerson = (personId: string) => {
        // 1. Verificar Férias no mês selecionado
        const [year, month] = currentMonth.split('-').map(Number);
        const hasVacation = vacations.some(v => v.personnel_id === personId && v.month === month && v.year === year);
        if (hasVacation) return { type: 'FÉRIAS', color: 'text-warning' };

        // 2. Verificar Afastamentos (LTS, Licença, etc)
        const firstDayOfMonth = parseISO(`${currentMonth}-01`);
        const monthStart = startOfDay(firstDayOfMonth);
        const monthEnd = endOfMonth(firstDayOfMonth);

        const activeAbsence = absences.find(a => {
            if (a.personnel_id !== personId) return false;
            const start = parseISO(a.start_date);
            const end = a.end_date ? parseISO(a.end_date) : null;

            const startsBeforeOrDuring = start.getTime() <= monthEnd.getTime();
            const endsAfterOrDuring = end ? end.getTime() >= monthStart.getTime() : true;

            return startsBeforeOrDuring && endsAfterOrDuring;
        });

        if (activeAbsence) {
            return { type: activeAbsence.type, color: 'text-danger', details: activeAbsence };
        }

        return { type: 'ATIVO', color: 'text-success' };
    };

    const calculateRemainingDays = (endDate: string | null) => {
        if (!endDate) return null;
        try {
            const days = differenceInDays(parseISO(endDate), startOfDay(new Date()));
            return days >= 0 ? days : null;
        } catch {
            return null;
        }
    };

    return (
        <div className="space-y-6">
            <header className="flex items-center justify-between">
                <div>
                    <h2 className="text-2xl font-bold text-white">Sessão de Pessoal (P1)</h2>
                    <p className="text-secondary text-sm">Reflexo da prontidão para o período de <span className="text-primary font-bold">{currentMonth}</span>.</p>
                </div>
                <div className="flex gap-2">
                    {onImportCSV && canEdit && (
                        <button
                            onClick={onImportCSV}
                            className="bg-surface hover:bg-surface/80 text-secondary hover:text-white px-4 py-2 rounded-lg text-sm border border-border transition-all flex items-center gap-2"
                        >
                            <Upload size={14} />
                            Importar CSV Pecúlio
                        </button>
                    )}
                    {canEdit && (
                        <button
                            onClick={handleAddPerson}
                            className="btn-primary flex items-center gap-2"
                        >
                            <Plus size={16} />
                            Cadastrar Policial
                        </button>
                    )}
                </div>
            </header>

            <div className="flex gap-4">
                <div className="flex-1 relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary" size={14} />
                    <input
                        type="text"
                        placeholder="Busca universal (RH Master)..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="input-field w-full pl-10"
                    />
                </div>
            </div>

            <div className="border border-border overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm border-collapse min-w-[1000px]">
                        <thead className="bg-[#2a2d2e] text-[#bbbbbb] uppercase text-[10px] font-bold sticky top-0 z-10">
                            <tr>
                                <th className="px-4 py-3 border-b border-border w-24">Graduação</th>
                                <th className="px-4 py-3 border-b border-border w-32">Matrícula</th>
                                <th className="px-4 py-3 border-b border-border w-48">Nome</th>
                                <th className="px-4 py-3 border-b border-border w-32">Situação</th>
                                <th className="px-4 py-3 border-b border-border">Detalhes / Observações</th>
                                <th className="px-4 py-3 border-b border-border w-32">Escalas</th>
                                <th className="px-4 py-3 border-b border-border w-12 text-center"></th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                            {filteredPersonnel.length === 0 ? (
                                <tr className="border-b border-border">
                                    <td colSpan={7} className="px-6 py-8 text-center text-secondary">Nenhum policial encontrado.</td>
                                </tr>
                            ) : (
                                filteredPersonnel.map((p) => {
                                    const status = getStatusForPerson(p.id);
                                    const daysLeft = status.type !== 'ATIVO' && status.details?.end_date ? calculateRemainingDays(status.details.end_date) : null;

                                    return (
                                        <tr key={p.id} className="hover:bg-[#2a2d2e] transition-colors group">
                                            <td className="p-0 border-r border-border/50">
                                                <input
                                                    defaultValue={p.rank}
                                                    onBlur={(e) => handleUpdatePerson(p.id, 'rank', e.target.value)}
                                                    disabled={!canEdit}
                                                    className="w-full bg-transparent px-4 py-3 text-primary font-medium focus:bg-surface focus:outline-none border-none disabled:opacity-70 disabled:cursor-not-allowed"
                                                />
                                            </td>
                                            <td className="p-0 border-r border-border/50">
                                                <input
                                                    defaultValue={p.id_number}
                                                    onBlur={(e) => handleUpdatePerson(p.id, 'id_number', e.target.value)}
                                                    disabled={!canEdit}
                                                    className="w-full bg-transparent px-4 py-3 text-secondary font-mono text-[11px] focus:bg-surface focus:outline-none border-none disabled:opacity-70 disabled:cursor-not-allowed"
                                                />
                                            </td>
                                            <td className="p-0 border-r border-border/50 min-w-[200px]">
                                                <div className="flex flex-col">
                                                    <input
                                                        defaultValue={p.war_name}
                                                        placeholder="Nome de Guerra"
                                                        onBlur={(e) => handleUpdatePerson(p.id, 'war_name', e.target.value)}
                                                        disabled={!canEdit}
                                                        className="w-full bg-transparent px-4 pt-2 text-white font-bold truncate focus:bg-surface focus:outline-none border-none leading-tight disabled:opacity-70 disabled:cursor-not-allowed"
                                                    />
                                                    <input
                                                        defaultValue={p.full_name || ''}
                                                        placeholder="Nome Completo"
                                                        onBlur={(e) => handleUpdatePerson(p.id, 'full_name', e.target.value)}
                                                        disabled={!canEdit}
                                                        className="w-full bg-transparent px-4 pb-2 text-secondary text-[10px] truncate focus:bg-surface focus:outline-none border-none leading-tight italic disabled:opacity-70 disabled:cursor-not-allowed"
                                                    />
                                                </div>
                                            </td>
                                            <td className="px-4 py-3 border-r border-border/50 font-bold text-[11px]">
                                                <span className={status.color}>{status.type}</span>
                                            </td>
                                            <td className="px-4 py-3 border-r border-border/50 text-[11px] text-secondary">
                                                {status.type === 'FÉRIAS' && (
                                                    <div className="flex items-center gap-2">
                                                        <Clock size={12} className="text-warning" />
                                                        <span>Escala de Férias Anual</span>
                                                    </div>
                                                )}
                                                {status.type !== 'FÉRIAS' && status.type !== 'ATIVO' && (
                                                    <div className="flex flex-col gap-0.5">
                                                        <span className="font-medium text-white">{status.details?.observations}</span>
                                                        <div className="flex items-center gap-2">
                                                            <div className="flex items-center gap-1 opacity-60">
                                                                <Calendar size={10} />
                                                                <span>{status.details?.start_date ? format(parseISO(status.details.start_date), 'dd/MM/yyyy') : '-'}</span>
                                                                {status.details?.end_date && (
                                                                    <span>até {format(parseISO(status.details.end_date), 'dd/MM/yyyy')}</span>
                                                                )}
                                                            </div>
                                                            {daysLeft !== null && (
                                                                <span className="text-[10px] text-warning font-bold">({daysLeft} dias p/ retorno)</span>
                                                            )}
                                                        </div>
                                                    </div>
                                                )}
                                                {status.type === 'ATIVO' && <span className="opacity-30">Pronto para o serviço</span>}
                                            </td>
                                            <td className="px-4 py-3 border-r border-border/50 text-[11px] text-secondary">
                                                <div className="flex flex-col gap-1">
                                                    {personnelAssignments[p.id] ? (
                                                        <span className="text-primary font-bold uppercase">{personnelAssignments[p.id]}</span>
                                                    ) : (
                                                        <span className="text-secondary opacity-50 italic">Não vinculado</span>
                                                    )}
                                                </div>
                                            </td>
                                            <td className="px-2 py-2 text-center">
                                                {canEdit && (
                                                    <button
                                                        onClick={() => handleDeletePerson(p.id)}
                                                        className="text-danger opacity-0 group-hover:opacity-100 transition-opacity hover:scale-110"
                                                    >
                                                        <Trash2 size={14} />
                                                    </button>
                                                )}
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
};
