import { useMemo, useState } from 'react';
import { Person, getRankWeight } from '../../types';
import {
    AlertCircle,
    CheckCircle,
    CheckCircle2,
    FileSpreadsheet,
    Save,
    Search,
    Truck,
    X,
    XCircle,
} from 'lucide-react';
import { useSSTrans } from '../../hooks/useSSTrans';
import { differenceInDays, parseISO } from 'date-fns';
import { useAuth } from '../../context/AuthContext';
import { PageHeader } from '../ui/PageHeader';
import { cn } from '../../lib/utils';
import {
    DriverExcelImportModal,
    DriverImportApplyItem,
} from './sstrans/DriverExcelImportModal';

interface SSTransDriversViewProps {
    personnel: Person[];
    onDataChange: () => void;
}

interface DriverEditState {
    num: string;
    cat: string;
    val: string;
    bi: string;
    ccveStatus: string;
    ccveVal: string;
}

function getDateStatus(dateStr: string | null | undefined) {
    if (!dateStr) return null;
    const parsed = parseISO(dateStr);
    if (Number.isNaN(parsed.getTime())) return null;
    const days = differenceInDays(parsed, new Date());
    if (days < 0) return { key: 'EXPIRED' as const, color: 'text-red-500', icon: <XCircle size={15} />, text: 'Vencida' };
    if (days < 30) return { key: 'SOON' as const, color: 'text-amber-500', icon: <AlertCircle size={15} />, text: 'Vence em breve' };
    return { key: 'OK' as const, color: 'text-emerald-500', icon: <CheckCircle size={15} />, text: 'Válida' };
}

function getCcveBadge(status: string | undefined | null, validity: string | undefined | null) {
    if (status === 'VENCIDO') {
        return { isAlert: true, label: 'CCVE Vencido', className: 'bg-danger/10 text-danger border-danger/30' };
    }
    if (status === 'NAO_TEM') {
        return { isAlert: true, label: 'Sem CCVE', className: 'bg-amber-500/15 text-amber-400 border-amber-500/30' };
    }
    if (status === 'DESCONHECIDO') {
        return { isAlert: true, label: 'CCVE Indef.', className: 'bg-elevated text-secondary border-border' };
    }
    if (validity) {
        const dStatus = getDateStatus(validity);
        if (dStatus?.key === 'EXPIRED') {
            return { isAlert: true, label: 'CCVE Vencido', className: 'bg-danger/10 text-danger border-danger/30' };
        }
        if (dStatus?.key === 'SOON') {
            return { isAlert: true, label: 'CCVE Vence em breve', className: 'bg-amber-500/15 text-amber-400 border-amber-500/30' };
        }
        if (dStatus?.key === 'OK') {
            return { isAlert: false, label: 'CCVE Válido', className: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30' };
        }
    }
    return null;
}

export function SSTransDriversView({ personnel, onDataChange }: SSTransDriversViewProps) {
    const [searchTerm, setSearchTerm] = useState('');
    const [filterDriversOnly, setFilterDriversOnly] = useState(false);
    const [filterAlertsOnly, setFilterAlertsOnly] = useState(false);
    const [importModalOpen, setImportModalOpen] = useState(false);
    const [importFeedback, setImportFeedback] = useState<string | null>(null);
    const { toggleDriverStatus, updateDriverLicense, bulkApplyDrivers } = useSSTrans();
    const { canEditTab } = useAuth();
    const canEdit = canEditTab('drivers');

    const [edits, setEdits] = useState<Record<string, DriverEditState>>({});

    const filteredList = useMemo(() => {
        let list = [...personnel];
        if (filterDriversOnly) {
            list = list.filter((p) => p.is_driver === 1 || Boolean(p.is_driver));
        }
        if (filterAlertsOnly) {
            list = list.filter((p) => {
                if (!p.is_driver) return false;
                const cnhStatus = getDateStatus(p.cnh_validity);
                const ccveBadge = getCcveBadge(p.ccve_status, p.ccve_validity);
                return (
                    cnhStatus?.key === 'EXPIRED' ||
                    cnhStatus?.key === 'SOON' ||
                    Boolean(ccveBadge?.isAlert)
                );
            });
        }
        if (searchTerm) {
            const lower = searchTerm.toLowerCase();
            list = list.filter(
                (p) =>
                    p.full_name?.toLowerCase().includes(lower) ||
                    p.war_name.toLowerCase().includes(lower) ||
                    p.id_number.toLowerCase().includes(lower) ||
                    (p.driver_bi_designation || '').toLowerCase().includes(lower)
            );
        }
        return list.sort((a, b) => {
            const weightA = getRankWeight(a.rank);
            const weightB = getRankWeight(b.rank);
            if (weightA !== weightB) return weightA - weightB;
            return a.war_name.localeCompare(b.war_name);
        });
    }, [personnel, searchTerm, filterDriversOnly, filterAlertsOnly]);

    const handleToggle = async (p: Person) => {
        await toggleDriverStatus(p.id, p.is_driver as any);
        onDataChange();
    };

    const getInitialEdit = (p: Person): DriverEditState => ({
        num: p.cnh_number || '',
        cat: p.cnh_category || '',
        val: p.cnh_validity || '',
        bi: p.driver_bi_designation || '',
        ccveStatus: p.ccve_status || (p.ccve_validity ? 'ATIVO' : ''),
        ccveVal: p.ccve_validity || '',
    });

    const handleFieldChange = (id: string, field: keyof DriverEditState, value: string) => {
        const person = personnel.find((p) => p.id === id);
        if (!person) return;
        setEdits((prev) => {
            const current = prev[id] || getInitialEdit(person);
            const next = { ...current, [field]: value };
            if (field === 'ccveStatus' && value !== 'ATIVO' && value !== 'VENCIDO') {
                next.ccveVal = '';
            }
            return { ...prev, [id]: next };
        });
    };

    const handleSaveRow = async (p: Person) => {
        const edit = edits[p.id];
        if (!edit) return;

        const success = await updateDriverLicense(
            p.id,
            edit.num,
            edit.cat.toUpperCase(),
            edit.val,
            edit.bi,
            edit.ccveStatus,
            edit.ccveVal
        );
        if (success) {
            const newEdits = { ...edits };
            delete newEdits[p.id];
            setEdits(newEdits);
            onDataChange();
        }
    };

    const handleConfirmImport = async (payload: {
        mode: 'merge' | 'replace';
        updates: DriverImportApplyItem[];
        enabledCount: number;
        disabledCount: number;
    }) => {
        await bulkApplyDrivers(payload.updates);
        setEdits({});
        await onDataChange();

        const parts = [`${payload.enabledCount} motorista(s) atualizado(s)/habilitado(s)`];
        if (payload.disabledCount > 0) {
            parts.push(`${payload.disabledCount} desabilitado(s)`);
        }
        setImportFeedback(parts.join(' • ') + '.');
    };

    return (
        <div className="max-w-7xl mx-auto h-full flex flex-col space-y-5 animate-fade-in">
            <PageHeader
                icon={<Truck size={22} />}
                title="Gestão de Motoristas"
                subtitle="Habilitação, BI de Designação e controle de CCVE dos condutores"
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

                        <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-amber-400 hover:text-amber-300 transition-colors bg-surface border border-amber-500/30 px-3 py-2 rounded-lg">
                            <input
                                type="checkbox"
                                checked={filterAlertsOnly}
                                onChange={(e) => setFilterAlertsOnly(e.target.checked)}
                                className="rounded border-border bg-elevated focus:ring-amber-500 text-amber-500"
                            />
                            <span>Alertas CNH/CCVE</span>
                        </label>

                        <div className="relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary" size={14} />
                            <input
                                type="text"
                                placeholder="Buscar nome, matrícula ou BI..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="input-field pl-9 w-56 sm:w-64"
                            />
                        </div>

                        {canEdit && (
                            <button
                                type="button"
                                onClick={() => setImportModalOpen(true)}
                                className="px-4 py-2 rounded-lg text-xs font-bold border border-emerald-500/40 bg-emerald-500/12 text-emerald-400 hover:bg-emerald-500/20 transition-colors flex items-center gap-2 cursor-pointer"
                            >
                                <FileSpreadsheet size={16} />
                                Importar Planilha (Excel)
                            </button>
                        )}
                    </>
                }
            />

            {importFeedback && (
                <div className="px-4 py-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-semibold flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                        <CheckCircle2 size={16} className="shrink-0" />
                        <span>{importFeedback}</span>
                    </div>
                    <button
                        type="button"
                        onClick={() => setImportFeedback(null)}
                        className="p-1 rounded hover:bg-emerald-500/15 transition-colors cursor-pointer"
                    >
                        <X size={14} />
                    </button>
                </div>
            )}

            <div className="card-panel overflow-hidden flex-1 flex flex-col min-h-0">
                <div className="overflow-x-auto overflow-y-auto flex-1">
                    <table className="w-full text-sm text-left min-w-[920px]">
                        <thead className="text-xs text-secondary uppercase bg-elevated/80 sticky top-0 z-10 border-b border-border">
                            <tr>
                                <th className="px-4 py-3 font-bold w-64">Grad/Nome</th>
                                <th className="px-4 py-3 font-bold text-center w-24">Motorista?</th>
                                <th className="px-4 py-3 font-bold">CNH, BI de Designação &amp; CCVE</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border/50">
                            {filteredList.map((person) => {
                                const isDriver = Boolean(person.is_driver);
                                const edit = edits[person.id];
                                const hasChanges = !!edit;

                                const currentNum = edit?.num ?? person.cnh_number ?? '';
                                const currentCat = edit?.cat ?? person.cnh_category ?? '';
                                const currentVal = edit?.val ?? person.cnh_validity ?? '';
                                const currentBi = edit?.bi ?? person.driver_bi_designation ?? '';
                                const currentCcveStatus =
                                    edit?.ccveStatus ??
                                    person.ccve_status ??
                                    (person.ccve_validity ? 'ATIVO' : '');
                                const currentCcveVal = edit?.ccveVal ?? person.ccve_validity ?? '';

                                const validityStatus = currentVal ? getDateStatus(currentVal) : null;
                                const ccveBadge = getCcveBadge(currentCcveStatus, currentCcveVal);

                                return (
                                    <tr key={person.id} className="hover:bg-surface-hover transition-colors group">
                                        <td className="px-4 py-3 align-top">
                                            <div className="flex flex-col gap-0.5">
                                                <span className={cn('font-bold text-xs', isDriver ? 'text-foreground' : 'text-secondary')}>
                                                    {person.rank} {person.war_name}
                                                </span>
                                                <span className="text-[11px] text-secondary font-mono">
                                                    Mat: {person.id_number}
                                                </span>
                                                {isDriver && ccveBadge && (
                                                    <span
                                                        className={cn(
                                                            'inline-block mt-1 px-1.5 py-0.5 rounded border text-[10px] font-bold w-fit',
                                                            ccveBadge.className
                                                        )}
                                                    >
                                                        {ccveBadge.label}
                                                    </span>
                                                )}
                                            </div>
                                        </td>

                                        <td className="px-4 py-3 text-center align-top">
                                            <input
                                                type="checkbox"
                                                checked={isDriver}
                                                onChange={() => handleToggle(person)}
                                                disabled={!canEdit}
                                                className="w-4 h-4 rounded border-border bg-elevated text-primary focus:ring-primary cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed mt-1"
                                            />
                                        </td>

                                        <td className="px-4 py-2.5 align-top">
                                            {isDriver ? (
                                                <div className="flex flex-wrap items-end gap-2.5 animate-fade-in">
                                                    {/* CNH Number */}
                                                    <div className="flex flex-col gap-0.5">
                                                        <span className="text-[10px] text-secondary font-bold uppercase tracking-wider">Registro CNH</span>
                                                        <input
                                                            type="text"
                                                            value={currentNum}
                                                            onChange={(e) => handleFieldChange(person.id, 'num', e.target.value)}
                                                            disabled={!canEdit}
                                                            placeholder="Nº CNH"
                                                            className="input-field py-1 px-2.5 text-xs font-mono w-32 disabled:opacity-70"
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
                                                            maxLength={4}
                                                        />
                                                    </div>

                                                    {/* Validity */}
                                                    <div className="flex flex-col gap-0.5">
                                                        <span className="text-[10px] text-secondary font-bold uppercase tracking-wider">Val. CNH</span>
                                                        <div className="flex items-center gap-1.5">
                                                            <input
                                                                type="date"
                                                                value={currentVal}
                                                                onChange={(e) => handleFieldChange(person.id, 'val', e.target.value)}
                                                                disabled={!canEdit}
                                                                className="input-field py-1 px-2 text-xs w-34 disabled:opacity-70"
                                                            />
                                                            {validityStatus && !hasChanges && (
                                                                <div className={cn('flex items-center', validityStatus.color)} title={`CNH ${validityStatus.text}`}>
                                                                    {validityStatus.icon}
                                                                </div>
                                                            )}
                                                        </div>
                                                    </div>

                                                    {/* BI Designação */}
                                                    <div className="flex flex-col gap-0.5">
                                                        <span className="text-[10px] text-secondary font-bold uppercase tracking-wider">BI Designação</span>
                                                        <input
                                                            type="text"
                                                            value={currentBi}
                                                            onChange={(e) => handleFieldChange(person.id, 'bi', e.target.value)}
                                                            disabled={!canEdit}
                                                            placeholder="Ex: 058, 27/03/2024"
                                                            className="input-field py-1 px-2.5 text-xs w-36 disabled:opacity-70"
                                                        />
                                                    </div>

                                                    {/* CCVE */}
                                                    <div className="flex flex-col gap-0.5">
                                                        <span className="text-[10px] text-secondary font-bold uppercase tracking-wider">CCVE</span>
                                                        <div className="flex items-center gap-1.5">
                                                            <select
                                                                value={currentCcveStatus}
                                                                onChange={(e) => handleFieldChange(person.id, 'ccveStatus', e.target.value)}
                                                                disabled={!canEdit}
                                                                className="input-field py-1 px-2 text-xs w-28 disabled:opacity-70"
                                                            >
                                                                <option value="">Sem info</option>
                                                                <option value="ATIVO">Com Data</option>
                                                                <option value="VENCIDO">Vencido</option>
                                                                <option value="NAO_TEM">Não tem</option>
                                                                <option value="DESCONHECIDO">Não sabe</option>
                                                            </select>
                                                            {(currentCcveStatus === 'ATIVO' || currentCcveStatus === 'VENCIDO') && (
                                                                <input
                                                                    type="date"
                                                                    value={currentCcveVal}
                                                                    onChange={(e) => handleFieldChange(person.id, 'ccveVal', e.target.value)}
                                                                    disabled={!canEdit}
                                                                    className="input-field py-1 px-2 text-xs w-34 disabled:opacity-70"
                                                                />
                                                            )}
                                                        </div>
                                                    </div>

                                                    {hasChanges && (
                                                        <button
                                                            onClick={() => handleSaveRow(person)}
                                                            className="ml-1 inline-flex items-center justify-center p-1.5 bg-primary hover:bg-primary-hover text-white rounded-lg shadow-sm transition-colors cursor-pointer"
                                                            title="Salvar alterações"
                                                        >
                                                            <Save size={16} />
                                                        </button>
                                                    )}
                                                </div>
                                            ) : (
                                                <div className="flex flex-wrap items-center gap-2 pt-1">
                                                    <span className="text-secondary/60 text-xs italic">
                                                        Não habilitado como motorista
                                                    </span>
                                                    {person.driver_bi_designation && (
                                                        <span className="text-[11px] text-secondary font-mono">
                                                            (BI: {person.driver_bi_designation})
                                                        </span>
                                                    )}
                                                </div>
                                            )}
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </div>

            <DriverExcelImportModal
                isOpen={importModalOpen}
                onClose={() => setImportModalOpen(false)}
                personnel={personnel}
                onConfirmImport={handleConfirmImport}
            />
        </div>
    );
}
