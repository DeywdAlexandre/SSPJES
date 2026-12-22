import { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, FileUp, RotateCcw, Save, Search, Shield, ShieldAlert, ShieldCheck, X } from 'lucide-react';
import { P1Absence, P1Vacation, Person, getRankWeight } from '../../types';
import { volunteerService } from '../../services';
import { useAuth } from '../../context/AuthContext';
import { cn } from '../../lib/utils';
import { PageHeader } from '../ui/PageHeader';
import { evaluateMonthlyAptitude } from '../../logic/aptitudeLogic';
import { AptitudeSummary, PjesPdfImportModal } from './pjes/PjesPdfImportModal';
import { toast } from '../../lib/feedback';

interface VolData {
    personnel_id: string;
    is_volunteer: boolean;
    quota_limit: number;
    is_diaria_volunteer: boolean;
    diaria_quota_limit: number;
}

interface PjesVolunteersViewProps {
    personnel: Person[];
    vacations: P1Vacation[];
    absences: P1Absence[];
    currentMonth: string; // YYYY-MM
}

export const PjesVolunteersView = ({
    personnel,
    vacations,
    absences,
    currentMonth
}: PjesVolunteersViewProps) => {
    const [volData, setVolData] = useState<Record<string, VolData>>({});
    const [search, setSearch] = useState('');
    const [originFilter, setOriginFilter] = useState<'ALL' | 'ORGANIC' | 'EXTERNAL'>('ALL');
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [importModalOpen, setImportModalOpen] = useState(false);
    const [importFeedback, setImportFeedback] = useState<string | null>(null);
    const { canEditTab } = useAuth();
    const canEdit = canEditTab('pjes-volunteers');

    const loadData = async () => {
        setLoading(true);
        try {
            const results = await volunteerService.getByMonth(currentMonth);
            const map: Record<string, VolData> = {};
            results.forEach(r => {
                map[r.personnel] = {
                    personnel_id: r.personnel,
                    is_volunteer: Boolean(r.is_volunteer),
                    quota_limit: r.quota_limit,
                    is_diaria_volunteer: Boolean(r.is_diaria_volunteer),
                    diaria_quota_limit: r.diaria_quota_limit || 0
                };
            });
            setVolData(map);
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        setImportFeedback(null);
        loadData();
    }, [currentMonth]);

    const handleSave = async () => {
        setSaving(true);
        try {
            const items = Object.keys(volData).map(id => ({
                personnelId: id,
                is_volunteer: volData[id].is_volunteer,
                quota_limit: volData[id].quota_limit,
                is_diaria_volunteer: volData[id].is_diaria_volunteer,
                diaria_quota_limit: volData[id].diaria_quota_limit
            }));
            await volunteerService.upsertBatch(currentMonth, items);
            toast.success("Dados salvos com sucesso!");
        } catch (err) {
            toast.error("Erro ao salvar: " + (err instanceof Error ? err.message : String(err)));
        } finally {
            setSaving(false);
        }
    };

    const getAptitude = useCallback((p: Person): AptitudeSummary & { icon: React.ReactNode } => {
        const res = evaluateMonthlyAptitude(p, vacations, absences, currentMonth);
        const icon =
            res.status === 'INAPTO' ? (
                <ShieldAlert size={14} />
            ) : res.status === 'RESTRICAO' ? (
                <Shield size={14} />
            ) : (
                <ShieldCheck size={14} />
            );
        return { ...res, icon };
    }, [currentMonth, vacations, absences]);

    const handleConfirmPdfImport = async ({
        mode,
        entries,
    }: {
        mode: 'replace' | 'merge';
        entries: Array<{ personnelId: string; quotaLimit: number }>;
    }) => {
        const selectedMap = new Map(entries.map((e) => [e.personnelId, e.quotaLimit]));
        const nextVolData: Record<string, VolData> = { ...volData };
        const itemsToPersist: Array<{
            personnelId: string;
            is_volunteer: boolean;
            quota_limit: number;
            is_diaria_volunteer: boolean;
            diaria_quota_limit: number;
        }> = [];

        let unmarkedCount = 0;

        if (mode === 'replace') {
            for (const [id, existing] of Object.entries(volData)) {
                if (existing.is_volunteer && !selectedMap.has(id)) {
                    const updated: VolData = {
                        ...existing,
                        is_volunteer: false,
                    };
                    nextVolData[id] = updated;
                    itemsToPersist.push({
                        personnelId: id,
                        is_volunteer: false,
                        quota_limit: updated.quota_limit,
                        is_diaria_volunteer: updated.is_diaria_volunteer,
                        diaria_quota_limit: updated.diaria_quota_limit,
                    });
                    unmarkedCount++;
                }
            }
        }

        for (const [personnelId, quotaLimit] of selectedMap.entries()) {
            const existing = nextVolData[personnelId] || {
                personnel_id: personnelId,
                is_volunteer: false,
                quota_limit: quotaLimit,
                is_diaria_volunteer: false,
                diaria_quota_limit: 0,
            };
            const updated: VolData = {
                ...existing,
                personnel_id: personnelId,
                is_volunteer: true,
                quota_limit: quotaLimit,
                is_diaria_volunteer: existing.is_diaria_volunteer,
                diaria_quota_limit: existing.diaria_quota_limit,
            };
            nextVolData[personnelId] = updated;
            itemsToPersist.push({
                personnelId,
                is_volunteer: true,
                quota_limit: updated.quota_limit,
                is_diaria_volunteer: updated.is_diaria_volunteer,
                diaria_quota_limit: updated.diaria_quota_limit,
            });
        }

        await volunteerService.upsertBatch(currentMonth, itemsToPersist);
        setVolData(nextVolData);

        const summaryParts = [`${entries.length} voluntário(s) PJES importado(s) e salvo(s)`];
        if (unmarkedCount > 0) {
            summaryParts.push(`${unmarkedCount} anterior(es) desmarcado(s)`);
        }
        setImportFeedback(`${summaryParts.join(' • ')} (Diárias preservadas).`);
    };

    const hasExternals = useMemo(() => personnel.some(p => Boolean(p.is_external)), [personnel]);

    const filteredPersonnel = useMemo(() => {
        return personnel.filter(p => {
            if (originFilter === 'ORGANIC' && p.is_external) return false;
            if (originFilter === 'EXTERNAL' && !p.is_external) return false;
            const q = search.toLowerCase();
            return (
                p.war_name.toLowerCase().includes(q) ||
                p.id_number.includes(search) ||
                (p.origin_ome || '').toLowerCase().includes(q)
            );
        }).sort((a, b) => {
            if (Boolean(a.is_external) !== Boolean(b.is_external)) {
                return a.is_external ? 1 : -1;
            }
            const weightA = getRankWeight(a.rank);
            const weightB = getRankWeight(b.rank);
            if (weightA !== weightB) return weightA - weightB;
            return a.war_name.localeCompare(b.war_name);
        });
    }, [personnel, search, originFilter]);

    return (
        <div className="space-y-6 flex flex-col h-full animate-fade-in">
            <PageHeader
                icon={<ShieldCheck size={22} />}
                title="Voluntários & Aptidão"
                subtitle="Controle mensal de quem pode concorrer às escalas de PJES."
                actions={
                    <>
                        {hasExternals && (
                            <div className="flex items-center gap-1 bg-elevated/70 border border-border rounded-lg p-1 text-xs">
                                {(
                                    [
                                        ['ALL', 'Todos'],
                                        ['ORGANIC', '9ª CIPM'],
                                        ['EXTERNAL', 'Externos'],
                                    ] as const
                                ).map(([key, label]) => (
                                    <button
                                        key={key}
                                        type="button"
                                        onClick={() => setOriginFilter(key)}
                                        className={cn(
                                            'px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer',
                                            originFilter === key
                                                ? 'bg-primary text-white'
                                                : 'text-secondary hover:text-foreground'
                                        )}
                                    >
                                        {label}
                                    </button>
                                ))}
                            </div>
                        )}
                        <div className="relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary pointer-events-none" size={16} />
                            <input
                                placeholder="Buscar policial..."
                                value={search}
                                onChange={e => setSearch(e.target.value)}
                                className="input-field pl-9 w-full sm:w-64"
                            />
                        </div>
                        {canEdit && (
                            <>
                                <button
                                    type="button"
                                    onClick={() => setImportModalOpen(true)}
                                    className="px-4 py-2 rounded-lg text-xs font-bold border border-primary/40 bg-primary/10 text-primary hover:bg-primary/20 transition-colors flex items-center gap-2"
                                >
                                    <FileUp size={16} />
                                    Importar PDF (SEI)
                                </button>
                                <button
                                    onClick={handleSave}
                                    disabled={saving}
                                    className="btn-primary px-5"
                                >
                                    {saving ? <RotateCcw size={16} className="animate-spin" /> : <Save size={16} />}
                                    {saving ? 'Salvando...' : 'Salvar Seleção'}
                                </button>
                            </>
                        )}
                    </>
                }
            />

            {importFeedback && (
                <div className="px-4 py-3 rounded-xl bg-success/10 border border-success/30 text-success text-xs font-semibold flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                        <CheckCircle2 size={16} className="shrink-0" />
                        <span>{importFeedback}</span>
                    </div>
                    <button
                        type="button"
                        onClick={() => setImportFeedback(null)}
                        className="p-1 rounded hover:bg-success/15 transition-colors"
                    >
                        <X size={14} />
                    </button>
                </div>
            )}

            <div className="card-panel flex-1 overflow-hidden flex flex-col">
                <div className="overflow-x-auto overflow-y-auto flex-1">
                    <table className="w-full text-sm border-collapse min-w-[760px]">
                        <thead className="sticky top-0 z-10 bg-elevated shadow-sm">
                            <tr>
                                <th className="px-4 py-3 border-b border-border text-center text-secondary font-bold uppercase text-[10px] w-12">M</th>
                                <th className="px-4 py-3 border-b border-border text-left text-secondary font-bold uppercase text-[10px]">Grad.</th>
                                <th className="px-4 py-3 border-b border-border text-left text-secondary font-bold uppercase text-[10px]">Matrícula</th>
                                <th className="px-4 py-3 border-b border-border text-left text-secondary font-bold uppercase text-[10px]">Nome de Guerra</th>
                                <th className="px-4 py-3 border-b border-border text-center text-secondary font-bold uppercase text-[10px]">Aptidão</th>
                                <th className="px-4 py-3 border-b border-border text-center text-primary font-bold uppercase text-[10px]">Voluntário PJES</th>
                                <th className="px-4 py-3 border-b border-border text-center text-primary font-bold uppercase text-[10px]">Min. Cotas PJES</th>
                                <th className="px-4 py-3 border-b border-border text-center text-amber-500 font-bold uppercase text-[10px]">Voluntário Diárias</th>
                                <th className="px-4 py-3 border-b border-border text-center text-amber-500 font-bold uppercase text-[10px]">Cotas Diárias</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border/50">
                            {loading ? (
                                <tr><td colSpan={9} className="p-12 text-center text-secondary italic">Carregando dados...</td></tr>
                            ) : filteredPersonnel.map(p => {
                                const apt = getAptitude(p);
                                const data = volData[p.id] || {
                                    personnel_id: p.id,
                                    is_volunteer: false,
                                    quota_limit: 6,
                                    is_diaria_volunteer: false,
                                    diaria_quota_limit: 0
                                };

                                return (
                                    <tr key={p.id} className="hover:bg-surface-hover/70 transition-colors group">
                                        <td className="px-4 py-3 text-center">
                                            {Boolean(p.is_driver) ? (
                                                <span className="badge-pill bg-blue-500/15 text-blue-500 border border-blue-500/20 text-[10px] uppercase">
                                                    {p.cnh_category?.toUpperCase() || 'CNH'}
                                                </span>
                                            ) : (
                                                <span className="text-secondary/40 text-xs">-</span>
                                            )}
                                        </td>
                                        <td className="px-4 py-3 text-secondary font-bold">{p.rank}</td>
                                        <td className="px-4 py-3 text-secondary font-mono text-xs">{p.id_number}</td>
                                        <td className="px-4 py-3 text-foreground font-bold">
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                <span>{p.war_name}</span>
                                                {p.is_external && p.origin_ome && (
                                                    <span className="px-1.5 py-0.5 rounded bg-violet-500/15 text-violet-300 border border-violet-500/30 text-[10px] font-bold uppercase">
                                                        {p.origin_ome}
                                                    </span>
                                                )}
                                            </div>
                                        </td>
                                        <td className="px-4 py-3">
                                            <div className={cn("flex items-center justify-center gap-1.5 font-bold text-[10px] uppercase", apt.color)}>
                                                {apt.icon}
                                                {apt.label}
                                            </div>
                                        </td>
                                        <td className="px-4 py-3 text-center">
                                            <input
                                                type="checkbox"
                                                disabled={!canEdit}
                                                checked={data.is_volunteer}
                                                onChange={e => setVolData(prev => ({
                                                    ...prev,
                                                    [p.id]: { ...data, is_volunteer: e.target.checked }
                                                }))}
                                                className="w-4 h-4 rounded border-border bg-elevated text-primary focus:ring-primary/30 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                                            />
                                        </td>
                                        <td className="px-4 py-3 text-center">
                                            <input
                                                type="number"
                                                disabled={!canEdit || !data.is_volunteer}
                                                value={data.quota_limit}
                                                onChange={e => setVolData(prev => ({
                                                    ...prev,
                                                    [p.id]: { ...data, quota_limit: parseInt(e.target.value) || 0 }
                                                }))}
                                                className={cn(
                                                    "input-field w-20 !px-2 !py-1 text-xs text-center font-mono tabular-nums disabled:cursor-not-allowed",
                                                    !data.is_volunteer && "opacity-35"
                                                )}
                                            />
                                        </td>
                                        <td className="px-4 py-3 text-center bg-amber-500/5">
                                            <input
                                                type="checkbox"
                                                disabled={!canEdit}
                                                checked={data.is_diaria_volunteer}
                                                onChange={e => setVolData(prev => ({
                                                    ...prev,
                                                    [p.id]: { ...data, is_diaria_volunteer: e.target.checked }
                                                }))}
                                                className="w-4 h-4 rounded border-border bg-elevated text-amber-500 focus:ring-amber-500/30 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                                            />
                                        </td>
                                        <td className="px-4 py-3 text-center bg-amber-500/5">
                                            <input
                                                type="number"
                                                disabled={!canEdit || !data.is_diaria_volunteer}
                                                value={data.diaria_quota_limit}
                                                onChange={e => setVolData(prev => ({
                                                    ...prev,
                                                    [p.id]: { ...data, diaria_quota_limit: parseInt(e.target.value) || 0 }
                                                }))}
                                                className={cn(
                                                    "input-field w-20 !px-2 !py-1 text-xs text-center font-mono tabular-nums focus:border-amber-500 focus:ring-amber-500/20 disabled:cursor-not-allowed",
                                                    !data.is_diaria_volunteer && "opacity-35"
                                                )}
                                            />
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </div>

            <PjesPdfImportModal
                isOpen={importModalOpen}
                onClose={() => setImportModalOpen(false)}
                personnel={personnel}
                currentMonth={currentMonth}
                existingVolData={volData}
                getAptitude={getAptitude}
                onConfirmImport={handleConfirmPdfImport}
            />
        </div>
    );
};
