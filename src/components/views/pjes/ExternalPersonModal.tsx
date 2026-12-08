import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Building2, Car, Save, UserPlus, X } from 'lucide-react';
import { Person } from '../../../types';

interface ExternalPersonModalProps {
    isOpen: boolean;
    editingPerson: Person | null;
    knownOmes: string[];
    onClose: () => void;
    onSave: (data: Partial<Person>, editingId?: string) => Promise<void>;
}

const RANKS = [
    'CEL',
    'TEN CEL',
    'MAJ',
    'CAP',
    '1º TEN',
    '2º TEN',
    'ASP',
    'SUBTEN',
    '1º SGT',
    '2º SGT',
    '3º SGT',
    'CB',
    'SD',
];

const CNH_CATEGORIES = ['A', 'B', 'AB', 'AC', 'AD', 'AE', 'C', 'D', 'E'];

export const ExternalPersonModal = ({
    isOpen,
    editingPerson,
    knownOmes,
    onClose,
    onSave,
}: ExternalPersonModalProps) => {
    const [rank, setRank] = useState('SD');
    const [warName, setWarName] = useState('');
    const [fullName, setFullName] = useState('');
    const [idNumber, setIdNumber] = useState('');
    const [originOme, setOriginOme] = useState('');
    const [phone, setPhone] = useState('');
    const [isDriver, setIsDriver] = useState(false);
    const [cnhCategory, setCnhCategory] = useState('B');
    const [notes, setNotes] = useState('');
    const [saving, setSaving] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);

    useEffect(() => {
        if (!isOpen) return;
        if (editingPerson) {
            setRank(editingPerson.rank || 'SD');
            setWarName(editingPerson.war_name || '');
            setFullName(editingPerson.full_name || '');
            setIdNumber(editingPerson.id_number || '');
            setOriginOme(editingPerson.origin_ome || '');
            setPhone(editingPerson.phone || '');
            setIsDriver(Boolean(editingPerson.is_driver));
            setCnhCategory(editingPerson.cnh_category || 'B');
            setNotes(editingPerson.notes || '');
        } else {
            setRank('SD');
            setWarName('');
            setFullName('');
            setIdNumber('');
            setOriginOme('');
            setPhone('');
            setIsDriver(false);
            setCnhCategory('B');
            setNotes('');
        }
        setSaving(false);
        setErrorMsg(null);
    }, [isOpen, editingPerson]);

    if (!isOpen) return null;

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setErrorMsg(null);

        if (!warName.trim()) {
            setErrorMsg('Informe o nome de guerra.');
            return;
        }
        if (!idNumber.trim()) {
            setErrorMsg('Informe a matrícula.');
            return;
        }
        if (!originOme.trim()) {
            setErrorMsg('Informe a OME de origem (ex.: 7º BPM, 2ª CIPM).');
            return;
        }

        setSaving(true);
        try {
            await onSave(
                {
                    rank: rank.trim(),
                    war_name: warName.trim().toUpperCase(),
                    full_name: fullName.trim().toUpperCase(),
                    id_number: idNumber.trim(),
                    origin_ome: originOme.trim().toUpperCase(),
                    phone: phone.trim(),
                    is_driver: isDriver ? 1 : 0,
                    cnh_category: isDriver ? cnhCategory : '',
                    notes: notes.trim(),
                    is_active: true,
                },
                editingPerson?.id
            );
            onClose();
        } catch (err: any) {
            setErrorMsg(err?.message || String(err));
        } finally {
            setSaving(false);
        }
    };

    return createPortal(
        <div
            className="fixed inset-0 z-[120] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
            onClick={() => !saving && onClose()}
        >
            <div
                className="card-panel w-full max-w-xl overflow-hidden animate-fade-in flex flex-col max-h-[92vh]"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="px-6 py-4 bg-elevated/90 border-b border-border flex items-center justify-between gap-3 shrink-0">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-violet-500/15 border border-violet-500/30 text-violet-400 flex items-center justify-center shrink-0">
                            <UserPlus size={18} />
                        </div>
                        <div className="min-w-0">
                            <h3 className="text-base font-bold text-foreground truncate">
                                {editingPerson ? 'Editar Policial Externo' : 'Novo Policial Externo'}
                            </h3>
                            <p className="text-xs text-secondary truncate">
                                Policial de outra OME exclusivo para PJES & Diárias
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        disabled={saving}
                        onClick={onClose}
                        className="p-1.5 rounded-lg text-secondary hover:text-foreground hover:bg-surface-hover transition-colors disabled:opacity-40"
                    >
                        <X size={18} />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-4">
                    {errorMsg && (
                        <div className="p-3 rounded-xl bg-danger/10 border border-danger/30 text-danger text-xs font-semibold flex items-start gap-2">
                            <AlertTriangle size={15} className="shrink-0 mt-0.5" />
                            <span>{errorMsg}</span>
                        </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                            <label className="text-[11px] font-bold uppercase text-secondary block mb-1">
                                Graduação *
                            </label>
                            <select
                                value={rank}
                                onChange={(e) => setRank(e.target.value)}
                                disabled={saving}
                                className="input-field w-full"
                            >
                                {!RANKS.includes(rank) && <option value={rank}>{rank}</option>}
                                {RANKS.map((r) => (
                                    <option key={r} value={r}>
                                        {r}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <label className="text-[11px] font-bold uppercase text-secondary block mb-1">
                                Matrícula *
                            </label>
                            <input
                                type="text"
                                required
                                disabled={saving}
                                placeholder="Ex: 123456-7"
                                value={idNumber}
                                onChange={(e) => setIdNumber(e.target.value)}
                                className="input-field w-full font-mono"
                            />
                        </div>

                        <div>
                            <label className="text-[11px] font-bold uppercase text-secondary block mb-1">
                                OME de Origem *
                            </label>
                            <div className="relative">
                                <Building2
                                    size={14}
                                    className="absolute left-3 top-1/2 -translate-y-1/2 text-violet-400 pointer-events-none"
                                />
                                <input
                                    type="text"
                                    required
                                    disabled={saving}
                                    list="external-ome-suggestions"
                                    placeholder="Ex: 7º BPM"
                                    value={originOme}
                                    onChange={(e) => setOriginOme(e.target.value.toUpperCase())}
                                    className="input-field w-full pl-8 uppercase font-semibold"
                                />
                                <datalist id="external-ome-suggestions">
                                    {knownOmes.map((ome) => (
                                        <option key={ome} value={ome} />
                                    ))}
                                </datalist>
                            </div>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                            <label className="text-[11px] font-bold uppercase text-secondary block mb-1">
                                Nome de Guerra *
                            </label>
                            <input
                                type="text"
                                required
                                disabled={saving}
                                placeholder="Ex: SILVA FILHO"
                                value={warName}
                                onChange={(e) => setWarName(e.target.value.toUpperCase())}
                                className="input-field w-full uppercase font-semibold"
                            />
                        </div>

                        <div>
                            <label className="text-[11px] font-bold uppercase text-secondary block mb-1">
                                Telefone / WhatsApp
                            </label>
                            <input
                                type="text"
                                disabled={saving}
                                placeholder="(87) 99999-9999"
                                value={phone}
                                onChange={(e) => setPhone(e.target.value)}
                                className="input-field w-full"
                            />
                        </div>
                    </div>

                    <div>
                        <label className="text-[11px] font-bold uppercase text-secondary block mb-1">
                            Nome Completo
                        </label>
                        <input
                            type="text"
                            disabled={saving}
                            placeholder="Opcional (ajuda no cruzamento de PDF do SEI e relatórios)"
                            value={fullName}
                            onChange={(e) => setFullName(e.target.value.toUpperCase())}
                            className="input-field w-full uppercase"
                        />
                    </div>

                    <div className="p-3.5 rounded-xl border border-border bg-elevated/50 flex flex-wrap items-center justify-between gap-3">
                        <label className="flex items-center gap-2.5 cursor-pointer">
                            <input
                                type="checkbox"
                                checked={isDriver}
                                disabled={saving}
                                onChange={(e) => setIsDriver(e.target.checked)}
                                className="w-4 h-4 rounded border-border accent-primary cursor-pointer"
                            />
                            <Car size={16} className="text-blue-400" />
                            <span className="text-xs font-bold text-foreground">
                                Habilitado como Motorista (CNH)
                            </span>
                        </label>

                        {isDriver && (
                            <div className="flex items-center gap-2">
                                <span className="text-[11px] font-semibold text-secondary">
                                    Categoria:
                                </span>
                                <select
                                    value={cnhCategory}
                                    disabled={saving}
                                    onChange={(e) => setCnhCategory(e.target.value)}
                                    className="input-field !py-1 !px-2 text-xs font-bold w-24"
                                >
                                    {CNH_CATEGORIES.map((cat) => (
                                        <option key={cat} value={cat}>
                                            {cat}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        )}
                    </div>

                    <div>
                        <label className="text-[11px] font-bold uppercase text-secondary block mb-1">
                            Observações
                        </label>
                        <input
                            type="text"
                            disabled={saving}
                            placeholder="Ex: Disponível apenas aos fins de semana..."
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                            className="input-field w-full"
                        />
                    </div>

                    <div className="pt-2 flex justify-end gap-2.5 border-t border-border">
                        <button
                            type="button"
                            disabled={saving}
                            onClick={onClose}
                            className="btn-secondary px-4"
                        >
                            Cancelar
                        </button>
                        <button
                            type="submit"
                            disabled={saving}
                            className="btn-primary px-5"
                        >
                            <Save size={15} />
                            {saving ? 'Salvando...' : editingPerson ? 'Salvar Alterações' : 'Cadastrar Externo'}
                        </button>
                    </div>
                </form>
            </div>
        </div>,
        document.body
    );
};
