import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Save, Truck, X } from 'lucide-react';
import { Person } from '../../../types';

interface DriverEditModalProps {
    isOpen: boolean;
    person: Person | null;
    forceEnableDriver?: boolean;
    onClose: () => void;
    onSave: (personId: string, patch: Partial<Person>) => Promise<void>;
}

const CNH_CATEGORIES = ['A', 'B', 'AB', 'AC', 'AD', 'AE', 'C', 'D', 'E'];

export const DriverEditModal = ({
    isOpen,
    person,
    forceEnableDriver = false,
    onClose,
    onSave,
}: DriverEditModalProps) => {
    const [isDriver, setIsDriver] = useState(true);
    const [cnhNumber, setCnhNumber] = useState('');
    const [cnhCategory, setCnhCategory] = useState('AB');
    const [cnhValidity, setCnhValidity] = useState('');
    const [biDesignation, setBiDesignation] = useState('');
    const [ccveStatus, setCcveStatus] = useState<string>('');
    const [ccveValidity, setCcveValidity] = useState('');
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (!isOpen || !person) return;
        setIsDriver(forceEnableDriver ? true : Boolean(person.is_driver));
        setCnhNumber(person.cnh_number || '');
        setCnhCategory(person.cnh_category || '');
        setCnhValidity(person.cnh_validity || '');
        setBiDesignation(person.driver_bi_designation || '');
        setCcveStatus(
            person.ccve_status || (person.ccve_validity ? 'ATIVO' : '')
        );
        setCcveValidity(person.ccve_validity || '');
        setSaving(false);
    }, [isOpen, person, forceEnableDriver]);

    if (!isOpen || !person) return null;

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true);
        try {
            await onSave(person.id, {
                is_driver: isDriver ? 1 : 0,
                cnh_number: cnhNumber.trim(),
                cnh_category: cnhCategory.trim().toUpperCase(),
                cnh_validity: cnhValidity,
                driver_bi_designation: biDesignation.trim(),
                ccve_status: ccveStatus as Person['ccve_status'],
                ccve_validity:
                    ccveStatus === 'ATIVO' || ccveStatus === 'VENCIDO' ? ccveValidity : '',
            });
            onClose();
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
                className="card-panel w-full max-w-lg overflow-hidden animate-fade-in flex flex-col max-h-[90vh]"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="px-6 py-4 bg-elevated/90 border-b border-border flex items-center justify-between gap-3 shrink-0">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-primary/15 text-primary border border-primary/25 flex items-center justify-center shrink-0">
                            <Truck size={18} />
                        </div>
                        <div className="min-w-0">
                            <h3 className="text-base font-bold text-foreground truncate">
                                {person.rank} {person.war_name}
                            </h3>
                            <p className="text-xs text-secondary truncate">
                                Mat. {person.id_number} • Dados de Habilitação &amp; CCVE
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

                <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto">
                    <label className="flex items-center gap-2.5 p-3.5 rounded-xl border border-border bg-elevated/50 cursor-pointer">
                        <input
                            type="checkbox"
                            checked={isDriver}
                            disabled={saving}
                            onChange={(e) => setIsDriver(e.target.checked)}
                            className="w-4 h-4 rounded border-border accent-primary cursor-pointer"
                        />
                        <span className="text-xs font-bold text-foreground">
                            Habilitado como Motorista (disponível para escalas com CNH)
                        </span>
                    </label>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="sm:col-span-2">
                            <label className="text-[11px] font-bold uppercase text-secondary block mb-1">
                                Nº Registro CNH
                            </label>
                            <input
                                type="text"
                                disabled={saving}
                                value={cnhNumber}
                                onChange={(e) => setCnhNumber(e.target.value)}
                                placeholder="Ex: 3249672796"
                                className="input-field w-full font-mono"
                            />
                        </div>

                        <div>
                            <label className="text-[11px] font-bold uppercase text-secondary block mb-1">
                                Categoria
                            </label>
                            <input
                                type="text"
                                list="cnh-cat-suggestions"
                                maxLength={4}
                                disabled={saving}
                                value={cnhCategory}
                                onChange={(e) => setCnhCategory(e.target.value.toUpperCase())}
                                placeholder="AB"
                                className="input-field w-full uppercase font-bold text-center"
                            />
                            <datalist id="cnh-cat-suggestions">
                                {CNH_CATEGORIES.map((c) => (
                                    <option key={c} value={c} />
                                ))}
                            </datalist>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                            <label className="text-[11px] font-bold uppercase text-secondary block mb-1">
                                Validade da CNH
                            </label>
                            <input
                                type="date"
                                disabled={saving}
                                value={cnhValidity}
                                onChange={(e) => setCnhValidity(e.target.value)}
                                className="input-field w-full"
                            />
                        </div>

                        <div>
                            <label className="text-[11px] font-bold uppercase text-secondary block mb-1">
                                BI de Designação
                            </label>
                            <input
                                type="text"
                                disabled={saving}
                                value={biDesignation}
                                onChange={(e) => setBiDesignation(e.target.value)}
                                placeholder="Ex: 058, 27/03/2024"
                                className="input-field w-full"
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                        <div>
                            <label className="text-[11px] font-bold uppercase text-secondary block mb-1">
                                Situação do CCVE
                            </label>
                            <select
                                value={ccveStatus}
                                disabled={saving}
                                onChange={(e) => {
                                    const val = e.target.value;
                                    setCcveStatus(val);
                                    if (val !== 'ATIVO' && val !== 'VENCIDO') {
                                        setCcveValidity('');
                                    }
                                }}
                                className="input-field w-full"
                            >
                                <option value="">Sem informação</option>
                                <option value="ATIVO">Com Data (Ativo)</option>
                                <option value="VENCIDO">Vencido</option>
                                <option value="NAO_TEM">Não tem</option>
                                <option value="DESCONHECIDO">Não sabe</option>
                            </select>
                        </div>

                        {(ccveStatus === 'ATIVO' || ccveStatus === 'VENCIDO') && (
                            <div>
                                <label className="text-[11px] font-bold uppercase text-secondary block mb-1">
                                    Validade do CCVE
                                </label>
                                <input
                                    type="date"
                                    disabled={saving}
                                    value={ccveValidity}
                                    onChange={(e) => setCcveValidity(e.target.value)}
                                    className="input-field w-full"
                                />
                            </div>
                        )}
                    </div>

                    <div className="pt-3 border-t border-border flex justify-end gap-2.5">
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
                            {saving ? 'Salvando...' : 'Salvar Alterações'}
                        </button>
                    </div>
                </form>
            </div>
        </div>,
        document.body
    );
};
