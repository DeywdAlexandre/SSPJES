import { useMemo, useState } from 'react';
import {
    Building2,
    Car,
    Edit2,
    Phone,
    Plus,
    Search,
    ShieldCheck,
    Trash2,
    Users,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { cn } from '../../lib/utils';
import { Person } from '../../types';
import { PageHeader } from '../ui/PageHeader';
import { StatCard } from '../ui/StatCard';
import { ExternalPersonModal } from './pjes/ExternalPersonModal';

interface PjesExternalPersonnelViewProps {
    externalPersonnel: Person[];
    loading: boolean;
    onAdd: (data: Partial<Person>) => Promise<void>;
    onUpdate: (id: string, data: Partial<Person>) => Promise<void>;
    onDelete: (person: Person) => Promise<void>;
}

export const PjesExternalPersonnelView = ({
    externalPersonnel,
    loading,
    onAdd,
    onUpdate,
    onDelete,
}: PjesExternalPersonnelViewProps) => {
    const { canEditTab } = useAuth();
    const canEdit = canEditTab('pjes-volunteers');

    const [search, setSearch] = useState('');
    const [omeFilter, setOmeFilter] = useState<string>('ALL');
    const [modalOpen, setModalOpen] = useState(false);
    const [editingPerson, setEditingPerson] = useState<Person | null>(null);

    const distinctOmes = useMemo(() => {
        const set = new Set<string>();
        for (const p of externalPersonnel) {
            const ome = (p.origin_ome || '').trim().toUpperCase();
            if (ome) set.add(ome);
        }
        return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
    }, [externalPersonnel]);

    const filteredList = useMemo(() => {
        const q = search.trim().toLowerCase();
        return externalPersonnel.filter((p) => {
            if (omeFilter !== 'ALL' && (p.origin_ome || '').toUpperCase() !== omeFilter) {
                return false;
            }
            if (!q) return true;
            return (
                p.war_name.toLowerCase().includes(q) ||
                (p.full_name || '').toLowerCase().includes(q) ||
                p.id_number.toLowerCase().includes(q) ||
                p.rank.toLowerCase().includes(q) ||
                (p.origin_ome || '').toLowerCase().includes(q)
            );
        });
    }, [externalPersonnel, search, omeFilter]);

    const driversCount = useMemo(
        () => externalPersonnel.filter((p) => Boolean(p.is_driver)).length,
        [externalPersonnel]
    );

    const handleSaveModal = async (data: Partial<Person>, editingId?: string) => {
        if (editingId) {
            await onUpdate(editingId, data);
        } else {
            await onAdd(data);
        }
    };

    return (
        <div className="space-y-6 pb-10 animate-fade-in">
            <PageHeader
                icon={<Building2 size={22} />}
                title="Efetivo Externo (Outras OMEs)"
                subtitle="Cadastro isolado para policiais de outras unidades que concorrem apenas a PJES e Diárias na 9ª CIPM."
                actions={
                    canEdit ? (
                        <button
                            type="button"
                            onClick={() => {
                                setEditingPerson(null);
                                setModalOpen(true);
                            }}
                            className="btn-primary px-4"
                        >
                            <Plus size={16} />
                            Novo Policial Externo
                        </button>
                    ) : undefined
                }
            />

            <div className="p-4 rounded-xl bg-violet-500/10 border border-violet-500/30 text-xs text-foreground flex items-start gap-3">
                <ShieldCheck size={17} className="text-violet-400 shrink-0 mt-0.5" />
                <div className="leading-relaxed">
                    <strong>Isolamento total garantido:</strong> os policiais cadastrados aqui são armazenados separadamente e{' '}
                    <strong>não aparecem</strong> no Pecúlio (RH), Férias, Afastamentos, Escala Ordinária, Boletins ou Frota da 9ª CIPM. Eles ficam disponíveis exclusivamente em{' '}
                    <strong>Voluntários & Cotas</strong>, <strong>Coleta OPS & Permutas</strong>, <strong>Grade/Central PJES</strong>, <strong>Saídas</strong> e <strong>Financeiro</strong> (com prioridade automática para o efetivo da casa no Robô).
                </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <StatCard
                    icon={<Users size={20} />}
                    label="Externos Ativos"
                    value={externalPersonnel.length}
                    hint="Disponíveis para PJES & Diárias"
                    tone="blue"
                />
                <StatCard
                    icon={<Building2 size={20} />}
                    label="OMEs de Origem"
                    value={distinctOmes.length}
                    hint="Unidades distintas cadastradas"
                    tone="emerald"
                />
                <StatCard
                    icon={<Car size={20} />}
                    label="Motoristas Externos"
                    value={driversCount}
                    hint="Habilitados para vagas CNH"
                    tone="amber"
                />
            </div>

            <div className="card-panel overflow-hidden flex flex-col">
                <div className="p-4 border-b border-border bg-elevated/60 flex flex-wrap items-center justify-between gap-3">
                    <div className="relative flex-1 min-w-[220px]">
                        <Search
                            className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary pointer-events-none"
                            size={15}
                        />
                        <input
                            type="text"
                            placeholder="Buscar por nome, matrícula ou OME..."
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            className="input-field w-full pl-9"
                        />
                    </div>

                    {distinctOmes.length > 0 && (
                        <select
                            value={omeFilter}
                            onChange={(e) => setOmeFilter(e.target.value)}
                            className="input-field text-xs font-semibold w-full sm:w-52"
                        >
                            <option value="ALL">Todas as OMEs ({distinctOmes.length})</option>
                            {distinctOmes.map((ome) => (
                                <option key={ome} value={ome}>
                                    {ome}
                                </option>
                            ))}
                        </select>
                    )}
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full text-sm border-collapse min-w-[760px]">
                        <thead className="bg-elevated text-secondary uppercase text-[10px] font-bold border-b border-border">
                            <tr>
                                <th className="px-4 py-3 text-left">Grad.</th>
                                <th className="px-4 py-3 text-left">Matrícula</th>
                                <th className="px-4 py-3 text-left">Nome de Guerra</th>
                                <th className="px-4 py-3 text-left">OME Origem</th>
                                <th className="px-4 py-3 text-center">Motorista</th>
                                <th className="px-4 py-3 text-left">Contato / Obs.</th>
                                {canEdit && <th className="px-4 py-3 text-right">Ações</th>}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border/50">
                            {loading ? (
                                <tr>
                                    <td
                                        colSpan={canEdit ? 7 : 6}
                                        className="px-4 py-10 text-center text-secondary italic"
                                    >
                                        Carregando efetivo externo...
                                    </td>
                                </tr>
                            ) : filteredList.length === 0 ? (
                                <tr>
                                    <td
                                        colSpan={canEdit ? 7 : 6}
                                        className="px-4 py-10 text-center text-secondary"
                                    >
                                        {externalPersonnel.length === 0
                                            ? 'Nenhum policial externo cadastrado ainda. Clique em "Novo Policial Externo" para começar.'
                                            : 'Nenhum resultado encontrado para o filtro aplicado.'}
                                    </td>
                                </tr>
                            ) : (
                                filteredList.map((p) => (
                                    <tr key={p.id} className="hover:bg-surface-hover/70 transition-colors">
                                        <td className="px-4 py-3 font-bold text-secondary whitespace-nowrap">
                                            {p.rank}
                                        </td>
                                        <td className="px-4 py-3 font-mono text-xs text-secondary whitespace-nowrap">
                                            {p.id_number}
                                        </td>
                                        <td className="px-4 py-3">
                                            <div className="font-bold text-foreground">{p.war_name}</div>
                                            {p.full_name && p.full_name !== p.war_name && (
                                                <div className="text-[11px] text-secondary truncate max-w-[240px]">
                                                    {p.full_name}
                                                </div>
                                            )}
                                        </td>
                                        <td className="px-4 py-3">
                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-violet-500/15 text-violet-300 border border-violet-500/30 text-[11px] font-bold uppercase">
                                                <Building2 size={11} />
                                                {p.origin_ome || 'EXTERNO'}
                                            </span>
                                        </td>
                                        <td className="px-4 py-3 text-center">
                                            {Boolean(p.is_driver) ? (
                                                <span className="badge-pill bg-blue-500/15 text-blue-400 border border-blue-500/25 text-[10px] uppercase">
                                                    {p.cnh_category || 'CNH'}
                                                </span>
                                            ) : (
                                                <span className="text-secondary/40 text-xs">-</span>
                                            )}
                                        </td>
                                        <td className="px-4 py-3 text-xs text-secondary">
                                            {p.phone && (
                                                <div className="inline-flex items-center gap-1 text-foreground">
                                                    <Phone size={11} className="text-emerald-400" />
                                                    <span>{p.phone}</span>
                                                </div>
                                            )}
                                            {p.notes && (
                                                <div className="text-[11px] text-secondary truncate max-w-[220px]">
                                                    {p.notes}
                                                </div>
                                            )}
                                            {!p.phone && !p.notes && (
                                                <span className="text-secondary/40">—</span>
                                            )}
                                        </td>
                                        {canEdit && (
                                            <td className="px-4 py-3 text-right whitespace-nowrap">
                                                <div className="inline-flex items-center gap-1.5">
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setEditingPerson(p);
                                                            setModalOpen(true);
                                                        }}
                                                        className="btn-secondary text-xs py-1.5 px-2.5"
                                                    >
                                                        <Edit2 size={13} />
                                                        Editar
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => onDelete(p)}
                                                        className={cn(
                                                            'p-2 rounded-lg border border-danger/30 text-danger hover:bg-danger/10 transition-colors cursor-pointer'
                                                        )}
                                                        title="Remover policial externo"
                                                    >
                                                        <Trash2 size={14} />
                                                    </button>
                                                </div>
                                            </td>
                                        )}
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            <ExternalPersonModal
                isOpen={modalOpen}
                editingPerson={editingPerson}
                knownOmes={distinctOmes}
                onClose={() => {
                    setModalOpen(false);
                    setEditingPerson(null);
                }}
                onSave={handleSaveModal}
            />
        </div>
    );
};
