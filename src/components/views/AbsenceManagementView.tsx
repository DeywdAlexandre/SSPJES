import { useState, useEffect, useMemo } from 'react';
import { UserMinus, Plus, Trash2, Search, Calendar, Info, Edit2, X } from 'lucide-react';
import { Person, P1Absence } from '../../types';
import { format, parseISO, isBefore, addDays, differenceInDays, isValid } from 'date-fns';
import { cn } from '../../lib/utils';
import { useAuth } from '../../context/AuthContext';
import { PageHeader } from '../ui/PageHeader';
import { toast } from '../../lib/feedback';
import {
    AbsenceSummaryPanel,
    AbsenceStatus,
    getAbsenceStatus,
    normalizeAbsenceType,
} from './p1/AbsenceSummaryPanel';

interface AbsenceManagementViewProps {
    personnel: Person[];
    absences: P1Absence[];
    handleAddAbsence: (personnelId: string, type: string, startDate: string, endDate: string | null, obs: string | null) => Promise<void>;
    handleUpdateAbsence: (id: string, personnelId: string, type: string, startDate: string, endDate: string | null, obs: string | null) => Promise<void>;
    handleRemoveAbsence: (id: string) => Promise<void>;
    loadAbsences: () => Promise<void>;
}

const ABSENCE_TYPES = ['LTS', 'RTS', 'LICENÇA', 'INDISPONÍVEL', 'OUTROS'];

const STATUS_COLOR_MAP: Record<AbsenceStatus, string> = {
    Vigente: 'text-danger',
    Programado: 'text-warning',
    'Concluído': 'text-secondary',
};

export const AbsenceManagementView = ({
    personnel,
    absences,
    handleAddAbsence,
    handleUpdateAbsence,
    handleRemoveAbsence,
    loadAbsences: _loadAbsences
}: AbsenceManagementViewProps) => {
    const { canEditTab } = useAuth();
    const canEdit = canEditTab('p1-absences');
    const [showForm, setShowForm] = useState(false);
    const [editingAbsence, setEditingAbsence] = useState<P1Absence | null>(null);
    const [selectedPersonnel, setSelectedPersonnel] = useState<string | "">("");
    const [type, setType] = useState(ABSENCE_TYPES[0]);
    const [startDate, setStartDate] = useState("");
    const [endDate, setEndDate] = useState("");
    const [duration, setDuration] = useState("");
    const [obs, setObs] = useState("");
    const [searchTerm, setSearchTerm] = useState("");
    const [selectedTypeFilter, setSelectedTypeFilter] = useState<string>('ALL');
    const [statusScope, setStatusScope] = useState<'all' | 'active'>('all');

    // Cálculo automático de data de término
    useEffect(() => {
        if (startDate && duration && !isNaN(parseInt(duration))) {
            try {
                const start = parseISO(startDate);
                if (isValid(start)) {
                    const end = addDays(start, parseInt(duration) - 1);
                    if (isValid(end)) {
                        setEndDate(format(end, 'yyyy-MM-dd'));
                    }
                }
            } catch (e) {
                console.error("Erro no cálculo de data:", e);
            }
        }
    }, [startDate, duration]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedPersonnel || !startDate) return;

        if (endDate && isBefore(parseISO(endDate), parseISO(startDate))) {
            toast.warning('A data de término não pode ser anterior à data de início.');
            return;
        }

        if (editingAbsence) {
            await handleUpdateAbsence(
                editingAbsence.id,
                selectedPersonnel,
                type,
                startDate,
                endDate || null,
                obs || null
            );
        } else {
            await handleAddAbsence(
                selectedPersonnel,
                type,
                startDate,
                endDate || null,
                obs || null
            );
        }

        setShowForm(false);
        resetForm();
    };

    const resetForm = () => {
        setSelectedPersonnel("");
        setType(ABSENCE_TYPES[0]);
        setStartDate("");
        setEndDate("");
        setDuration("");
        setObs("");
        setEditingAbsence(null);
    };

    const handleEdit = (a: P1Absence) => {
        setEditingAbsence(a);
        setSelectedPersonnel(a.personnel_id);
        setType(a.type);
        setStartDate(a.start_date);
        setEndDate(a.end_date || "");
        setObs(a.observations || "");

        // Recalcular duração para o campo
        if (a.start_date && a.end_date) {
            const days = differenceInDays(parseISO(a.end_date), parseISO(a.start_date)) + 1;
            setDuration(days.toString());
        } else {
            setDuration("");
        }

        setShowForm(true);
    };

    const getPersonName = (id: string) => {
        const p = personnel.find(p => p.id === id);
        return p ? `${p.rank} ${p.war_name}` : "Desconhecido";
    };

    const availableTypes = useMemo(() => {
        if (!type || ABSENCE_TYPES.includes(type)) return ABSENCE_TYPES;
        return [...ABSENCE_TYPES, type];
    }, [type]);

    const filteredAbsences = useMemo(() => {
        const q = searchTerm.trim().toLowerCase();
        return absences.filter(a => {
            if (statusScope === 'active' && getAbsenceStatus(a) !== 'Vigente') {
                return false;
            }
            if (selectedTypeFilter !== 'ALL' && normalizeAbsenceType(a.type) !== selectedTypeFilter) {
                return false;
            }
            if (!q) return true;
            const p = personnel.find(item => item.id === a.personnel_id);
            const name = p ? `${p.rank} ${p.war_name} ${p.full_name || ''} ${p.id_number}`.toLowerCase() : 'desconhecido';
            return (
                name.includes(q) ||
                a.type.toLowerCase().includes(q) ||
                (a.observations || '').toLowerCase().includes(q)
            );
        });
    }, [absences, personnel, searchTerm, selectedTypeFilter, statusScope]);

    const hasActivePanelFilter = selectedTypeFilter !== 'ALL' || statusScope === 'active';

    return (
        <div className="space-y-5 pb-8 animate-fade-in">
            <PageHeader
                icon={<UserMinus size={22} />}
                title="Controle de Afastados"
                subtitle="Registro de licenças, dispensas e afastamentos médicos."
                actions={
                    canEdit ? (
                        <button
                            onClick={() => {
                                if (showForm) resetForm();
                                setShowForm(!showForm);
                            }}
                            className="btn-primary"
                        >
                            <Plus size={16} />
                            {showForm ? "Fechar Formulário" : "Novo Afastamento"}
                        </button>
                    ) : undefined
                }
            />

            <AbsenceSummaryPanel
                absences={absences}
                defaultTypes={ABSENCE_TYPES}
                selectedType={selectedTypeFilter}
                onSelectType={setSelectedTypeFilter}
                scope={statusScope}
                onScopeChange={setStatusScope}
            />

            {showForm && (
                <div className="card-panel p-6 animate-fade-in">
                    <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        <div className="space-y-2">
                            <label className="text-xs font-bold text-secondary uppercase">Policial</label>
                            <select
                                required
                                value={selectedPersonnel}
                                onChange={(e) => setSelectedPersonnel(e.target.value)}
                                className="input-field w-full"
                            >
                                <option value="">Selecione...</option>
                                {personnel.map(p => (
                                    <option key={p.id} value={p.id}>{p.rank} {p.war_name} ({p.id_number})</option>
                                ))}
                            </select>
                        </div>
                        <div className="space-y-2">
                            <label className="text-xs font-bold text-secondary uppercase">Tipo de Afastamento</label>
                            <select
                                value={type}
                                onChange={(e) => setType(e.target.value)}
                                className="input-field w-full"
                            >
                                {availableTypes.map(t => <option key={t} value={t}>{t}</option>)}
                            </select>
                        </div>
                        <div className="grid grid-cols-3 gap-4">
                            <div className="space-y-2">
                                <label className="text-xs font-bold text-secondary uppercase">Início</label>
                                <input
                                    required
                                    type="date"
                                    className="input-field w-full"
                                    value={startDate}
                                    onChange={(e) => setStartDate(e.target.value)}
                                />
                            </div>
                            <div className="space-y-2">
                                <label className="text-xs font-bold text-secondary uppercase">Dias</label>
                                <input
                                    type="number"
                                    min="1"
                                    placeholder="Ex: 30"
                                    className="input-field w-full"
                                    value={duration}
                                    onChange={(e) => setDuration(e.target.value)}
                                />
                            </div>
                            <div className="space-y-2">
                                <label className="text-xs font-bold text-secondary uppercase">Fim</label>
                                <input
                                    type="date"
                                    className="input-field w-full"
                                    value={endDate}
                                    onChange={(e) => setEndDate(e.target.value)}
                                />
                            </div>
                        </div>
                        <div className="md:col-span-2 space-y-2">
                            <label className="text-xs font-bold text-secondary uppercase">Observações</label>
                            <input
                                type="text"
                                placeholder="Motivo, número do processo, etc..."
                                className="input-field w-full"
                                value={obs}
                                onChange={(e) => setObs(e.target.value)}
                            />
                        </div>
                        <div className="flex items-end gap-2">
                            <button type="submit" className="btn-primary flex-1">
                                {editingAbsence ? "Atualizar Registro" : "Salvar Registro"}
                            </button>
                            <button type="button" onClick={() => { setShowForm(false); resetForm(); }} className="btn-secondary">
                                Cancelar
                            </button>
                        </div>
                    </form>
                </div>
            )}

            <div className="card-panel overflow-hidden flex flex-col">
                <div className="p-4 border-b border-border bg-elevated/60 flex flex-wrap items-center gap-3">
                    <div className="relative flex-1 min-w-[220px]">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary" size={15} />
                        <input
                            type="text"
                            placeholder="Buscar nos afastamentos..."
                            className="input-field w-full pl-10"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                        />
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="text-secondary">
                            Mostrando <strong className="text-foreground">{filteredAbsences.length}</strong> de{' '}
                            <strong className="text-foreground">{absences.length}</strong>
                        </span>

                        {hasActivePanelFilter && (
                            <>
                                {statusScope === 'active' && (
                                    <span className="px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20 font-semibold">
                                        Somente Vigentes
                                    </span>
                                )}
                                {selectedTypeFilter !== 'ALL' && (
                                    <span className="px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20 font-semibold">
                                        Motivo: {selectedTypeFilter}
                                    </span>
                                )}
                                <button
                                    type="button"
                                    onClick={() => {
                                        setSelectedTypeFilter('ALL');
                                        setStatusScope('all');
                                    }}
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-border bg-elevated hover:bg-surface-hover text-secondary hover:text-foreground font-semibold transition-colors cursor-pointer"
                                >
                                    <X size={12} />
                                    Limpar filtros
                                </button>
                            </>
                        )}
                    </div>
                </div>

                <div className="overflow-y-auto overflow-x-auto max-h-[60vh]">
                    <table className="w-full text-left text-sm border-collapse">
                        <thead className="bg-elevated text-secondary uppercase text-[10px] font-bold sticky top-0 z-10">
                            <tr>
                                <th className="px-6 py-3 border-b border-border">Policial</th>
                                <th className="px-6 py-3 border-b border-border w-32">Tipo</th>
                                <th className="px-6 py-3 border-b border-border w-64">Período</th>
                                <th className="px-6 py-3 border-b border-border">Observações</th>
                                <th className="px-6 py-3 border-b border-border w-24 text-center">Situação</th>
                                <th className="px-6 py-3 border-b border-border w-24 text-center">Ações</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                            {filteredAbsences.length === 0 ? (
                                <tr>
                                    <td colSpan={6} className="px-6 py-12 text-center text-secondary">
                                        <Info className="mx-auto mb-2 opacity-30" size={32} />
                                        {hasActivePanelFilter || searchTerm.trim()
                                            ? 'Nenhum afastamento encontrado para o filtro aplicado.'
                                            : 'Nenhum afastamento registrado.'}
                                    </td>
                                </tr>
                            ) : (
                                filteredAbsences.map(a => {
                                    const status = getAbsenceStatus(a);
                                    const statusColor = STATUS_COLOR_MAP[status];

                                    return (
                                        <tr key={a.id} className="hover:bg-surface-hover transition-colors group">
                                            <td className="px-6 py-3 font-bold text-foreground">{getPersonName(a.personnel_id)}</td>
                                            <td className="px-6 py-3">
                                                <span className="px-2 py-0.5 bg-danger/10 text-danger border border-danger/20 rounded-full text-[10px] font-bold">
                                                    {a.type}
                                                </span>
                                            </td>
                                            <td className="px-6 py-3 text-secondary text-xs">
                                                <div className="flex items-center gap-2">
                                                    <Calendar size={12} />
                                                    {(() => {
                                                        const s = parseISO(a.start_date);
                                                        return isValid(s) ? format(s, 'dd/MM/yyyy') : 'Data Inválida';
                                                    })()}
                                                    {a.end_date ? (isValid(parseISO(a.end_date)) ? ` até ${format(parseISO(a.end_date), 'dd/MM/yyyy')}` : ' (Fim Inválido)') : ' (Indeterminado)'}
                                                </div>
                                            </td>
                                            <td className="px-6 py-3 text-secondary italic text-xs truncate max-w-xs" title={a.observations || ''}>
                                                {a.observations || '-'}
                                            </td>
                                            <td className="px-6 py-3 text-center">
                                                <span className={cn("text-[10px] font-bold uppercase tracking-wider", statusColor)}>
                                                    {status}
                                                </span>
                                            </td>
                                            <td className="px-6 py-3 text-center">
                                                {canEdit ? (
                                                    <div className="flex items-center justify-center gap-2">
                                                        <button
                                                            onClick={() => handleEdit(a)}
                                                            className="p-1 text-primary hover:bg-primary/10 rounded transition-colors"
                                                            title="Editar"
                                                        >
                                                            <Edit2 size={14} />
                                                        </button>
                                                        <button
                                                            onClick={() => handleRemoveAbsence(a.id)}
                                                            className="p-1 text-danger hover:bg-danger/10 rounded transition-colors"
                                                            title="Excluir"
                                                        >
                                                            <Trash2 size={14} />
                                                        </button>
                                                    </div>
                                                ) : (
                                                    <span className="text-[10px] text-secondary/50 italic">Read-Only</span>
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
