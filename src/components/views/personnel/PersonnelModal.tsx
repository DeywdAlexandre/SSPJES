import React, { useEffect, useState } from 'react';
import { X, Save, UserPlus, UserCheck, AlertCircle, Truck, Shield } from 'lucide-react';
import { Person } from '../../../types';
import { cn } from '../../../lib/utils';

interface PersonnelModalProps {
    isOpen: boolean;
    person: Person | null;
    onClose: () => void;
    onSubmit: (data: Partial<Person>) => Promise<void>;
}

const DEFAULT_RANKS = [
    'CEL',
    'TEN CEL',
    'MAJ',
    'CAP',
    '1º TEN',
    '2º TEN',
    'ASP OF',
    'SUBTEN',
    '1º SGT',
    '2º SGT',
    '3º SGT',
    'CB',
    'SD',
];

const QUICK_OBS = [
    { label: 'Disponível', value: 'DISPONÍVEL' },
    { label: 'RTS / Restrição', value: 'DISPONÍVEL, PORÉM RTS/DISP. SERV. OPERACIONAL' },
    { label: 'Indisponível', value: 'INDISPONÍVEL' },
];

export const PersonnelModal: React.FC<PersonnelModalProps> = ({
    isOpen,
    person,
    onClose,
    onSubmit,
}) => {
    const [rank, setRank] = useState('SD');
    const [idNumber, setIdNumber] = useState('');
    const [warName, setWarName] = useState('');
    const [fullName, setFullName] = useState('');
    const [role, setRole] = useState('');
    const [statusObs, setStatusObs] = useState('DISPONÍVEL');
    const [isDriver, setIsDriver] = useState(false);
    const [cnhNumber, setCnhNumber] = useState('');
    const [cnhCategory, setCnhCategory] = useState('');
    const [cnhValidity, setCnhValidity] = useState('');
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        if (!isOpen) return;
        setError('');
        if (person) {
            setRank(person.rank || 'SD');
            setIdNumber(person.id_number || '');
            setWarName(person.war_name || '');
            setFullName(person.full_name || '');
            setRole(person.role || '');
            setStatusObs(person.status_obs || 'DISPONÍVEL');
            setIsDriver(Boolean(person.is_driver));
            setCnhNumber(person.cnh_number || '');
            setCnhCategory(person.cnh_category || '');
            setCnhValidity(person.cnh_validity || '');
        } else {
            setRank('SD');
            setIdNumber('');
            setWarName('');
            setFullName('');
            setRole('');
            setStatusObs('DISPONÍVEL');
            setIsDriver(false);
            setCnhNumber('');
            setCnhCategory('');
            setCnhValidity('');
        }
    }, [isOpen, person]);

    useEffect(() => {
        if (!isOpen) return;
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape' && !saving) onClose();
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [isOpen, saving, onClose]);

    if (!isOpen) return null;

    const rankOptions = person?.rank && !DEFAULT_RANKS.includes(person.rank)
        ? [person.rank, ...DEFAULT_RANKS]
        : DEFAULT_RANKS;

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');

        if (!idNumber.trim()) {
            setError('A matrícula é obrigatória.');
            return;
        }
        if (!warName.trim() && !fullName.trim()) {
            setError('Informe ao menos o Nome de Guerra ou Nome Completo.');
            return;
        }

        setSaving(true);
        try {
            await onSubmit({
                rank: rank.trim().toUpperCase(),
                id_number: idNumber.trim(),
                war_name: (warName.trim() || fullName.trim()).toUpperCase(),
                full_name: fullName.trim().toUpperCase(),
                role: role.trim().toUpperCase(),
                status_obs: statusObs.trim().toUpperCase(),
                is_driver: isDriver ? 1 : 0,
                cnh_number: isDriver ? cnhNumber.trim() : '',
                cnh_category: isDriver ? cnhCategory.trim().toUpperCase() : '',
                cnh_validity: isDriver ? cnhValidity : '',
            });
            onClose();
        } catch (err: any) {
            setError(err?.message || 'Não foi possível salvar os dados do policial.');
        } finally {
            setSaving(false);
        }
    };

    return (
        <div
            className="fixed inset-0 z-[150] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-fade-in"
            onClick={() => !saving && onClose()}
        >
            <div
                className="card-panel w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden"
                onClick={(e) => e.stopPropagation()}
            >
                {/* Header */}
                <div className="px-6 py-4 bg-elevated border-b border-border flex items-center justify-between gap-4 shrink-0">
                    <div className="flex items-center gap-3">
                        <div className="p-2.5 rounded-xl bg-primary/12 text-primary border border-primary/20">
                            {person ? <UserCheck size={20} /> : <UserPlus size={20} />}
                        </div>
                        <div>
                            <h2 className="font-display text-lg font-bold text-foreground">
                                {person ? 'Editar Policial' : 'Cadastrar Novo Policial'}
                            </h2>
                            <p className="text-xs text-secondary">
                                {person
                                    ? `${person.rank} ${person.war_name} • Mat. ${person.id_number}`
                                    : 'Preencha os dados funcionais para incluir no Pecúlio (P1).'}
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={saving}
                        className="p-1.5 rounded-lg text-secondary hover:text-foreground hover:bg-surface-hover transition-colors cursor-pointer"
                        aria-label="Fechar modal"
                    >
                        <X size={18} />
                    </button>
                </div>

                {/* Form */}
                <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-6">
                    {error && (
                        <div className="p-3.5 rounded-xl bg-danger/10 border border-danger/30 text-danger text-xs font-semibold flex items-center gap-2.5">
                            <AlertCircle size={16} className="shrink-0" />
                            <span>{error}</span>
                        </div>
                    )}

                    {/* Seção 1: Dados Militares */}
                    <section className="space-y-4">
                        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-primary">
                            <Shield size={14} />
                            <span>Dados Militares</span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="space-y-1.5">
                                <label className="block text-[11px] font-bold uppercase tracking-wider text-secondary">
                                    Posto / Graduação *
                                </label>
                                <select
                                    value={rank}
                                    onChange={(e) => setRank(e.target.value)}
                                    className="input-field w-full"
                                    required
                                >
                                    {rankOptions.map((r) => (
                                        <option key={r} value={r}>
                                            {r}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div className="space-y-1.5">
                                <label className="block text-[11px] font-bold uppercase tracking-wider text-secondary">
                                    Matrícula *
                                </label>
                                <input
                                    type="text"
                                    value={idNumber}
                                    onChange={(e) => setIdNumber(e.target.value)}
                                    placeholder="Ex: 107643-4"
                                    className="input-field w-full font-mono"
                                    required
                                    autoFocus={!person}
                                />
                            </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="space-y-1.5">
                                <label className="block text-[11px] font-bold uppercase tracking-wider text-secondary">
                                    Nome de Guerra *
                                </label>
                                <input
                                    type="text"
                                    value={warName}
                                    onChange={(e) => setWarName(e.target.value)}
                                    placeholder="Ex: DEYWD"
                                    className="input-field w-full uppercase"
                                />
                            </div>

                            <div className="space-y-1.5">
                                <label className="block text-[11px] font-bold uppercase tracking-wider text-secondary">
                                    Função / Setor
                                </label>
                                <input
                                    type="text"
                                    value={role}
                                    onChange={(e) => setRole(e.target.value)}
                                    placeholder="Ex: P1, PATRULHEIRO, MOTORISTA..."
                                    className="input-field w-full uppercase"
                                />
                            </div>
                        </div>

                        <div className="space-y-1.5">
                            <label className="block text-[11px] font-bold uppercase tracking-wider text-secondary">
                                Nome Completo
                            </label>
                            <input
                                type="text"
                                value={fullName}
                                onChange={(e) => setFullName(e.target.value)}
                                placeholder="Nome completo do militar"
                                className="input-field w-full uppercase"
                            />
                        </div>
                    </section>

                    {/* Seção 2: Situação / Observações */}
                    <section className="space-y-3 pt-4 border-t border-border/70">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <label className="text-[11px] font-bold uppercase tracking-wider text-secondary">
                                Situação / Observação Operacional (P1)
                            </label>
                            <div className="flex flex-wrap gap-1.5">
                                {QUICK_OBS.map((opt) => (
                                    <button
                                        key={opt.label}
                                        type="button"
                                        onClick={() => setStatusObs(opt.value)}
                                        className={cn(
                                            'px-2 py-0.5 rounded-md text-[10px] font-semibold border transition-colors cursor-pointer',
                                            statusObs.toUpperCase() === opt.value
                                                ? 'bg-primary/15 text-primary border-primary/30'
                                                : 'bg-elevated text-secondary border-border hover:text-foreground'
                                        )}
                                    >
                                        {opt.label}
                                    </button>
                                ))}
                            </div>
                        </div>
                        <input
                            type="text"
                            value={statusObs}
                            onChange={(e) => setStatusObs(e.target.value)}
                            placeholder="Ex: DISPONÍVEL, PORÉM RTS/DISP. SERV. OPERACIONAL"
                            className="input-field w-full uppercase"
                        />
                    </section>

                    {/* Seção 3: Motorista / CNH */}
                    <section className="space-y-3 pt-4 border-t border-border/70">
                        <label className="flex items-center gap-2.5 cursor-pointer select-none">
                            <input
                                type="checkbox"
                                checked={isDriver}
                                onChange={(e) => setIsDriver(e.target.checked)}
                                className="w-4 h-4 rounded border-border bg-elevated text-primary focus:ring-primary/30 cursor-pointer"
                            />
                            <Truck size={15} className="text-primary" />
                            <span className="text-xs font-bold uppercase tracking-wider text-foreground">
                                Habilitado como Motorista (SS-TRANS)
                            </span>
                        </label>

                        {isDriver && (
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 rounded-xl bg-elevated border border-border">
                                <div className="space-y-1.5">
                                    <label className="block text-[10px] font-bold uppercase tracking-wider text-secondary">
                                        Nº Registro CNH
                                    </label>
                                    <input
                                        type="text"
                                        value={cnhNumber}
                                        onChange={(e) => setCnhNumber(e.target.value)}
                                        placeholder="00000000000"
                                        className="input-field w-full font-mono text-xs"
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <label className="block text-[10px] font-bold uppercase tracking-wider text-secondary">
                                        Categoria
                                    </label>
                                    <input
                                        type="text"
                                        maxLength={4}
                                        value={cnhCategory}
                                        onChange={(e) => setCnhCategory(e.target.value)}
                                        placeholder="AB"
                                        className="input-field w-full uppercase text-xs"
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <label className="block text-[10px] font-bold uppercase tracking-wider text-secondary">
                                        Validade CNH
                                    </label>
                                    <input
                                        type="date"
                                        value={cnhValidity}
                                        onChange={(e) => setCnhValidity(e.target.value)}
                                        className="input-field w-full text-xs"
                                    />
                                </div>
                            </div>
                        )}
                    </section>

                    {/* Footer */}
                    <div className="flex items-center justify-end gap-3 pt-4 border-t border-border">
                        <button
                            type="button"
                            onClick={onClose}
                            disabled={saving}
                            className="btn-secondary"
                        >
                            Cancelar
                        </button>
                        <button
                            type="submit"
                            disabled={saving}
                            className="btn-primary"
                        >
                            <Save size={16} />
                            {saving ? 'Salvando...' : person ? 'Salvar Alterações' : 'Cadastrar Policial'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};
