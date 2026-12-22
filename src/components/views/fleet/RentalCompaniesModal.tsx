import React, { useState } from 'react';
import { Building2, Pencil, Phone, Plus, Trash2, X } from 'lucide-react';
import { RentalCompany } from '../../../types';
import { confirmDialog } from '../../../lib/feedback';

interface RentalCompaniesModalProps {
    isOpen: boolean;
    companies: RentalCompany[];
    canEdit: boolean;
    onClose: () => void;
    onCreate: (data: Partial<RentalCompany>) => Promise<void>;
    onUpdate: (id: string, data: Partial<RentalCompany>) => Promise<void>;
    onDelete: (id: string) => Promise<void>;
}

export const RentalCompaniesModal: React.FC<RentalCompaniesModalProps> = ({
    isOpen,
    companies,
    canEdit,
    onClose,
    onCreate,
    onUpdate,
    onDelete,
}) => {
    const [editingId, setEditingId] = useState<string | null>(null);
    const [name, setName] = useState('');
    const [phone, setPhone] = useState('');
    const [contractInfo, setContractInfo] = useState('');
    const [saving, setSaving] = useState(false);

    if (!isOpen) return null;

    const resetForm = () => {
        setEditingId(null);
        setName('');
        setPhone('');
        setContractInfo('');
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!name.trim()) return;
        setSaving(true);
        try {
            if (editingId) {
                await onUpdate(editingId, {
                    name: name.trim(),
                    phone: phone.trim(),
                    contract_info: contractInfo.trim(),
                });
            } else {
                await onCreate({
                    name: name.trim(),
                    phone: phone.trim(),
                    contract_info: contractInfo.trim(),
                });
            }
            resetForm();
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            <div className="card-panel w-full max-w-xl overflow-hidden animate-fade-in flex flex-col max-h-[88vh]">
                <div className="bg-elevated/80 px-6 py-4 border-b border-border flex items-center justify-between shrink-0">
                    <h3 className="text-lg font-bold text-foreground flex items-center gap-2">
                        <Building2 size={20} className="text-amber-500" />
                        <span>Locadoras de Viaturas</span>
                    </h3>
                    <button onClick={onClose} type="button" className="text-secondary hover:text-foreground cursor-pointer">
                        <X size={20} />
                    </button>
                </div>

                <div className="p-6 space-y-5 overflow-y-auto">
                    {canEdit && (
                        <form onSubmit={handleSubmit} className="p-4 rounded-xl bg-elevated/60 border border-border space-y-3">
                            <div className="text-xs font-bold text-foreground uppercase tracking-wider">
                                {editingId ? 'Editar Locadora' : 'Nova Locadora'}
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <input
                                    required
                                    value={name}
                                    onChange={(e) => setName(e.target.value)}
                                    placeholder="Nome (ex: Localiza, CS Brasil...)"
                                    className="input-field w-full text-sm"
                                />
                                <input
                                    value={phone}
                                    onChange={(e) => setPhone(e.target.value)}
                                    placeholder="0800 / WhatsApp assistência"
                                    className="input-field w-full text-sm"
                                />
                            </div>
                            <input
                                value={contractInfo}
                                onChange={(e) => setContractInfo(e.target.value)}
                                placeholder="Contrato, oficina credenciada ou observação..."
                                className="input-field w-full text-sm"
                            />
                            <div className="flex justify-end gap-2">
                                {editingId && (
                                    <button type="button" onClick={resetForm} className="btn-secondary text-xs py-1.5 px-3">
                                        Cancelar Edição
                                    </button>
                                )}
                                <button type="submit" disabled={saving} className="btn-primary text-xs py-1.5 px-4">
                                    <Plus size={14} />
                                    {saving ? 'Salvando...' : editingId ? 'Atualizar' : 'Cadastrar Locadora'}
                                </button>
                            </div>
                        </form>
                    )}

                    <div className="space-y-2">
                        {companies.length === 0 ? (
                            <p className="text-sm text-secondary text-center py-8 italic">
                                Nenhuma locadora cadastrada ainda.
                            </p>
                        ) : (
                            companies.map((c) => (
                                <div
                                    key={c.id}
                                    className="p-3.5 rounded-xl border border-border bg-surface flex items-start justify-between gap-3"
                                >
                                    <div className="space-y-1 min-w-0">
                                        <div className="font-bold text-sm text-foreground">{c.name}</div>
                                        {c.phone && (
                                            <div className="text-xs text-primary font-mono flex items-center gap-1.5">
                                                <Phone size={12} />
                                                {c.phone}
                                            </div>
                                        )}
                                        {c.contract_info && (
                                            <div className="text-xs text-secondary leading-snug">{c.contract_info}</div>
                                        )}
                                    </div>
                                    {canEdit && (
                                        <div className="flex items-center gap-1 shrink-0">
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setEditingId(c.id);
                                                    setName(c.name);
                                                    setPhone(c.phone || '');
                                                    setContractInfo(c.contract_info || '');
                                                }}
                                                className="p-1.5 rounded-lg text-secondary hover:text-foreground hover:bg-surface-hover cursor-pointer"
                                                title="Editar"
                                            >
                                                <Pencil size={14} />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={async () => {
                                                    const ok = await confirmDialog({
                                                        title: 'Excluir Locadora',
                                                        message: `Excluir a locadora "${c.name}"?`,
                                                        confirmLabel: 'Excluir',
                                                        variant: 'danger',
                                                    });
                                                    if (!ok) return;
                                                    await onDelete(c.id);
                                                    if (editingId === c.id) resetForm();
                                                }}
                                                className="p-1.5 rounded-lg text-secondary hover:text-danger hover:bg-danger/10 cursor-pointer"
                                                title="Excluir"
                                            >
                                                <Trash2 size={14} />
                                            </button>
                                        </div>
                                    )}
                                </div>
                            ))
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};
