import React, { useEffect, useMemo, useState } from 'react';
import {
    AlertTriangle,
    Building2,
    Car,
    CheckCircle2,
    Plus,
    Printer,
    Search,
    Wrench,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { cn } from '../../lib/utils';
import { confirmDialog } from '../../lib/feedback';
import { buildDriverVehicleIndex } from '../../logic/driverVehicleLogic';
import { buildFleetSummary, getOilChangeStatus } from '../../logic/fleetLogic';
import {
    maintenanceService,
    rentalCompanyService,
    vehicleService,
} from '../../services';
import {
    MaintenanceRecord,
    Person,
    RentalCompany,
    Vehicle,
    VehicleStatus,
} from '../../types';
import { PageHeader } from '../ui/PageHeader';
import { StatCard } from '../ui/StatCard';
import { FleetPrintReport } from './fleet/FleetPrintReport';
import { RentalCompaniesModal } from './fleet/RentalCompaniesModal';
import { VehicleCard } from './fleet/VehicleCard';
import { VehicleDetailModal } from './fleet/VehicleDetailModal';
import { VehicleModal } from './fleet/VehicleModal';
import { DriversByVehiclePrintReport } from './sstrans/DriversByVehiclePrintReport';

interface SSTransFleetViewProps {
    personnel?: Person[];
}

type StatusFilter = 'ALL' | 'ATIVAS' | 'MANUTENCAO' | 'OIL_ALERT' | 'BAIXADA';

export function SSTransFleetView({ personnel = [] }: SSTransFleetViewProps) {
    const { canEditTab } = useAuth();
    const canEdit = canEditTab('fleet');

    const [vehicles, setVehicles] = useState<Vehicle[]>([]);
    const [companies, setCompanies] = useState<RentalCompany[]>([]);
    const [openOrders, setOpenOrders] = useState<MaintenanceRecord[]>([]);
    const [loading, setLoading] = useState(true);

    // Filtros
    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
    const [ownershipFilter, setOwnershipFilter] = useState<string>('ALL');

    // Modais
    const [vehicleModalOpen, setVehicleModalOpen] = useState(false);
    const [editingVehicle, setEditingVehicle] = useState<Vehicle | null>(null);
    const [companiesModalOpen, setCompaniesModalOpen] = useState(false);
    const [detailState, setDetailState] = useState<{
        vehicle: Vehicle | null;
        tab: 'maintenance' | 'logs' | 'drivers';
        quickOil: boolean;
    }>({ vehicle: null, tab: 'maintenance', quickOil: false });
    const [showPrint, setShowPrint] = useState(false);
    const [showDriversPrint, setShowDriversPrint] = useState(false);

    const loadAll = async () => {
        setLoading(true);
        try {
            const [vList, cList, mList] = await Promise.all([
                vehicleService.getAll(false),
                rentalCompanyService.getAll(),
                maintenanceService.getAll(),
            ]);
            setVehicles(vList);
            setCompanies(cList);
            setOpenOrders(mList.filter((m) => m.status === 'ABERTA'));

            setDetailState((prev) => {
                if (!prev.vehicle) return prev;
                const refreshed = vList.find((item) => item.id === prev.vehicle?.id) || null;
                return { ...prev, vehicle: refreshed };
            });
        } catch (error) {
            console.error('Erro ao carregar dados da frota:', error);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadAll();
    }, []);

    const openOrdersMap = useMemo(() => {
        const map = new Map<string, MaintenanceRecord>();
        for (const order of openOrders) {
            if (!map.has(order.vehicle_id)) {
                map.set(order.vehicle_id, order);
            }
        }
        return map;
    }, [openOrders]);

    const summary = useMemo(() => buildFleetSummary(vehicles), [vehicles]);

    const driverVehicleIndex = useMemo(
        () => buildDriverVehicleIndex(vehicles, personnel),
        [vehicles, personnel]
    );

    const companyFilterOptions = useMemo(() => {
        const names = new Set<string>();
        companies.forEach((c) => {
            if (c.name) names.add(c.name);
        });
        vehicles.forEach((v) => {
            if (v.ownership === 'LOCADA' && v.rental_company_name) {
                names.add(v.rental_company_name);
            }
        });
        return Array.from(names).sort((a, b) => a.localeCompare(b));
    }, [companies, vehicles]);

    const filteredVehicles = useMemo(() => {
        const q = search.trim().toLowerCase();
        return vehicles.filter((v) => {
            if (statusFilter === 'ATIVAS' && v.status !== 'DISPONIVEL' && v.status !== 'EM_USO') {
                return false;
            }
            if (statusFilter === 'MANUTENCAO' && v.status !== 'MANUTENCAO') {
                return false;
            }
            if (statusFilter === 'BAIXADA' && v.status !== 'BAIXADA') {
                return false;
            }
            if (statusFilter === 'OIL_ALERT') {
                const oil = getOilChangeStatus(v);
                if (v.status === 'BAIXADA' || (oil.level !== 'ATENCAO' && oil.level !== 'VENCIDA')) {
                    return false;
                }
            }

            if (ownershipFilter === 'PROPRIA' && v.ownership !== 'PROPRIA') {
                return false;
            }
            if (ownershipFilter !== 'ALL' && ownershipFilter !== 'PROPRIA') {
                if (
                    v.ownership !== 'LOCADA' ||
                    (v.rental_company_name || '').toLowerCase() !== ownershipFilter.toLowerCase()
                ) {
                    return false;
                }
            }

            if (!q) return true;
            const assignedDrivers = driverVehicleIndex.driversByVehicleId.get(v.id) || [];
            const matchesDriver = assignedDrivers.some(
                (d) =>
                    (d.war_name || '').toLowerCase().includes(q) ||
                    (d.full_name || '').toLowerCase().includes(q) ||
                    (d.id_number || '').toLowerCase().includes(q)
            );
            return (
                matchesDriver ||
                v.prefix.toLowerCase().includes(q) ||
                v.plate.toLowerCase().includes(q) ||
                v.model.toLowerCase().includes(q) ||
                (v.sector || '').toLowerCase().includes(q) ||
                (v.rental_company_name || '').toLowerCase().includes(q)
            );
        });
    }, [vehicles, search, statusFilter, ownershipFilter, driverVehicleIndex]);

    const handleSaveVehicle = async (data: Partial<Vehicle>, existingId?: string) => {
        if (!canEdit) return;
        if (existingId) {
            await vehicleService.update(existingId, data);
        } else {
            await vehicleService.create(data);
        }
        await loadAll();
    };

    const handleDeleteVehicle = async (vehicle: Vehicle) => {
        if (!canEdit) return;
        const ok = await confirmDialog({
            title: 'Mover Viatura para Lixeira',
            message: `Deseja mover a viatura "${vehicle.prefix}" para a Lixeira?`,
            confirmLabel: 'Mover para Lixeira',
            variant: 'danger',
        });
        if (!ok) return;
        await vehicleService.delete(vehicle.id);
        await loadAll();
    };

    const handleUpdateKm = async (vehicle: Vehicle, nextKm: number) => {
        if (!canEdit) return;
        await vehicleService.update(vehicle.id, { km: nextKm });
        await loadAll();
    };

    const handleQuickStatus = async (vehicle: Vehicle, nextStatus: VehicleStatus) => {
        if (!canEdit) return;
        await vehicleService.update(vehicle.id, { status: nextStatus });
        await loadAll();
    };

    return (
        <>
            <div
                className={cn(
                    'max-w-7xl mx-auto space-y-6 pb-12 animate-fade-in',
                    (showPrint || showDriversPrint) && 'print:hidden'
                )}
            >
                <PageHeader
                    icon={<Car size={22} />}
                    title="Gestão de Frota (SS-TRANS)"
                    badge={`${summary.total} viatura${summary.total === 1 ? '' : 's'}`}
                    subtitle="Controle de viaturas próprias e locadas, troca de óleo, ordens de manutenção e deslocamentos."
                    actions={
                        <div className="flex flex-wrap items-center gap-2">
                            <button
                                type="button"
                                onClick={() => setShowDriversPrint(true)}
                                className="btn-secondary text-xs py-2 px-3"
                            >
                                <Printer size={15} />
                                Motoristas × Viaturas
                            </button>
                            <button
                                type="button"
                                onClick={() => setShowPrint(true)}
                                className="btn-secondary text-xs py-2 px-3"
                            >
                                <Printer size={15} />
                                Mapa p/ Impressão
                            </button>
                            <button
                                type="button"
                                onClick={() => setCompaniesModalOpen(true)}
                                className="btn-secondary text-xs py-2 px-3"
                            >
                                <Building2 size={15} />
                                Locadoras ({companies.length})
                            </button>
                            {canEdit && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setEditingVehicle(null);
                                        setVehicleModalOpen(true);
                                    }}
                                    className="btn-primary text-xs py-2 px-4"
                                >
                                    <Plus size={16} />
                                    Nova Viatura
                                </button>
                            )}
                        </div>
                    }
                />

                {/* Painel Resumo */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <StatCard
                        tone="blue"
                        icon={<Car size={20} />}
                        label="Frota Total"
                        value={summary.total}
                        hint="Viaturas cadastradas"
                    />
                    <StatCard
                        tone="emerald"
                        icon={<CheckCircle2 size={20} />}
                        label="Ativas / Operando"
                        value={summary.active + summary.inUse}
                        hint={`${summary.active} disponíveis • ${summary.inUse} em uso`}
                    />
                    <StatCard
                        tone="rose"
                        icon={<Wrench size={20} />}
                        label="Em Manutenção"
                        value={summary.maintenance}
                        hint="Viaturas paradas em oficina"
                    />
                    <StatCard
                        tone="amber"
                        icon={<AlertTriangle size={20} />}
                        label="Alertas de Óleo"
                        value={summary.oilAlertCount}
                        hint={
                            summary.oilOverdueCount > 0
                                ? `${summary.oilOverdueCount} com troca vencida`
                                : 'Próximas do prazo ou KM'
                        }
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
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder="Buscar por prefixo, placa, modelo, setor ou locadora..."
                                className="input-field pl-10 w-full"
                            />
                        </div>

                        <select
                            value={ownershipFilter}
                            onChange={(e) => setOwnershipFilter(e.target.value)}
                            className="input-field text-xs font-semibold min-w-[180px]"
                            title="Filtrar por locadora ou própria"
                        >
                            <option value="ALL">Vínculo: Todas</option>
                            <option value="PROPRIA">Própria (PMPE)</option>
                            {companyFilterOptions.map((name) => (
                                <option key={name} value={name}>
                                    Locadora: {name}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 bg-elevated border border-border rounded-xl p-1">
                        {(
                            [
                                { id: 'ALL', label: `Todas (${summary.total})` },
                                { id: 'ATIVAS', label: `Ativas (${summary.active + summary.inUse})` },
                                { id: 'MANUTENCAO', label: `Paradas (${summary.maintenance})` },
                                { id: 'OIL_ALERT', label: `Alerta Óleo (${summary.oilAlertCount})` },
                                { id: 'BAIXADA', label: `Baixadas (${summary.retired})` },
                            ] as Array<{ id: StatusFilter; label: string }>
                        ).map((tab) => (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => setStatusFilter(tab.id)}
                                className={cn(
                                    'px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer',
                                    statusFilter === tab.id
                                        ? 'bg-primary text-white shadow-2xs'
                                        : 'text-secondary hover:text-foreground'
                                )}
                            >
                                {tab.label}
                            </button>
                        ))}
                    </div>
                </div>

                {/* Lista de Viaturas */}
                {loading ? (
                    <div className="card-panel p-14 text-center text-secondary text-sm">
                        Carregando frota da unidade...
                    </div>
                ) : filteredVehicles.length === 0 ? (
                    <div className="card-panel border-dashed p-14 text-center space-y-3">
                        <Car size={44} className="mx-auto text-secondary/30" />
                        <div className="text-base font-bold text-foreground">
                            {vehicles.length === 0
                                ? 'Nenhuma viatura cadastrada ainda'
                                : 'Nenhuma viatura encontrada com os filtros atuais'}
                        </div>
                        <p className="text-xs text-secondary max-w-md mx-auto">
                            {vehicles.length === 0
                                ? 'Cadastre as locadoras parceiras e adicione as viaturas da CIA para acompanhar KM, troca de óleo e manutenções.'
                                : 'Tente limpar a busca ou mudar o filtro de locadora e situação.'}
                        </p>
                        {vehicles.length === 0 && canEdit && (
                            <div className="flex flex-wrap justify-center gap-2 pt-2">
                                <button
                                    type="button"
                                    onClick={() => setCompaniesModalOpen(true)}
                                    className="btn-secondary text-xs"
                                >
                                    <Building2 size={14} />
                                    Cadastrar Locadoras
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setEditingVehicle(null);
                                        setVehicleModalOpen(true);
                                    }}
                                    className="btn-primary text-xs"
                                >
                                    <Plus size={14} />
                                    Cadastrar 1ª Viatura
                                </button>
                            </div>
                        )}
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                        {filteredVehicles.map((v) => (
                            <VehicleCard
                                key={v.id}
                                vehicle={v}
                                openOrder={openOrdersMap.get(v.id)}
                                assignedDrivers={driverVehicleIndex.driversByVehicleId.get(v.id) || []}
                                canEdit={canEdit}
                                onUpdateKm={handleUpdateKm}
                                onQuickChangeStatus={handleQuickStatus}
                                onOpenDetails={(target, tab = 'maintenance', quickOil = false) =>
                                    setDetailState({ vehicle: target, tab, quickOil })
                                }
                                onEdit={(target) => {
                                    setEditingVehicle(target);
                                    setVehicleModalOpen(true);
                                }}
                            />
                        ))}
                    </div>
                )}

                {/* Modais */}
                <VehicleModal
                    isOpen={vehicleModalOpen}
                    vehicle={editingVehicle}
                    rentalCompanies={companies}
                    onClose={() => {
                        setVehicleModalOpen(false);
                        setEditingVehicle(null);
                    }}
                    onSave={handleSaveVehicle}
                    onDelete={handleDeleteVehicle}
                    onOpenRentalCompanies={() => setCompaniesModalOpen(true)}
                />

                <RentalCompaniesModal
                    isOpen={companiesModalOpen}
                    companies={companies}
                    canEdit={canEdit}
                    onClose={() => setCompaniesModalOpen(false)}
                    onCreate={async (data) => {
                        await rentalCompanyService.create(data);
                        await loadAll();
                    }}
                    onUpdate={async (id, data) => {
                        await rentalCompanyService.update(id, data);
                        await loadAll();
                    }}
                    onDelete={async (id) => {
                        await rentalCompanyService.delete(id);
                        await loadAll();
                    }}
                />

                <VehicleDetailModal
                    vehicle={detailState.vehicle}
                    allVehicles={vehicles}
                    personnel={personnel}
                    initialTab={detailState.tab}
                    quickOilPreset={detailState.quickOil}
                    canEdit={canEdit}
                    onClose={() => setDetailState({ vehicle: null, tab: 'maintenance', quickOil: false })}
                    onUpdateVehicle={async (id, patch) => {
                        await vehicleService.update(id, patch);
                    }}
                    onSaveDrivers={async (vehicleId, nextDriverIds) => {
                        await vehicleService.setVehicleDrivers(vehicleId, nextDriverIds, vehicles);
                        await loadAll();
                    }}
                    onDataChanged={loadAll}
                />
            </div>

            <FleetPrintReport
                isOpen={showPrint}
                vehicles={filteredVehicles}
                openOrdersMap={openOrdersMap}
                onClose={() => setShowPrint(false)}
            />

            <DriversByVehiclePrintReport
                isOpen={showDriversPrint}
                vehicles={vehicles}
                personnel={personnel}
                onClose={() => setShowDriversPrint(false)}
            />
        </>
    );
}
