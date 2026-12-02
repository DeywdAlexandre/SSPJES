import React, { useState, useMemo } from 'react';
import { Person, getRankWeight } from '../../types';
import { Search, Truck, AlertCircle, CheckCircle, XCircle, Save } from 'lucide-react';
import { useSSTrans } from '../../hooks/useSSTrans';
import { differenceInDays, parseISO } from 'date-fns';
import { useAuth } from '../../context/AuthContext';
import { PageHeader } from '../ui/PageHeader';
import { cn } from '../../lib/utils';

interface SSTransDriversViewProps {
    personnel: Person[];
    onDataChange: () => void;
}

export function SSTransDriversView({ personnel, onDataChange }: SSTransDriversViewProps) {
    const [searchTerm, setSearchTerm] = useState('');
    const [filterDriversOnly, setFilterDriversOnly] = useState(false);
    const { toggleDriverStatus, updateDriverLicense } = useSSTrans();
    const { canEditTab } = useAuth();
    const canEdit = canEditTab('drivers');

    // Track edits locally before saving
    const [edits, setEdits] = useState<Record<string, { num: string, cat: string, val: string }>>({});

    const filteredList = useMemo(() => {
        let list = [...personnel];
        if (filterDriversOnly) list = list.filter(p => p.is_driver === 1 || Boolean(p.is_driver));
        if (searchTerm) {
            const lower = searchTerm.toLowerCase();
            list = list.filter(p =>
                p.full_name?.toLowerCase().includes(lower) ||
                p.war_name.toLowerCase().includes(lower) ||
                p.id_number.toLowerCase().includes(lower)
            );
        }
        return list.sort((a, b) => {
            const weightA = getRankWeight(a.rank);
            const weightB = getRankWeight(b.rank);
            if (weightA !== weightB) return weightA - weightB;
            return a.war_name.localeCompare(b.war_name);
        });
    }, [personnel, searchTerm, filterDriversOnly]);

    const handleToggle = async (p: Person) => {
        await toggleDriverStatus(p.id, p.is_driver as any);
        onDataChange();
    };

    const handleFieldChange = (id: string, field: 'num' | 'cat' | 'val', value: string) => {
        setEdits(prev => ({
            ...prev,
            [id]: {
                ...(prev[id] || {
                    num: personnel.find(p => p.id === id)?.cnh_number || '',
                    cat: personnel.find(p => p.id === id)?.cnh_category || '',
                    val: personnel.find(p => p.id === id)?.cnh_validity || ''
                }),
                [field]: value
            }
        }));
    };

    const handleSaveRow = async (p: Person) => {
        const edit = edits[p.id];
        if (!edit) return;

        // Use current values if not edited in this session but edit object exists
        const num = edit.num !== undefined ? edit.num : (p.cnh_number || '');
        const cat = edit.cat !== undefined ? edit.cat : (p.cnh_category || '');
        const val = edit.val !== undefined ? edit.val : (p.cnh_validity || '');

        const success = await updateDriverLicense(p.id, num, cat, val);
        if (success) {
            const newEdits = { ...edits };
            delete newEdits[p.id];
            setEdits(newEdits);
            onDataChange();
        }
    };

    const getValidityStatus = (dateStr: string | null) => {
        if (!dateStr) return null;
        const days = differenceInDays(parseISO(dateStr), new Date());
        if (days < 0) return { color: 'text-red-500', icon: <XCircle size={15} />, text: 'Vencida' };
        if (days < 30) return { color: 'text-amber-500', icon: <AlertCircle size={15} />, text: 'Vence em breve' };
        return { color: 'text-emerald-500', icon: <CheckCircle size={15} />, text: 'Válida' };
    };

    return (
        <div className="max-w-7xl mx-auto h-full flex flex-col space-y-6 animate-fade-in">
            <PageHeader
                icon={<Truck size={22} />}
                title="Gestão de Motoristas"
                subtitle="Habilitação e controle de condutores"
                actions={
                    <>
                        <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-secondary hover:text-foreground transition-colors bg-surface border border-border px-3 py-2 rounded-lg">
                            <input
                                type="checkbox"
                                checked={filterDriversOnly}
                                onChange={(e) => setFilterDriversOnly(e.target.checked)}
                                className="rounded border-border bg-elevated focus:ring-primary text-primary"
                            />
                            <span>Apenas Motoristas</span>
                        </label>

                        <div className="relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary" size={14} />
                            <input
                                type="text"
                                placeholder="Buscar por nome ou matrícula..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="input-field pl-9 w-64"
                            />
                        </div>
                    </>
                }
            />

            <div className="card-panel overflow-hidden flex-1 flex flex-col min-h-0">
                <div className="overflow-x-auto overflow-y-auto flex-1">
                    <table className="w-full text-sm text-left">
                        <thead className="text-xs text-secondary uppercase bg-elevated/80 sticky top-0 z-10 border-b border-border">
                            <tr>
                                <th className="px-4 py-3 font-bold w-1/3">Grad/Nome</th>
                                <th className="px-4 py-3 font-bold text-center w-24">Motorista?</th>
                                <th className="px-4 py-3 font-bold">Dados da Habilitação (CNH)</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border/50">
                            {filteredList.map(person => {
                                const isDriver = Boolean(person.is_driver);
                                const edit = edits[person.id];
                                const hasChanges = !!edit;

                                const currentNum = edit?.num ?? person.cnh_number ?? '';
                                const currentCat = edit?.cat ?? person.cnh_category ?? '';
                                const currentVal = edit?.val ?? person.cnh_validity ?? '';
                                const validityStatus = currentVal ? getValidityStatus(currentVal) : null;

                                return (
                                    <tr key={person.id} className="hover:bg-surface-hover transition-colors group">
                                        <td className="px-4 py-3">
                                            <div className="flex flex-col">
                                                <span className={cn("font-bold text-xs", isDriver ? 'text-foreground' : 'text-secondary')}>
                                                    {person.rank} {person.war_name}
                                                </span>
                                                <span className="text-[11px] text-secondary">Mat: {person.id_number}</span>
                                            </div>
                                        </td>

                                        <td className="px-4 py-3 text-center">
                                            <input
                                                type="checkbox"
                                                checked={isDriver}
                                                onChange={() => handleToggle(person)}
                                                disabled={!canEdit}
                                                className="w-4 h-4 rounded border-border bg-elevated text-primary focus:ring-primary cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                                            />
                                        </td>

                                        <td className="px-4 py-2.5">
                                            {isDriver ? (
                                                <div className="flex flex-wrap items-end gap-2.5 animate-fade-in">
                                                    {/* CNH Number */}
                                                    <div className="flex flex-col gap-0.5">
                                                        <span className="text-[10px] text-secondary font-bold uppercase tracking-wider">Registro</span>
                                                        <input
                                                            type="text"
                                                            value={currentNum}
                                                            onChange={(e) => handleFieldChange(person.id, 'num', e.target.value)}
                                                            disabled={!canEdit}
                                                            placeholder="Nº CNH"
                                                            className="input-field py-1 px-2.5 text-xs w-36 disabled:opacity-70"
                                                        />
                                                    </div>

                                                    {/* Category */}
                                                    <div className="flex flex-col gap-0.5">
                                                        <span className="text-[10px] text-secondary font-bold uppercase tracking-wider">Cat.</span>
                                                        <input
                                                            type="text"
                                                            value={currentCat}
                                                            onChange={(e) => handleFieldChange(person.id, 'cat', e.target.value)}
                                                            disabled={!canEdit}
                                                            placeholder="AB"
                                                            className="input-field py-1 px-2 text-xs w-14 text-center uppercase disabled:opacity-70"
                                                            maxLength={3}
                                                        />
                                                    </div>

                                                    {/* Validity */}
                                                    <div className="flex flex-col gap-0.5">
                                                        <span className="text-[10px] text-secondary font-bold uppercase tracking-wider">Validade</span>
                                                        <div className="flex items-center gap-2">
                                                            <input
                                                                type="date"
                                                                value={currentVal}
                                                                onChange={(e) => handleFieldChange(person.id, 'val', e.target.value)}
                                                                disabled={!canEdit}
                                                                className="input-field py-1 px-2.5 text-xs w-36 disabled:opacity-70"
                                                            />
                                                            {validityStatus && !hasChanges && (
                                                                <div className={cn("ml-1 flex items-center", validityStatus.color)} title={validityStatus.text}>
                                                                    {validityStatus.icon}
                                                                </div>
                                                            )}
                                                        </div>
                                                    </div>

                                                    {/* Save Button (Only if changes) */}
                                                    {hasChanges && (
                                                        <button
                                                            onClick={() => handleSaveRow(person)}
                                                            className="ml-2 inline-flex items-center justify-center p-1.5 bg-primary hover:bg-primary-hover text-white rounded-lg shadow-sm transition-colors cursor-pointer"
                                                            title="Salvar alterações"
                                                        >
                                                            <Save size={16} />
                                                        </button>
                                                    )}
                                                </div>
                                            ) : (
                                                <span className="text-secondary/60 text-xs italic">Não habilitado como motorista</span>
                                            )}
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}
