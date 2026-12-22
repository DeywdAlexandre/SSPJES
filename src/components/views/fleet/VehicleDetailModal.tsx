import React, { useEffect, useState } from 'react';
import { format } from 'date-fns';
import {
    CheckCircle2,
    Droplets,
    Navigation,
    Plus,
    Trash2,
    Users,
    Wrench,
    X,
} from 'lucide-react';
import { cn } from '../../../lib/utils';
import { confirmDialog, promptDialog, toast } from '../../../lib/feedback';
import { getDaysStopped, getOilChangeStatus } from '../../../logic/fleetLogic';
import { maintenanceService, vehicleLogService } from '../../../services';
import {
    MAINTENANCE_CATEGORY_LABELS,
    MaintenanceCategory,
    MaintenanceRecord,
    Person,
    VEHICLE_STATUS_LABELS,
    Vehicle,
    VehicleLog,
} from '../../../types';
import { VehicleDriversPanel } from './VehicleDriversPanel';

interface VehicleDetailModalProps {
    vehicle: Vehicle | null;
    allVehicles?: Vehicle[];
    personnel: Person[];
    initialTab?: 'maintenance' | 'logs' | 'drivers';
    quickOilPreset?: boolean;
    canEdit: boolean;
    onClose: () => void;
    onUpdateVehicle: (id: string, patch: Partial<Vehicle>) => Promise<void>;
    onSaveDrivers?: (vehicleId: string, nextDriverIds: string[]) => Promise<void>;
    onDataChanged: () => Promise<void>;
}

export const VehicleDetailModal: React.FC<VehicleDetailModalProps> = ({
    vehicle,
    allVehicles = [],
    personnel,
    initialTab = 'maintenance',
    quickOilPreset = false,
    canEdit,
    onClose,
    onUpdateVehicle,
    onSaveDrivers,
    onDataChanged,
}) => {
    const [tab, setTab] = useState<'maintenance' | 'logs' | 'drivers'>(initialTab);
    const [loading, setLoading] = useState(true);
    const [maintRecords, setMaintRecords] = useState<MaintenanceRecord[]>([]);
    const [logs, setLogs] = useState<VehicleLog[]>([]);
    const [saving, setSaving] = useState(false);

    // Form Manutenção
    const [category, setCategory] = useState<MaintenanceCategory>('CORRETIVA');
    const [dateIso, setDateIso] = useState(() => format(new Date(), 'yyyy-MM-dd'));
    const [workshop, setWorkshop] = useState('');
    const [osNumber, setOsNumber] = useState('');
    const [kmAtService, setKmAtService] = useState('');
    const [cost, setCost] = useState('');
    const [description, setDescription] = useState('');
    const [locksVehicle, setLocksVehicle] = useState(true);

    // Form Deslocamento
    const [logDriverId, setLogDriverId] = useState('');
    const [logDate, setLogDate] = useState(() => format(new Date(), 'yyyy-MM-dd'));
    const [logDepKm, setLogDepKm] = useState('');
    const [logArrKm, setLogArrKm] = useState('');
    const [logDest, setLogDest] = useState('');
    const [logObs, setLogObs] = useState('');

    const loadDetails = async () => {
        if (!vehicle) return;
        setLoading(true);
        try {
            const [mList, lList] = await Promise.all([
                maintenanceService.getByVehicle(vehicle.id),
                vehicleLogService.getByVehicle(vehicle.id),
            ]);
            setMaintRecords(mList);
            setLogs(lList);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (!vehicle) return;
        setTab(initialTab);
        setKmAtService(String(vehicle.km || 0));
        setLogDepKm(String(vehicle.km || 0));
        setLogArrKm(String(vehicle.km || 0));
        if (quickOilPreset) {
            setCategory('TROCA_OLEO');
            setLocksVehicle(false);
            setDescription('Troca de óleo do motor e filtro');
        } else {
            setCategory('CORRETIVA');
            setLocksVehicle(true);
            setDescription('');
        }
        setOsNumber('');
        setWorkshop('');
        setCost('');
        loadDetails();
    }, [vehicle?.id, initialTab, quickOilPreset]);

    if (!vehicle) return null;

    const oil = getOilChangeStatus(vehicle);
    const openOrders = maintRecords.filter((m) => m.status === 'ABERTA');
    const closedOrders = maintRecords.filter((m) => m.status !== 'ABERTA');

    const sortedDrivers = [...personnel].sort((a, b) => {
        const dDiff = (b.is_driver ? 1 : 0) - (a.is_driver ? 1 : 0);
        if (dDiff !== 0) return dDiff;
        return `${a.rank} ${a.war_name}`.localeCompare(`${b.rank} ${b.war_name}`);
    });

    const handleRegisterMaintenance = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!canEdit || !description.trim()) return;
        setSaving(true);
        try {
            const isOil = category === 'TROCA_OLEO';
            const shouldLock = !isOil && locksVehicle;
            const parsedKm = kmAtService.trim() !== '' ? Number(kmAtService) || 0 : undefined;

            await maintenanceService.create({
                vehicle_id: vehicle.id,
                date_iso: dateIso,
                category,
                status: shouldLock ? 'ABERTA' : 'CONCLUIDA',
                end_date_iso: shouldLock ? '' : dateIso,
                description: description.trim(),
                workshop: workshop.trim(),
                os_number: osNumber.trim(),
                cost: Number(cost) || 0,
                km_at_service: parsedKm,
                locks_vehicle: shouldLock,
            });

            const vehiclePatch: Partial<Vehicle> = {};
            if (parsedKm !== undefined && parsedKm > (vehicle.km || 0)) {
                vehiclePatch.km = parsedKm;
            }
            if (isOil) {
                vehiclePatch.last_oil_change_km = parsedKm ?? vehicle.km ?? 0;
                vehiclePatch.last_oil_change_date = dateIso;
            }
            if (shouldLock) {
                vehiclePatch.status = 'MANUTENCAO';
                vehiclePatch.maintenance_since = dateIso;
                vehiclePatch.maintenance_reason = description.trim().slice(0, 300);
            }
            if (Object.keys(vehiclePatch).length > 0) {
                await onUpdateVehicle(vehicle.id, vehiclePatch);
            }

            setDescription('');
            setOsNumber('');
            setCost('');
            await loadDetails();
            await onDataChanged();
        } finally {
            setSaving(false);
        }
    };

    const handleFinishOrder = async (order: MaintenanceRecord) => {
        if (!canEdit) return;
        const exitDate = format(new Date(), 'yyyy-MM-dd');
        const nextKmInput = await promptDialog({
            title: 'Concluir Manutenção',
            message: `Informe o KM atual de saída da viatura (atual: ${vehicle.km} km):`,
            defaultValue: String(vehicle.km || 0),
            inputType: 'number',
            confirmLabel: 'Concluir',
            cancelLabel: 'Cancelar',
        });
        if (nextKmInput === null) return;
        const parsedKm = Number(nextKmInput);

        setSaving(true);
        try {
            await maintenanceService.update(order.id, {
                status: 'CONCLUIDA',
                end_date_iso: exitDate,
            });

            const hasOtherOpenLock = openOrders.some((o) => o.id !== order.id && o.locks_vehicle);
            const patch: Partial<Vehicle> = {};
            if (Number.isFinite(parsedKm) && parsedKm >= (vehicle.km || 0)) {
                patch.km = parsedKm;
            }
            if (!hasOtherOpenLock && vehicle.status === 'MANUTENCAO') {
                patch.status = 'DISPONIVEL';
                patch.maintenance_since = '';
                patch.maintenance_reason = '';
            }
            if (order.category === 'TROCA_OLEO') {
                patch.last_oil_change_km = Number.isFinite(parsedKm) ? parsedKm : vehicle.km;
                patch.last_oil_change_date = exitDate;
            }
            if (Object.keys(patch).length > 0) {
                await onUpdateVehicle(vehicle.id, patch);
            }
            await loadDetails();
            await onDataChanged();
        } finally {
            setSaving(false);
        }
    };

    const handleDeleteOrder = async (id: string) => {
        if (!canEdit) return;
        const confirmed = await confirmDialog({
            title: 'Excluir Registro de Manutenção',
            message: 'Excluir este registro de manutenção?',
            confirmLabel: 'Excluir',
            variant: 'danger',
        });
        if (!confirmed) return;
        await maintenanceService.delete(id);
        await loadDetails();
        await onDataChanged();
    };

    const handleRegisterLog = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!canEdit || !logDriverId) {
            toast.warning('Selecione o motorista do deslocamento.');
            return;
        }
        const dep = Number(logDepKm) || 0;
        const arr = Number(logArrKm) || 0;
        if (arr < dep) {
            toast.warning('O KM de chegada não pode ser menor que o KM de saída.');
            return;
        }
        setSaving(true);
        try {
            await vehicleLogService.create({
                vehicle_id: vehicle.id,
                personnel_id: logDriverId,
                date_iso: logDate,
                departure_km: dep,
                arrival_km: arr,
                destination: logDest.trim(),
                observations: logObs.trim(),
            });
            if (arr > (vehicle.km || 0)) {
                await onUpdateVehicle(vehicle.id, { km: arr });
                setLogDepKm(String(arr));
            }
            setLogDest('');
            setLogObs('');
            await loadDetails();
            await onDataChanged();
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[105] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            <div className="card-panel w-full max-w-4xl overflow-hidden animate-fade-in flex flex-col max-h-[92vh]">
                {/* Cabeçalho */}
                <div className="bg-elevated/80 px-6 py-4 border-b border-border flex flex-wrap items-center justify-between gap-3 shrink-0">
                    <div>
                        <h3 className="text-lg font-bold text-foreground flex items-center gap-2">
                            <span>{vehicle.prefix}</span>
                            {vehicle.plate && (
                                <span className="text-xs font-mono px-2 py-0.5 rounded bg-surface border border-border text-secondary">
                                    {vehicle.plate}
                                </span>
                            )}
                            <span className="text-xs font-normal text-secondary">
                                — {VEHICLE_STATUS_LABELS[vehicle.status]}
                            </span>
                        </h3>
                        <p className="text-xs text-secondary mt-0.5">
                            {vehicle.model} • {(vehicle.km || 0).toLocaleString('pt-BR')} km •{' '}
                            {vehicle.ownership === 'LOCADA'
                                ? `Locadora: ${vehicle.rental_company_name || 'N/I'}`
                                : 'Própria (PMPE)'}{' '}
                            • Óleo: {oil.summary}
                        </p>
                    </div>
                    <button onClick={onClose} type="button" className="text-secondary hover:text-foreground cursor-pointer">
                        <X size={20} />
                    </button>
                </div>

                {/* Abas internas */}
                <div className="px-6 pt-3 border-b border-border bg-sidebar flex items-center gap-2 shrink-0">
                    <button
                        type="button"
                        onClick={() => setTab('maintenance')}
                        className={cn(
                            'px-4 py-2 text-xs font-bold border-b-2 transition-colors flex items-center gap-1.5 cursor-pointer',
                            tab === 'maintenance'
                                ? 'border-primary text-primary'
                                : 'border-transparent text-secondary hover:text-foreground'
                        )}
                    >
                        <Wrench size={14} />
                        Manutenções & Troca de Óleo ({maintRecords.length})
                    </button>
                    <button
                        type="button"
                        onClick={() => setTab('logs')}
                        className={cn(
                            'px-4 py-2 text-xs font-bold border-b-2 transition-colors flex items-center gap-1.5 cursor-pointer',
                            tab === 'logs'
                                ? 'border-primary text-primary'
                                : 'border-transparent text-secondary hover:text-foreground'
                        )}
                    >
                        <Navigation size={14} />
                        Diário de Bordo / Deslocamentos ({logs.length})
                    </button>
                    <button
                        type="button"
                        onClick={() => setTab('drivers')}
                        className={cn(
                            'px-4 py-2 text-xs font-bold border-b-2 transition-colors flex items-center gap-1.5 cursor-pointer',
                            tab === 'drivers'
                                ? 'border-primary text-primary'
                                : 'border-transparent text-secondary hover:text-foreground'
                        )}
                    >
                        <Users size={14} />
                        Motoristas ({(vehicle.assigned_driver_ids || []).length})
                    </button>
                </div>

                {/* Conteúdo */}
                <div className="p-6 space-y-6 overflow-y-auto flex-1">
                    {tab === 'drivers' ? (
                        <VehicleDriversPanel
                            vehicle={vehicle}
                            allVehicles={allVehicles}
                            personnel={personnel}
                            canEdit={canEdit}
                            onSaveDrivers={async (vehicleId, nextDriverIds) => {
                                if (onSaveDrivers) {
                                    await onSaveDrivers(vehicleId, nextDriverIds);
                                } else {
                                    await onUpdateVehicle(vehicleId, {
                                        assigned_driver_ids: nextDriverIds,
                                    });
                                    await onDataChanged();
                                }
                            }}
                        />
                    ) : tab === 'maintenance' ? (
                        <>
                            {/* Ordens Abertas */}
                            {openOrders.length > 0 && (
                                <div className="space-y-2">
                                    <h4 className="text-xs font-bold uppercase tracking-wider text-rose-500">
                                        Ordens de Manutenção em Aberto
                                    </h4>
                                    {openOrders.map((o) => {
                                        const days = getDaysStopped(o.date_iso);
                                        return (
                                            <div
                                                key={o.id}
                                                className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                                            >
                                                <div className="space-y-1">
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <span className="badge-pill bg-rose-500 text-white text-[10px] uppercase">
                                                            {MAINTENANCE_CATEGORY_LABELS[o.category || 'CORRETIVA']}
                                                        </span>
                                                        {o.os_number && (
                                                            <span className="font-mono text-xs font-bold text-foreground">
                                                                OS #{o.os_number}
                                                            </span>
                                                        )}
                                                        <span className="text-xs text-rose-500 font-semibold">
                                                            Entrada: {o.date_iso.split('-').reverse().join('/')}{' '}
                                                            {days !== null ? `(${days} dia${days === 1 ? '' : 's'})` : ''}
                                                        </span>
                                                    </div>
                                                    <p className="text-sm font-medium text-foreground">{o.description}</p>
                                                    {o.workshop && (
                                                        <p className="text-xs text-secondary">Oficina / Local: {o.workshop}</p>
                                                    )}
                                                </div>
                                                {canEdit && (
                                                    <button
                                                        type="button"
                                                        disabled={saving}
                                                        onClick={() => handleFinishOrder(o)}
                                                        className="btn-primary bg-emerald-600 hover:bg-emerald-700 text-xs shrink-0"
                                                    >
                                                        <CheckCircle2 size={15} />
                                                        Concluir e Liberar Viatura
                                                    </button>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            )}

                            {/* Formulário Nova Manutenção / Troca de Óleo */}
                            {canEdit && (
                                <form
                                    onSubmit={handleRegisterMaintenance}
                                    className="p-4 rounded-xl bg-elevated/50 border border-border space-y-3"
                                >
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <span className="text-xs font-bold uppercase tracking-wider text-foreground">
                                            Novo Lançamento de Manutenção / Óleo
                                        </span>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setCategory('TROCA_OLEO');
                                                setLocksVehicle(false);
                                                setDescription('Troca de óleo do motor e filtro');
                                                setKmAtService(String(vehicle.km || 0));
                                            }}
                                            className="text-xs font-semibold text-amber-500 hover:underline flex items-center gap-1 cursor-pointer"
                                        >
                                            <Droplets size={13} />
                                            Preencher Troca de Óleo
                                        </button>
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                                        <div>
                                            <label className="block text-[10px] font-bold text-secondary uppercase mb-1">
                                                Categoria
                                            </label>
                                            <select
                                                value={category}
                                                onChange={(e) => {
                                                    const next = e.target.value as MaintenanceCategory;
                                                    setCategory(next);
                                                    if (next === 'TROCA_OLEO') setLocksVehicle(false);
                                                }}
                                                className="input-field w-full text-xs"
                                            >
                                                {(Object.keys(MAINTENANCE_CATEGORY_LABELS) as MaintenanceCategory[]).map(
                                                    (cat) => (
                                                        <option key={cat} value={cat}>
                                                            {MAINTENANCE_CATEGORY_LABELS[cat]}
                                                        </option>
                                                    )
                                                )}
                                            </select>
                                        </div>
                                        <div>
                                            <label className="block text-[10px] font-bold text-secondary uppercase mb-1">
                                                Data
                                            </label>
                                            <input
                                                type="date"
                                                required
                                                value={dateIso}
                                                onChange={(e) => setDateIso(e.target.value)}
                                                className="input-field w-full text-xs"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-[10px] font-bold text-secondary uppercase mb-1">
                                                KM no Serviço
                                            </label>
                                            <input
                                                type="number"
                                                min={0}
                                                value={kmAtService}
                                                onChange={(e) => setKmAtService(e.target.value)}
                                                className="input-field w-full text-xs font-mono"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-[10px] font-bold text-secondary uppercase mb-1">
                                                Nº OS / Chamado
                                            </label>
                                            <input
                                                value={osNumber}
                                                onChange={(e) => setOsNumber(e.target.value)}
                                                placeholder="Opcional"
                                                className="input-field w-full text-xs font-mono"
                                            />
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                        <div className="sm:col-span-2">
                                            <label className="block text-[10px] font-bold text-secondary uppercase mb-1">
                                                Descrição do Serviço / Defeito *
                                            </label>
                                            <input
                                                required
                                                value={description}
                                                onChange={(e) => setDescription(e.target.value)}
                                                placeholder="Descreva o serviço realizado ou problema encontrado..."
                                                className="input-field w-full text-xs"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-[10px] font-bold text-secondary uppercase mb-1">
                                                Oficina / Prestador
                                            </label>
                                            <input
                                                value={workshop}
                                                onChange={(e) => setWorkshop(e.target.value)}
                                                placeholder="Ex: Oficina Locadora / Posto"
                                                className="input-field w-full text-xs"
                                            />
                                        </div>
                                    </div>

                                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                                        <div className="flex flex-wrap items-center gap-4">
                                            <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer">
                                                <input
                                                    type="checkbox"
                                                    checked={category !== 'TROCA_OLEO' && locksVehicle}
                                                    disabled={category === 'TROCA_OLEO'}
                                                    onChange={(e) => setLocksVehicle(e.target.checked)}
                                                    className="accent-rose-500"
                                                />
                                                <span>Abrir OS e marcar viatura como <strong>Parada (Manutenção)</strong></span>
                                            </label>
                                            <div className="flex items-center gap-1.5">
                                                <span className="text-[11px] text-secondary">Custo (R$):</span>
                                                <input
                                                    type="number"
                                                    min={0}
                                                    step="0.01"
                                                    value={cost}
                                                    onChange={(e) => setCost(e.target.value)}
                                                    placeholder="0,00"
                                                    className="input-field w-24 py-1 text-xs font-mono"
                                                />
                                            </div>
                                        </div>

                                        <button type="submit" disabled={saving} className="btn-primary text-xs px-4 py-2">
                                            <Plus size={14} />
                                            {saving ? 'Registrando...' : 'Registrar'}
                                        </button>
                                    </div>
                                </form>
                            )}

                            {/* Histórico Concluído */}
                            <div className="space-y-2">
                                <h4 className="text-xs font-bold uppercase tracking-wider text-secondary">
                                    Histórico de Serviços ({closedOrders.length})
                                </h4>
                                {loading ? (
                                    <p className="text-xs text-secondary italic py-4">Carregando histórico...</p>
                                ) : closedOrders.length === 0 ? (
                                    <p className="text-xs text-secondary italic py-4">
                                        Nenhum serviço concluído registrado para esta viatura.
                                    </p>
                                ) : (
                                    <div className="divide-y divide-border rounded-xl border border-border overflow-hidden">
                                        {closedOrders.map((m) => (
                                            <div
                                                key={m.id}
                                                className="p-3 bg-surface flex items-start justify-between gap-3 text-xs"
                                            >
                                                <div className="space-y-0.5 min-w-0">
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <span className="font-mono font-semibold text-secondary">
                                                            {m.date_iso.split('-').reverse().join('/')}
                                                            {m.end_date_iso && m.end_date_iso !== m.date_iso
                                                                ? ` → ${m.end_date_iso.split('-').reverse().join('/')}`
                                                                : ''}
                                                        </span>
                                                        <span className="badge-pill bg-primary/10 text-primary text-[10px]">
                                                            {MAINTENANCE_CATEGORY_LABELS[m.category || 'CORRETIVA']}
                                                        </span>
                                                        {m.km_at_service !== undefined && (
                                                            <span className="font-mono text-secondary">
                                                                {m.km_at_service.toLocaleString('pt-BR')} km
                                                            </span>
                                                        )}
                                                        {m.os_number && (
                                                            <span className="font-mono text-secondary">OS {m.os_number}</span>
                                                        )}
                                                    </div>
                                                    <div className="font-medium text-foreground">{m.description}</div>
                                                    <div className="text-[11px] text-secondary">
                                                        {m.workshop ? `Oficina: ${m.workshop}` : 'Oficina não informada'}
                                                        {m.cost > 0
                                                            ? ` • Valor: ${m.cost.toLocaleString('pt-BR', {
                                                                  style: 'currency',
                                                                  currency: 'BRL',
                                                              })}`
                                                            : ''}
                                                    </div>
                                                </div>
                                                {canEdit && (
                                                    <button
                                                        type="button"
                                                        onClick={() => handleDeleteOrder(m.id)}
                                                        className="p-1.5 text-secondary hover:text-danger cursor-pointer shrink-0"
                                                        title="Excluir registro"
                                                    >
                                                        <Trash2 size={14} />
                                                    </button>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </>
                    ) : (
                        <>
                            {/* Formulário Diário de Bordo */}
                            {canEdit && (
                                <form
                                    onSubmit={handleRegisterLog}
                                    className="p-4 rounded-xl bg-elevated/50 border border-border space-y-3"
                                >
                                    <span className="text-xs font-bold uppercase tracking-wider text-foreground block">
                                        Registrar Deslocamento (Atualiza KM automaticamente)
                                    </span>
                                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                                        <div className="sm:col-span-2">
                                            <label className="block text-[10px] font-bold text-secondary uppercase mb-1">
                                                Motorista *
                                            </label>
                                            <select
                                                required
                                                value={logDriverId}
                                                onChange={(e) => setLogDriverId(e.target.value)}
                                                className="input-field w-full text-xs"
                                            >
                                                <option value="">Selecione o policial...</option>
                                                {sortedDrivers.map((p) => (
                                                    <option key={p.id} value={p.id}>
                                                        {p.rank} {p.war_name} ({p.id_number})
                                                        {p.is_driver === 1 ? ' [CNH]' : ''}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>
                                        <div>
                                            <label className="block text-[10px] font-bold text-secondary uppercase mb-1">
                                                Data
                                            </label>
                                            <input
                                                type="date"
                                                required
                                                value={logDate}
                                                onChange={(e) => setLogDate(e.target.value)}
                                                className="input-field w-full text-xs"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-[10px] font-bold text-secondary uppercase mb-1">
                                                Destino / Serviço *
                                            </label>
                                            <input
                                                required
                                                value={logDest}
                                                onChange={(e) => setLogDest(e.target.value)}
                                                placeholder="Ex: Patrulhamento / Recife"
                                                className="input-field w-full text-xs"
                                            />
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                                        <div>
                                            <label className="block text-[10px] font-bold text-secondary uppercase mb-1">
                                                KM Saída
                                            </label>
                                            <input
                                                type="number"
                                                min={0}
                                                required
                                                value={logDepKm}
                                                onChange={(e) => setLogDepKm(e.target.value)}
                                                className="input-field w-full text-xs font-mono"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-[10px] font-bold text-secondary uppercase mb-1">
                                                KM Chegada
                                            </label>
                                            <input
                                                type="number"
                                                min={0}
                                                required
                                                value={logArrKm}
                                                onChange={(e) => setLogArrKm(e.target.value)}
                                                className="input-field w-full text-xs font-mono"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-[10px] font-bold text-secondary uppercase mb-1">
                                                Observações
                                            </label>
                                            <input
                                                value={logObs}
                                                onChange={(e) => setLogObs(e.target.value)}
                                                placeholder="Opcional"
                                                className="input-field w-full text-xs"
                                            />
                                        </div>
                                        <button type="submit" disabled={saving} className="btn-primary text-xs py-2">
                                            <Plus size={14} />
                                            Salvar Saída
                                        </button>
                                    </div>
                                </form>
                            )}

                            {/* Tabela de Deslocamentos */}
                            <div className="rounded-xl border border-border overflow-hidden">
                                <div className="overflow-x-auto">
                                    <table className="w-full text-xs text-left">
                                        <thead className="bg-elevated text-secondary uppercase text-[10px] font-bold border-b border-border">
                                            <tr>
                                                <th className="px-3 py-2.5">Data</th>
                                                <th className="px-3 py-2.5">Motorista</th>
                                                <th className="px-3 py-2.5">Destino / Missão</th>
                                                <th className="px-3 py-2.5 text-right">Saída → Chegada</th>
                                                <th className="px-3 py-2.5 text-right">Rodado</th>
                                                {canEdit && <th className="px-3 py-2.5 text-right"></th>}
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-border/50">
                                            {logs.length === 0 ? (
                                                <tr>
                                                    <td colSpan={canEdit ? 6 : 5} className="p-6 text-center text-secondary italic">
                                                        Nenhum deslocamento registrado para esta viatura.
                                                    </td>
                                                </tr>
                                            ) : (
                                                logs.map((l) => {
                                                    const person = l.expand?.personnel;
                                                    const diff = Math.max(0, (l.arrival_km || 0) - (l.departure_km || 0));
                                                    return (
                                                        <tr key={l.id} className="hover:bg-surface-hover/50">
                                                            <td className="px-3 py-2.5 font-mono text-secondary">
                                                                {l.date_iso.split('-').reverse().join('/')}
                                                            </td>
                                                            <td className="px-3 py-2.5 font-semibold text-foreground">
                                                                {person ? `${person.rank} ${person.war_name}` : 'N/I'}
                                                            </td>
                                                            <td className="px-3 py-2.5 text-foreground">
                                                                {l.destination}
                                                                {l.observations && (
                                                                    <div className="text-[10px] text-secondary">{l.observations}</div>
                                                                )}
                                                            </td>
                                                            <td className="px-3 py-2.5 text-right font-mono text-secondary">
                                                                {l.departure_km.toLocaleString('pt-BR')} →{' '}
                                                                {l.arrival_km.toLocaleString('pt-BR')}
                                                            </td>
                                                            <td className="px-3 py-2.5 text-right font-mono font-bold text-primary">
                                                                +{diff.toLocaleString('pt-BR')} km
                                                            </td>
                                                            {canEdit && (
                                                                <td className="px-3 py-2.5 text-right">
                                                                    <button
                                                                        type="button"
                                                                        onClick={async () => {
                                                                            const ok = await confirmDialog({
                                                                                title: 'Excluir Registro de Deslocamento',
                                                                                message: 'Excluir este registro de deslocamento?',
                                                                                confirmLabel: 'Excluir',
                                                                                variant: 'danger',
                                                                            });
                                                                            if (!ok) return;
                                                                            await vehicleLogService.delete(l.id);
                                                                            await loadDetails();
                                                                        }}
                                                                        className="text-secondary hover:text-danger cursor-pointer"
                                                                    >
                                                                        <Trash2 size={13} />
                                                                    </button>
                                                                </td>
                                                            )}
                                                        </tr>
                                                    );
                                                })
                                            )}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        </>
                    )}
                </div>
            </div>
        </div>
    );
};
