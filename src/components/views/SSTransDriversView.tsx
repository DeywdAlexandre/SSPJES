import React, { useState, useMemo } from 'react';
import { Person, getRankWeight } from '../../types';
import { Search, Truck, AlertCircle, CheckCircle, XCircle, Save } from 'lucide-react';
import { useSSTrans } from '../../hooks/useSSTrans';
import { differenceInDays, parseISO, format } from 'date-fns';
import { useAuth } from '../../context/AuthContext';

interface SSTransDriversViewProps {
    personnel: Person[];
    onDataChange: () => void;
}

export function SSTransDriversView({ personnel, onDataChange }: SSTransDriversViewProps) {
    const [searchTerm, setSearchTerm] = useState('');
    const [filterDriversOnly, setFilterDriversOnly] = useState(false);
    const { toggleDriverStatus, updateDriverLicense } = useSSTrans();
    const { roles } = useAuth();
    const canEdit = roles.is_master || roles.module_sstran;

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
        if (days < 0) return { color: 'text-red-500', icon: <XCircle size={14} />, text: 'Vencida' };
        if (days < 30) return { color: 'text-yellow-500', icon: <AlertCircle size={14} />, text: 'Vence em breve' };
        return { color: 'text-green-500', icon: <CheckCircle size={14} />, text: 'Válida' };
    };

    return (
        <div className="flex flex-col h-full bg-surface rounded-lg border border-border overflow-hidden animate-in fade-in duration-300">
            <div className="p-4 border-b border-border flex items-center justify-between bg-surface-hover/50">
                <div className="flex items-center gap-3">
                    <div className="p-2 bg-primary/10 rounded-lg">
                        <Truck className="text-primary" size={20} />
                    </div>
                    <div>
                        <h2 className="font-bold text-foreground">Gestão de Motoristas</h2>
                        <p className="text-xs text-secondary">Habilitação e controle de condutores</p>
                    </div>
                </div>

                <div className="flex items-center gap-4">
                    <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-secondary hover:text-foreground transition-colors">
                        <input
                            type="checkbox"
                            checked={filterDriversOnly}
                            onChange={(e) => setFilterDriversOnly(e.target.checked)}
                            className="rounded border-border bg-background focus:ring-primary text-primary"
                        />
                        Apenas Motoristas
                    </label>

                    <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary" size={14} />
                        <input
                            type="text"
                            placeholder="Buscar por nome ou matrícula..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="pl-9 pr-4 py-1.5 bg-background border border-border rounded-md text-sm text-foreground focus:outline-none focus:border-primary w-64"
                        />
                    </div>
                </div>
            </div>

            <div className="flex-1 overflow-auto">
                <table className="w-full text-sm text-left">
                    <thead className="text-xs text-secondary uppercase bg-surface-hover/30 sticky top-0 backdrop-blur-sm z-10">
                        <tr>
                            <th className="px-4 py-3 font-bold w-1/3">Grad/Nome</th>
                            <th className="px-4 py-3 font-bold text-center w-24">Motorista?</th>
                            <th className="px-4 py-3 font-bold">Dados da Habilitação (CNH)</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-border/50">
                        {filteredList.map(person => {
                            const isDriver = person.is_driver === 1;
                            const edit = edits[person.id];
                            const hasChanges = !!edit;

                            const currentNum = edit?.num ?? person.cnh_number ?? '';
                            const currentCat = edit?.cat ?? person.cnh_category ?? '';
                            const currentVal = edit?.val ?? person.cnh_validity ?? '';

                            return (
                                <tr key={person.id} className="hover:bg-white/5 transition-colors group">
                                    <td className="px-4 py-3">
                                        <div className="flex flex-col">
                                            <span className={`font-bold text-xs ${isDriver ? 'text-foreground' : 'text-secondary'}`}>
                                                {person.rank} {person.war_name}
                                            </span>
                                            <span className="text-[10px] text-secondary opacity-70">Mat: {person.id_number}</span>
                                        </div>
                                    </td>

                                    <td className="px-4 py-3 text-center">
                                        <input
                                            type="checkbox"
                                            checked={isDriver}
                                            onChange={() => handleToggle(person)}
                                            disabled={!canEdit}
                                            className="w-4 h-4 rounded border-border bg-background text-primary focus:ring-primary cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                                        />
                                    </td>

                                    <td className="px-4 py-2">
                                        {isDriver ? (
                                            <div className="flex items-center gap-2 animate-in slide-in-from-left-2 duration-300">
                                                {/* CNH Number */}
                                                <div className="flex flex-col gap-0.5">
                                                    <span className="text-[9px] text-secondary font-bold uppercase tracking-wider">Registro</span>
                                                    <input
                                                        type="text"
                                                        value={currentNum}
                                                        onChange={(e) => handleFieldChange(person.id, 'num', e.target.value)}
                                                        disabled={!canEdit}
                                                        placeholder="Nº CNH"
                                                        className="bg-background border border-border rounded px-2 py-1 text-xs w-32 focus:border-primary outline-none disabled:opacity-70"
                                                    />
                                                </div>

                                                {/* Category */}
                                                <div className="flex flex-col gap-0.5">
                                                    <span className="text-[9px] text-secondary font-bold uppercase tracking-wider">Cat.</span>
                                                    <input
                                                        type="text"
                                                        value={currentCat}
                                                        onChange={(e) => handleFieldChange(person.id, 'cat', e.target.value)}
                                                        disabled={!canEdit}
                                                        placeholder="AB"
                                                        className="bg-background border border-border rounded px-2 py-1 text-xs w-12 text-center uppercase focus:border-primary outline-none disabled:opacity-70"
                                                        maxLength={3}
                                                    />
                                                </div>

                                                {/* Validity */}
                                                <div className="flex flex-col gap-0.5">
                                                    <span className="text-[9px] text-secondary font-bold uppercase tracking-wider">Validade</span>
                                                    <div className="flex items-center gap-2">
                                                        <input
                                                            type="date"
                                                            value={currentVal}
                                                            onChange={(e) => handleFieldChange(person.id, 'val', e.target.value)}
                                                            disabled={!canEdit}
                                                            className="bg-background border border-border rounded px-2 py-1 text-xs w-32 focus:border-primary outline-none disabled:opacity-70"
                                                        />
                                                        {currentVal && !hasChanges && (
                                                            <div className="ml-1" title={getValidityStatus(currentVal)?.text}>
                                                                {getValidityStatus(currentVal)?.icon}
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>

                                                {/* Save Button (Only if changes) */}
                                                {hasChanges && (
                                                    <button
                                                        onClick={() => handleSaveRow(person)}
                                                        className="ml-4 p-1.5 bg-primary text-black rounded hover:bg-primary-hover animate-in zoom-in duration-200"
                                                        title="Salvar alterações"
                                                    >
                                                        <Save size={16} />
                                                    </button>
                                                )}
                                            </div>
                                        ) : (
                                            <span className="text-secondary opacity-30 text-xs italic">Não habilitado como motorista</span>
                                        )}
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
        </div>
    );
}
