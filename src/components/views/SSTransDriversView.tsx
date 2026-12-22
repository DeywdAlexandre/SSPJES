import { useCallback, useEffect, useMemo, useState } from 'react';
import {
    AlertTriangle,
    Award,
    CheckCircle2,
    FileSpreadsheet,
    LayoutGrid,
    List,
    Printer,
    Search,
    Truck,
    X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSSTrans } from '../../hooks/useSSTrans';
import { cn } from '../../lib/utils';
import { confirmDialog } from '../../lib/feedback';
import {
    buildDriversSummary,
    getCcveStatus,
    getCnhStatus,
    matchesCategoryFilter,
} from '../../logic/driverLogic';
import {
    buildDriverVehicleIndex,
    matchSpreadsheetVehicle,
} from '../../logic/driverVehicleLogic';
import { personnelService, vehicleService } from '../../services';
import { Person, Vehicle, getRankWeight } from '../../types';
import { PageHeader } from '../ui/PageHeader';
import { StatCard } from '../ui/StatCard';
import { DriverCard } from './sstrans/DriverCard';
import { DriverEditModal } from './sstrans/DriverEditModal';
import {
    DriverExcelImportModal,
    DriverImportApplyItem,
    DriverVehicleCreateItem,
    DriverVehicleImportAssignment,
} from './sstrans/DriverExcelImportModal';
import { DriversByVehiclePrintReport } from './sstrans/DriversByVehiclePrintReport';
import { DriversTableView } from './sstrans/DriversTableView';

interface SSTransDriversViewProps {
    personnel: Person[];
    onDataChange: () => void;
}

type DriverTabFilter = 'DRIVERS' | 'CNH_ALERT' | 'CCVE_ALERT' | 'NON_DRIVERS' | 'ALL';
type DriverViewMode = 'cards' | 'table';

const VIEW_MODE_STORAGE_KEY = 'pmpe_sstrans_drivers_view_mode';

export function SSTransDriversView({ personnel, onDataChange }: SSTransDriversViewProps) {
    const { canEditTab } = useAuth();
    const canEdit = canEditTab('drivers');
    const { toggleDriverStatus, bulkApplyDrivers } = useSSTrans();

    const [searchTerm, setSearchTerm] = useState('');
    const [tabFilter, setTabFilter] = useState<DriverTabFilter>('DRIVERS');
    const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
    const [vehicleFilter, setVehicleFilter] = useState<string>('ALL');
    const [vehicles, setVehicles] = useState<Vehicle[]>([]);
    const [showPrintReport, setShowPrintReport] = useState(false);

    const loadVehicles = useCallback(async () => {
        try {
            const list = await vehicleService.getAll(false);
            setVehicles(list);
        } catch (err) {
            console.error('Erro ao carregar viaturas para motoristas:', err);
        }
    }, []);

    useEffect(() => {
        loadVehicles();
    }, [loadVehicles]);
    const [viewMode, setViewMode] = useState<DriverViewMode>(() => {
        if (typeof window === 'undefined') return 'cards';
        const saved = localStorage.getItem(VIEW_MODE_STORAGE_KEY);
        return saved === 'table' ? 'table' : 'cards';
    });

    const handleChangeViewMode = (nextMode: DriverViewMode) => {
        setViewMode(nextMode);
        if (typeof window !== 'undefined') {
            localStorage.setItem(VIEW_MODE_STORAGE_KEY, nextMode);
        }
    };

    const [importModalOpen, setImportModalOpen] = useState(false);
    const [importFeedback, setImportFeedback] = useState<string | null>(null);
    const [editModalState, setEditModalState] = useState<{
        person: Person | null;
        forceEnable: boolean;
    }>({ person: null, forceEnable: false });

    const summary = useMemo(() => buildDriversSummary(personnel), [personnel]);

    const driverVehicleIndex = useMemo(
        () => buildDriverVehicleIndex(vehicles, personnel),
        [vehicles, personnel]
    );

    const sortedVehicles = useMemo(
        () =>
            [...vehicles]
                .filter((v) => v.is_active !== false)
                .sort((a, b) => String(a.prefix || '').localeCompare(String(b.prefix || ''))),
        [vehicles]
    );

    const distinctCategories = useMemo(() => {
        const set = new Set<string>();
        for (const p of personnel) {
            if (!p.is_driver) continue;
            const cat = (p.cnh_category || '').trim().toUpperCase();
            if (cat) set.add(cat);
        }
        return Array.from(set).sort((a, b) => a.localeCompare(b));
    }, [personnel]);

    const filteredList = useMemo(() => {
        const lower = searchTerm.trim().toLowerCase();

        return personnel
            .filter((p) => {
                const isDriver = p.is_driver === 1 || Boolean(p.is_driver);
                const assignedVeh = driverVehicleIndex.vehicleByDriverId.get(p.id) || null;
                const incompatReason = driverVehicleIndex.incompatibilityByDriverId.get(p.id);

                if (tabFilter === 'DRIVERS' && !isDriver) return false;
                if (tabFilter === 'NON_DRIVERS' && isDriver) return false;
                if (tabFilter === 'CNH_ALERT') {
                    if (!isDriver) return false;
                    if (getCnhStatus(p.cnh_validity).level === 'EM_DIA') return false;
                }
                if (tabFilter === 'CCVE_ALERT') {
                    if (!isDriver) return false;
                    const lvl = getCcveStatus(p.ccve_status, p.ccve_validity).level;
                    if (lvl !== 'VENCIDA' && lvl !== 'ATENCAO' && lvl !== 'AUSENTE') return false;
                }

                if (categoryFilter !== 'ALL') {
                    if (!isDriver || !matchesCategoryFilter(p.cnh_category, categoryFilter)) {
                        return false;
                    }
                }

                if (vehicleFilter === 'UNASSIGNED') {
                    if (!isDriver || assignedVeh) return false;
                } else if (vehicleFilter === 'INCOMPATIBLE') {
                    if (!incompatReason) return false;
                } else if (vehicleFilter !== 'ALL') {
                    if (!assignedVeh || assignedVeh.id !== vehicleFilter) return false;
                }

                if (!lower) return true;
                return (
                    (p.full_name || '').toLowerCase().includes(lower) ||
                    p.war_name.toLowerCase().includes(lower) ||
                    p.id_number.toLowerCase().includes(lower) ||
                    (p.cnh_number || '').toLowerCase().includes(lower) ||
                    (p.driver_bi_designation || '').toLowerCase().includes(lower) ||
                    (assignedVeh?.prefix || '').toLowerCase().includes(lower) ||
                    (assignedVeh?.model || '').toLowerCase().includes(lower)
                );
            })
            .sort((a, b) => {
                const wDiff = getRankWeight(a.rank) - getRankWeight(b.rank);
                if (wDiff !== 0) return wDiff;
                return (a.war_name || '').localeCompare(b.war_name || '', 'pt-BR');
            });
    }, [personnel, searchTerm, tabFilter, categoryFilter, vehicleFilter, driverVehicleIndex]);

    const handleToggleDriver = async (p: Person) => {
        const isDriver = p.is_driver === 1 || Boolean(p.is_driver);
        if (isDriver) {
            const ok = await confirmDialog({
                title: 'Desabilitar Motorista',
                message: `Deseja desabilitar ${p.rank} ${p.war_name} como motorista?`,
                confirmLabel: 'Desabilitar',
                variant: 'warning',
            });
            if (!ok) return;
        }
        await toggleDriverStatus(p.id, p.is_driver as any);
        if (isDriver && driverVehicleIndex.vehicleByDriverId.has(p.id)) {
            await vehicleService.assignDriverToVehicle(p.id, null, vehicles);
            await loadVehicles();
        }
        await onDataChange();
    };

    const handleSaveEditModal = async (
        personId: string,
        patch: Partial<Person>,
        targetVehicleId?: string | null
    ) => {
        await personnelService.update(personId, patch);
        if (targetVehicleId !== undefined) {
            const currentVehId = driverVehicleIndex.vehicleByDriverId.get(personId)?.id || null;
            const effectiveTarget = patch.is_driver === 0 ? null : targetVehicleId;
            if (effectiveTarget !== currentVehId) {
                await vehicleService.assignDriverToVehicle(personId, effectiveTarget, vehicles);
                await loadVehicles();
            }
        }
        await onDataChange();
    };

    const handleConfirmImport = async (payload: {
        mode: 'merge' | 'replace';
        updates: DriverImportApplyItem[];
        vehicleAssignments: DriverVehicleImportAssignment[];
        vehiclesToCreate: DriverVehicleCreateItem[];
        enabledCount: number;
        disabledCount: number;
    }) => {
        const createdVehicleIdByKey = new Map<string, string>();
        let createdVehiclesCount = 0;

        for (const vSpec of payload.vehiclesToCreate) {
            const existing = matchSpreadsheetVehicle(vSpec.prefix, vehicles);
            if (existing) {
                createdVehicleIdByKey.set(`__CREATE__:${vSpec.prefix}`, existing.id);
                continue;
            }
            const created = await vehicleService.create({
                prefix: vSpec.prefix,
                plate: '',
                model: vSpec.model,
                vehicle_type: vSpec.vehicle_type,
                ownership: 'PROPRIA',
                status: 'DISPONIVEL',
                km: 0,
                fuel_level: 'CHEIO',
                is_active: true,
            });
            createdVehicleIdByKey.set(`__CREATE__:${vSpec.prefix}`, created.id);
            createdVehiclesCount++;
        }

        await bulkApplyDrivers(payload.updates);

        const resolvedAssignments = new Map<string, string | null>();
        let linkedCount = 0;
        for (const item of payload.vehicleAssignments) {
            if (item.vehicleTarget === null) {
                resolvedAssignments.set(item.personnelId, null);
            } else if (item.vehicleTarget.startsWith('__CREATE__:')) {
                const newId = createdVehicleIdByKey.get(item.vehicleTarget);
                if (newId) {
                    resolvedAssignments.set(item.personnelId, newId);
                    linkedCount++;
                }
            } else {
                resolvedAssignments.set(item.personnelId, item.vehicleTarget);
                linkedCount++;
            }
        }

        if (resolvedAssignments.size > 0) {
            const latestVehicles =
                createdVehiclesCount > 0 ? await vehicleService.getAll(false) : vehicles;
            await vehicleService.bulkSyncDriverAssignments(resolvedAssignments, latestVehicles);
        }

        await Promise.all([onDataChange(), loadVehicles()]);

        const parts = [`${payload.enabledCount} motorista(s) atualizado(s)/habilitado(s)`];
        if (payload.disabledCount > 0) {
            parts.push(`${payload.disabledCount} desabilitado(s)`);
        }
        if (createdVehiclesCount > 0) {
            parts.push(`${createdVehiclesCount} viatura(s) criada(s) na Frota`);
        }
        if (linkedCount > 0) {
            parts.push(`${linkedCount} vínculo(s) com viatura aplicado(s)`);
        }
        setImportFeedback(parts.join(' • ') + '.');
    };

    return (
        <>
            <div
                className={cn(
                    'max-w-7xl mx-auto space-y-6 pb-12 animate-fade-in',
                    showPrintReport && 'print:hidden'
                )}
            >
                <PageHeader
                    icon={<Truck size={22} />}
                    title="Gestão de Motoristas (SS-TRANS)"
                    badge={`${summary.totalDrivers} motorista${summary.totalDrivers === 1 ? '' : 's'}`}
                    subtitle="Habilitação (CNH), BI de Designação, CCVE e vínculo titular com viaturas da frota."
                    actions={
                        <div className="flex flex-wrap items-center gap-2">
                            <button
                                type="button"
                                onClick={() => setShowPrintReport(true)}
                                className="btn-secondary text-xs py-2 px-3"
                            >
                                <Printer size={15} />
                                Relação p/ Viatura
                            </button>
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
                        </div>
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

            {/* Painel Resumo (KPIs clicáveis) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard
                    tone="blue"
                    icon={<Truck size={20} />}
                    label="Motoristas Ativos"
                    value={summary.totalDrivers}
                    hint={`${summary.motoDriversCount} habilitado(s) p/ moto (Cat. A)`}
                    onClick={() => setTabFilter('DRIVERS')}
                />
                <StatCard
                    tone="emerald"
                    icon={<CheckCircle2 size={20} />}
                    label="CNH em Dia"
                    value={summary.cnhOkCount}
                    hint="Validade acima de 30 dias"
                    onClick={() => setTabFilter('DRIVERS')}
                />
                <StatCard
                    tone="rose"
                    icon={<AlertTriangle size={20} />}
                    label="Alertas de CNH"
                    value={summary.cnhAlertCount}
                    hint={
                        summary.cnhExpiredCount > 0
                            ? `${summary.cnhExpiredCount} vencida(s)`
                            : 'Vencendo ou sem validade'
                    }
                    onClick={() => setTabFilter('CNH_ALERT')}
                />
                <StatCard
                    tone="amber"
                    icon={<Award size={20} />}
                    label="Alertas de CCVE"
                    value={summary.ccveAlertCount}
                    hint={
                        summary.ccveExpiredCount > 0
                            ? `${summary.ccveExpiredCount} vencido(s)`
                            : 'Vencendo ou sem CCVE'
                    }
                    onClick={() => setTabFilter('CCVE_ALERT')}
                />
            </div>

            {/* Barra de Filtros */}
            <div className="card-panel p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1">
                    <div className="relative flex-1 max-w-md">
                        <Search
                            size={16}
                            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-secondary pointer-events-none"
                        />
                        <input
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            placeholder="Buscar por nome, matrícula, registro CNH ou BI..."
                            className="input-field pl-10 w-full"
                        />
                    </div>

                    <select
                        value={categoryFilter}
                        onChange={(e) => setCategoryFilter(e.target.value)}
                        className="input-field text-xs font-semibold min-w-[170px]"
                        title="Filtrar por categoria da CNH"
                    >
                        <option value="ALL">Categoria: Todas</option>
                        <option value="MOTO">Habilitado Moto (Cat. A)</option>
                        <option value="CARRO">4 Rodas (Cat. B/C/D/E)</option>
                        <option value="PESADOS">Pesados (Cat. C/D/E)</option>
                        {distinctCategories.map((cat) => (
                            <option key={cat} value={cat}>
                                Somente Cat. {cat}
                            </option>
                        ))}
                    </select>

                    <select
                        value={vehicleFilter}
                        onChange={(e) => setVehicleFilter(e.target.value)}
                        className="input-field text-xs font-semibold min-w-[190px]"
                        title="Filtrar por viatura titular vinculada"
                    >
                        <option value="ALL">Viatura: Todas</option>
                        <option value="UNASSIGNED">
                            Sem viatura vinculada ({driverVehicleIndex.unassignedActiveDrivers.length})
                        </option>
                        <option value="INCOMPATIBLE">
                            Incompatibilidade CNH × VT (
                            {driverVehicleIndex.incompatibilityByDriverId.size})
                        </option>
                        {sortedVehicles.map((v) => {
                            const count = (driverVehicleIndex.driversByVehicleId.get(v.id) || [])
                                .length;
                            return (
                                <option key={v.id} value={v.id}>
                                    VT {v.prefix}
                                    {v.model ? ` • ${v.model}` : ''} ({count})
                                </option>
                            );
                        })}
                    </select>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <div className="flex flex-wrap items-center gap-1.5 bg-elevated border border-border rounded-xl p-1">
                        {(
                            [
                                { id: 'DRIVERS', label: `Motoristas (${summary.totalDrivers})` },
                                { id: 'CNH_ALERT', label: `Alerta CNH (${summary.cnhAlertCount})` },
                                { id: 'CCVE_ALERT', label: `Alerta CCVE (${summary.ccveAlertCount})` },
                                { id: 'NON_DRIVERS', label: `Não Motoristas (${summary.nonDrivers})` },
                                { id: 'ALL', label: `Todos (${summary.totalPersonnel})` },
                            ] as Array<{ id: DriverTabFilter; label: string }>
                        ).map((tab) => (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => setTabFilter(tab.id)}
                                className={cn(
                                    'px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer',
                                    tabFilter === tab.id
                                        ? 'bg-primary text-white shadow-2xs'
                                        : 'text-secondary hover:text-foreground'
                                )}
                            >
                                {tab.label}
                            </button>
                        ))}
                    </div>

                    <div className="flex items-center gap-1 bg-elevated border border-border rounded-xl p-1">
                        <button
                            type="button"
                            onClick={() => handleChangeViewMode('cards')}
                            className={cn(
                                'px-2.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-all cursor-pointer',
                                viewMode === 'cards'
                                    ? 'bg-primary text-white shadow-2xs'
                                    : 'text-secondary hover:text-foreground'
                            )}
                            title="Visualização em Cards"
                        >
                            <LayoutGrid size={14} />
                            <span>Cards</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => handleChangeViewMode('table')}
                            className={cn(
                                'px-2.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-all cursor-pointer',
                                viewMode === 'table'
                                    ? 'bg-primary text-white shadow-2xs'
                                    : 'text-secondary hover:text-foreground'
                            )}
                            title="Visualização em Tabela (edição rápida)"
                        >
                            <List size={14} />
                            <span>Tabela</span>
                        </button>
                    </div>
                </div>
            </div>

            {/* Visualização em Cards ou Tabela */}
            {filteredList.length === 0 ? (
                <div className="card-panel border-dashed p-14 text-center space-y-3">
                    <Truck size={44} className="mx-auto text-secondary/30" />
                    <div className="text-base font-bold text-foreground">
                        Nenhum policial encontrado com os filtros atuais
                    </div>
                    <p className="text-xs text-secondary max-w-md mx-auto">
                        Tente limpar a busca, trocar a categoria ou alternar a aba de situação acima.
                    </p>
                </div>
            ) : viewMode === 'table' ? (
                <DriversTableView
                    personnel={filteredList}
                    vehicles={vehicles}
                    vehicleByDriverId={driverVehicleIndex.vehicleByDriverId}
                    canEdit={canEdit}
                    onToggleDriver={handleToggleDriver}
                    onSaveRow={handleSaveEditModal}
                />
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    {filteredList.map((p) => (
                        <DriverCard
                            key={p.id}
                            person={p}
                            assignedVehicle={driverVehicleIndex.vehicleByDriverId.get(p.id) || null}
                            canEdit={canEdit}
                            onEdit={(target) =>
                                setEditModalState({ person: target, forceEnable: false })
                            }
                            onEnableAndEdit={(target) =>
                                setEditModalState({ person: target, forceEnable: true })
                            }
                            onToggleDriver={handleToggleDriver}
                        />
                    ))}
                </div>
            )}

            <DriverEditModal
                isOpen={Boolean(editModalState.person)}
                person={editModalState.person}
                vehicles={vehicles}
                currentVehicleId={
                    editModalState.person
                        ? driverVehicleIndex.vehicleByDriverId.get(editModalState.person.id)?.id ||
                          null
                        : null
                }
                forceEnableDriver={editModalState.forceEnable}
                onClose={() => setEditModalState({ person: null, forceEnable: false })}
                onSave={handleSaveEditModal}
            />

            <DriverExcelImportModal
                isOpen={importModalOpen}
                onClose={() => setImportModalOpen(false)}
                personnel={personnel}
                vehicles={vehicles}
                onConfirmImport={handleConfirmImport}
            />
        </div>

            <DriversByVehiclePrintReport
                isOpen={showPrintReport}
                vehicles={vehicles}
                personnel={personnel}
                onClose={() => setShowPrintReport(false)}
            />
        </>
    );
}
