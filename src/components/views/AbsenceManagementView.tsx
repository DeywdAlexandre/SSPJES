import { useState } from 'react';
import { UserMinus, Plus, Trash2, Search, Calendar, Info, Edit2 } from 'lucide-react';
import { Person, P1Absence } from '../../types';
import { format, parseISO, isAfter, isBefore, startOfDay, addDays, differenceInDays, isValid } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { cn } from '../../lib/utils';
import { useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';

interface AbsenceManagementViewProps {
    personnel: Person[];
    absences: P1Absence[];
    handleAddAbsence: (personnelId: string, type: string, startDate: string, endDate: string | null, obs: string | null) => Promise<void>;
    handleUpdateAbsence: (id: string, personnelId: string, type: string, startDate: string, endDate: string | null, obs: string | null) => Promise<void>;
    handleRemoveAbsence: (id: string) => Promise<void>;
    loadAbsences: () => Promise<void>;
}

const ABSENCE_TYPES = ['LTS', 'RTS', 'LICENÇA', 'INDISPONÍVEL', 'OUTROS'];

export const AbsenceManagementView = ({
    personnel,
    absences,
    handleAddAbsence,
    handleUpdateAbsence,
    handleRemoveAbsence,
    loadAbsences
}: AbsenceManagementViewProps) => {
    const { roles } = useAuth();
    const canEdit = roles.is_master || roles.module_p1;
    const [showForm, setShowForm] = useState(false);
    const [editingAbsence, setEditingAbsence] = useState<P1Absence | null>(null);
    const [selectedPersonnel, setSelectedPersonnel] = useState<string | "">("");
    const [type, setType] = useState(ABSENCE_TYPES[0]);
    const [startDate, setStartDate] = useState("");
    const [endDate, setEndDate] = useState("");
    const [duration, setDuration] = useState("");
    const [obs, setObs] = useState("");
    const [searchTerm, setSearchTerm] = useState("");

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

    const filteredAbsences = absences.filter(a => {
        const name = getPersonName(a.personnel_id).toLowerCase();
        return name.includes(searchTerm.toLowerCase());
    });

    return (
        <div className="space-y-6 h-full flex flex-col">
            <header className="flex items-center justify-between">
                <div>
                    <h2 className="text-2xl font-bold text-foreground flex items-center gap-2">
                        <UserMinus className="text-danger" />
                        Controle de Afastados
                    </h2>
                    <p className="text-secondary text-sm">Registro de licenças, dispensas e afastamentos médicos.</p>
                </div>
                {canEdit && (
                    <button
                        onClick={() => {
                            if (showForm) resetForm();
                            setShowForm(!showForm);
                        }}
                        className="btn-primary flex items-center gap-2"
                    >
                        <Plus size={16} />
                        {showForm ? "Fechar Formulário" : "Novo Afastamento"}
                    </button>
                )}
            </header>

            {showForm && (
                <div className="bg-sidebar border border-border rounded-lg p-6 animate-in slide-in-from-top duration-300">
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
                                {ABSENCE_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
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
                                <label className="text-xs font-bold text-secondary uppercase text-[10px]">Dias (Duração)</label>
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
                                <label className="text-xs font-bold text-secondary uppercase">Fim (Previsto)</label>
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
                            <button type="button" onClick={() => { setShowForm(false); resetForm(); }} className="bg-surface border border-border px-4 py-2 rounded text-xs hover:bg-surface/70">Cancelar</button>
                        </div>
                    </form>
                </div>
            )}

            <div className="flex-1 border border-border overflow-hidden flex flex-col">
                <div className="p-4 border-b border-border bg-surface/30 flex gap-4">
                    <div className="relative flex-1">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary" size={14} />
                        <input
                            type="text"
                            placeholder="Buscar nos afastamentos..."
                            className="input-field w-full pl-10"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                        />
                    </div>
                </div>

                <div className="overflow-y-auto flex-1">
                    <table className="w-full text-left text-sm border-collapse">
                        <thead className="bg-elevated text-secondary uppercase text-[10px] font-bold sticky top-0">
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
                                    <td colSpan={5} className="px-6 py-12 text-center text-secondary">
                                        <Info className="mx-auto mb-2 opacity-20" size={32} />
                                        Nenhum afastamento registrado.
                                    </td>
                                </tr>
                            ) : (
                                filteredAbsences.map(a => {
                                    const now = startOfDay(new Date());
                                    const start = startOfDay(parseISO(a.start_date));
                                    const end = a.end_date ? startOfDay(parseISO(a.end_date)) : null;

                                    let status = "Vigente";
                                    let statusColor = "text-danger";

                                    if (isBefore(now, start)) {
                                        status = "Programado";
                                        statusColor = "text-warning";
                                    } else if (end && isAfter(now, end)) {
                                        status = "Concluído";
                                        statusColor = "text-secondary";
                                    }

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
