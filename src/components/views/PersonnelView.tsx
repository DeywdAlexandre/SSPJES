import { useState, useMemo } from 'react';
import { Search, Trash2, Plus, Clock, Calendar, Upload, Users, Edit2 } from 'lucide-react';
import { Person, P1Vacation, P1Absence } from '../../types';
import { differenceInDays, parseISO, startOfDay, format } from 'date-fns';
import { useAuth } from '../../context/AuthContext';
import { PageHeader } from '../ui/PageHeader';
import { cn } from '../../lib/utils';
import { PersonnelModal } from './personnel/PersonnelModal';
import { resolvePersonReadiness } from '../../logic/personnelStatus';

interface PersonnelViewProps {
    filteredPersonnel: Person[];
    searchTerm: string;
    setSearchTerm: (term: string) => void;
    handleAddPerson: (data: Partial<Person>) => Promise<void>;
    handleUpdatePerson: (id: string, field: string, value: string) => void;
    handleSavePerson: (id: string, data: Partial<Person>) => Promise<void>;
    handleDeletePerson: (id: string) => void;
    vacations: P1Vacation[];
    absences: P1Absence[];
    currentMonth: string; // YYYY-MM
    personnelAssignments?: Record<string, string>;
    onImportCSV?: () => void;
}

type StatusFilter = 'ALL' | 'ATIVO' | 'FERIAS' | 'AFASTADO';

export const PersonnelView = ({
    filteredPersonnel,
    searchTerm,
    setSearchTerm,
    handleAddPerson,
    handleUpdatePerson,
    handleSavePerson,
    handleDeletePerson,
    vacations,
    absences,
    currentMonth,
    personnelAssignments = {},
    onImportCSV,
}: PersonnelViewProps) => {
    const { canEditTab } = useAuth();
    const canEdit = canEditTab('p1-peculio');
    const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
    const [modalOpen, setModalOpen] = useState(false);
    const [editingPerson, setEditingPerson] = useState<Person | null>(null);

    const getStatusForPerson = (person: Person) =>
        resolvePersonReadiness(person, vacations, absences, currentMonth);

    const calculateRemainingDays = (endDate: string | null) => {
        if (!endDate) return null;
        try {
            const days = differenceInDays(parseISO(endDate), startOfDay(new Date()));
            return days >= 0 ? days : null;
        } catch {
            return null;
        }
    };

    const counts = useMemo(() => {
        const c = { ALL: filteredPersonnel.length, ATIVO: 0, FERIAS: 0, AFASTADO: 0 };
        filteredPersonnel.forEach((p) => {
            const s = getStatusForPerson(p);
            c[s.category]++;
        });
        return c;
    }, [filteredPersonnel, vacations, absences, currentMonth]);

    const visibleList = useMemo(() => {
        if (statusFilter === 'ALL') return filteredPersonnel;
        return filteredPersonnel.filter((p) => getStatusForPerson(p).category === statusFilter);
    }, [filteredPersonnel, statusFilter, vacations, absences, currentMonth]);

    return (
        <div className="space-y-5 max-w-7xl mx-auto">
            <PageHeader
                icon={<Users size={22} />}
                title="Pecúlio — Efetivo (P1)"
                badge={`${filteredPersonnel.length} policiais`}
                subtitle={
                    <>
                        Reflexo de prontidão e vínculo de escalas para <span className="font-semibold text-primary">{currentMonth}</span>.
                    </>
                }
                actions={
                    <>
                        {onImportCSV && canEdit && (
                            <button onClick={onImportCSV} className="btn-secondary">
                                <Upload size={15} />
                                Importar CSV
                            </button>
                        )}
                        {canEdit && (
                            <button
                                onClick={() => {
                                    setEditingPerson(null);
                                    setModalOpen(true);
                                }}
                                className="btn-primary"
                            >
                                <Plus size={16} />
                                Cadastrar Policial
                            </button>
                        )}
                    </>
                }
            />

            {/* Search & Status Filters */}
            <div className="flex flex-col md:flex-row md:items-center gap-3">
                <div className="flex-1 relative">
                    <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-secondary" size={16} />
                    <input
                        type="text"
                        placeholder="Buscar por nome, nome de guerra, matrícula, posto ou função..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="input-field w-full pl-10"
                    />
                </div>

                <div className="flex items-center gap-1.5 bg-sidebar border border-border rounded-xl p-1 overflow-x-auto shrink-0">
                    {(
                        [
                            { id: 'ALL', label: 'Todos', count: counts.ALL },
                            { id: 'ATIVO', label: 'Ativos', count: counts.ATIVO },
                            { id: 'FERIAS', label: 'Férias', count: counts.FERIAS },
                            { id: 'AFASTADO', label: 'Afastados', count: counts.AFASTADO },
                        ] as const
                    ).map((f) => (
                        <button
                            key={f.id}
                            onClick={() => setStatusFilter(f.id)}
                            className={cn(
                                'px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap',
                                statusFilter === f.id
                                    ? 'bg-primary text-white shadow-2xs'
                                    : 'text-secondary hover:text-foreground hover:bg-surface-hover'
                            )}
                        >
                            <span>{f.label}</span>
                            <span
                                className={cn(
                                    'px-1.5 py-0.2 rounded-full text-[10px] font-mono',
                                    statusFilter === f.id ? 'bg-white/20 text-white' : 'bg-surface-hover text-secondary'
                                )}
                            >
                                {f.count}
                            </span>
                        </button>
                    ))}
                </div>
            </div>

            {/* Table */}
            <div className="card-panel overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm border-collapse min-w-[960px]">
                        <thead className="bg-elevated text-secondary uppercase text-[10px] font-bold tracking-wider sticky top-0 z-10 border-b border-border">
                            <tr>
                                <th className="px-4 py-3 w-28">Graduação</th>
                                <th className="px-4 py-3 w-32">Matrícula</th>
                                <th className="px-4 py-3 min-w-[220px]">Nome</th>
                                <th className="px-4 py-3 w-32">Situação</th>
                                <th className="px-4 py-3">Detalhes / Observações</th>
                                <th className="px-4 py-3 w-44">Escala Ordinária</th>
                                <th className="px-3 py-3 w-24 text-center">Ações</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border/60">
                            {visibleList.length === 0 ? (
                                <tr>
                                    <td colSpan={7} className="px-6 py-12 text-center text-secondary text-sm">
                                        Nenhum policial encontrado para este filtro.
                                    </td>
                                </tr>
                            ) : (
                                visibleList.map((p) => {
                                    const status = getStatusForPerson(p);
                                    const daysLeft =
                                        status.type !== 'ATIVO' && status.details?.end_date
                                            ? calculateRemainingDays(status.details.end_date)
                                            : null;

                                    return (
                                        <tr
                                            key={`${p.id}-${p.rank}-${p.id_number}-${p.war_name}-${p.full_name || ''}-${p.role || ''}-${p.status_obs || ''}`}
                                            className="hover:bg-surface-hover/60 transition-colors group"
                                        >
                                            <td className="p-1.5 border-r border-border/40">
                                                <input
                                                    defaultValue={p.rank}
                                                    onBlur={(e) => handleUpdatePerson(p.id, 'rank', e.target.value)}
                                                    disabled={!canEdit}
                                                    className="w-full bg-transparent px-2.5 py-2 rounded-md text-primary font-semibold text-xs focus:bg-elevated focus:outline-none focus:ring-1 focus:ring-primary/40 disabled:opacity-70 disabled:cursor-not-allowed"
                                                />
                                            </td>
                                            <td className="p-1.5 border-r border-border/40">
                                                <input
                                                    defaultValue={p.id_number}
                                                    onBlur={(e) => handleUpdatePerson(p.id, 'id_number', e.target.value)}
                                                    disabled={!canEdit}
                                                    className="w-full bg-transparent px-2.5 py-2 rounded-md text-secondary font-mono text-xs focus:bg-elevated focus:text-foreground focus:outline-none focus:ring-1 focus:ring-primary/40 disabled:opacity-70 disabled:cursor-not-allowed"
                                                />
                                            </td>
                                            <td className="p-1.5 border-r border-border/40">
                                                <div className="flex flex-col">
                                                    <input
                                                        defaultValue={p.war_name}
                                                        placeholder="Nome de Guerra"
                                                        onBlur={(e) => handleUpdatePerson(p.id, 'war_name', e.target.value)}
                                                        disabled={!canEdit}
                                                        className="w-full bg-transparent px-2.5 pt-1 text-foreground font-semibold text-sm truncate rounded-t-md focus:bg-elevated focus:outline-none disabled:opacity-70 disabled:cursor-not-allowed"
                                                    />
                                                    <input
                                                        defaultValue={p.full_name || ''}
                                                        placeholder="Nome Completo"
                                                        onBlur={(e) => handleUpdatePerson(p.id, 'full_name', e.target.value)}
                                                        disabled={!canEdit}
                                                        className="w-full bg-transparent px-2.5 pb-1 text-secondary text-[11px] truncate rounded-b-md focus:bg-elevated focus:outline-none disabled:opacity-70 disabled:cursor-not-allowed"
                                                    />
                                                </div>
                                            </td>
                                            <td className="px-4 py-2.5 border-r border-border/40">
                                                <span className={cn('badge-pill border uppercase', status.badgeClass)}>
                                                    {status.type}
                                                </span>
                                            </td>
                                            <td className="px-4 py-2.5 border-r border-border/40 text-xs text-secondary">
                                                {status.type === 'FÉRIAS' && (
                                                    <div className="flex flex-col gap-0.5">
                                                        <div className="flex items-center gap-2">
                                                            <Clock size={13} className="text-amber-500 shrink-0" />
                                                            <span>{status.obsText || 'Escala de Férias Anual'}</span>
                                                        </div>
                                                    </div>
                                                )}
                                                {status.type !== 'FÉRIAS' && status.type !== 'ATIVO' && (
                                                    <div className="flex flex-col gap-0.5">
                                                        <span className="font-medium text-foreground">
                                                            {status.details?.observations || status.obsText || 'Afastamento registrado'}
                                                        </span>
                                                        {status.details && (
                                                            <div className="flex items-center gap-2 text-[11px]">
                                                                <span className="flex items-center gap-1">
                                                                    <Calendar size={11} />
                                                                    {status.details?.start_date
                                                                        ? format(parseISO(status.details.start_date), 'dd/MM/yyyy')
                                                                        : '-'}
                                                                    {status.details?.end_date &&
                                                                        ` até ${format(parseISO(status.details.end_date), 'dd/MM/yyyy')}`}
                                                                </span>
                                                                {daysLeft !== null && (
                                                                    <span className="text-amber-500 font-semibold">
                                                                        ({daysLeft}d p/ retorno)
                                                                    </span>
                                                                )}
                                                            </div>
                                                        )}
                                                    </div>
                                                )}
                                                {status.type === 'ATIVO' && (
                                                    status.obsText ? (
                                                        <span className="font-medium text-amber-500">
                                                            {status.obsText}
                                                        </span>
                                                    ) : (
                                                        <span className="text-secondary/60">Pronto para o serviço</span>
                                                    )
                                                )}
                                            </td>
                                            <td className="px-4 py-2.5 border-r border-border/40 text-xs">
                                                {personnelAssignments[p.id] ? (
                                                    <span className="text-primary font-semibold uppercase text-[11px]">
                                                        {personnelAssignments[p.id]}
                                                    </span>
                                                ) : (
                                                    <span className="text-secondary/50 italic">Não vinculado</span>
                                                )}
                                            </td>
                                            <td className="px-2 py-2 text-center">
                                                {canEdit && (
                                                    <div className="flex items-center justify-center gap-1">
                                                        <button
                                                            onClick={() => {
                                                                setEditingPerson(p);
                                                                setModalOpen(true);
                                                            }}
                                                            className="p-1.5 rounded-lg text-primary hover:bg-primary/10 transition-colors cursor-pointer"
                                                            title="Editar Policial"
                                                            aria-label={`Editar ${p.war_name}`}
                                                        >
                                                            <Edit2 size={14} />
                                                        </button>
                                                        <button
                                                            onClick={() => handleDeletePerson(p.id)}
                                                            className="p-1.5 rounded-lg text-danger hover:bg-danger/10 transition-colors cursor-pointer"
                                                            title="Mover para a Lixeira"
                                                            aria-label={`Excluir ${p.war_name}`}
                                                        >
                                                            <Trash2 size={14} />
                                                        </button>
                                                    </div>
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

            <PersonnelModal
                isOpen={modalOpen}
                person={editingPerson}
                onClose={() => {
                    setModalOpen(false);
                    setEditingPerson(null);
                }}
                onSubmit={async (data) => {
                    if (editingPerson) {
                        await handleSavePerson(editingPerson.id, data);
                    } else {
                        await handleAddPerson(data);
                    }
                }}
            />
        </div>
    );
};
