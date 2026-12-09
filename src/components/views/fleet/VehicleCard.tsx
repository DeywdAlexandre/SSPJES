import React, { useState } from 'react';
import {
    AlertTriangle,
    Building2,
    Car,
    CheckCircle2,
    Droplets,
    Gauge,
    Pencil,
    Shield,
    Users,
    Wrench,
} from 'lucide-react';
import { cn } from '../../../lib/utils';
import { getCnhStatus, getCcveStatus } from '../../../logic/driverLogic';
import { checkDriverVehicleCnhCompatibility } from '../../../logic/driverVehicleLogic';
import { getDaysStopped, getOilChangeStatus } from '../../../logic/fleetLogic';
import {
    MaintenanceRecord,
    Person,
    VEHICLE_STATUS_LABELS,
    VEHICLE_TYPE_LABELS,
    Vehicle,
    VehicleStatus,
} from '../../../types';

interface VehicleCardProps {
    vehicle: Vehicle;
    openOrder?: MaintenanceRecord;
    assignedDrivers?: Person[];
    canEdit: boolean;
    onUpdateKm: (vehicle: Vehicle, nextKm: number) => Promise<void>;
    onQuickChangeStatus: (vehicle: Vehicle, status: VehicleStatus) => Promise<void>;
    onOpenDetails: (
        vehicle: Vehicle,
        initialTab?: 'maintenance' | 'logs' | 'drivers',
        quickOil?: boolean
    ) => void;
    onEdit: (vehicle: Vehicle) => void;
}

const STATUS_BADGE: Record<VehicleStatus, string> = {
    DISPONIVEL: 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30',
    EM_USO: 'bg-blue-500/15 text-blue-500 border-blue-500/30',
    MANUTENCAO: 'bg-rose-500/15 text-rose-500 border-rose-500/30',
    BAIXADA: 'bg-secondary/15 text-secondary border-border',
};

export const VehicleCard: React.FC<VehicleCardProps> = ({
    vehicle,
    openOrder,
    assignedDrivers = [],
    canEdit,
    onUpdateKm,
    onQuickChangeStatus,
    onOpenDetails,
    onEdit,
}) => {
    const [editingKm, setEditingKm] = useState(false);
    const [kmDraft, setKmDraft] = useState(String(vehicle.km || 0));
    const [savingKm, setSavingKm] = useState(false);

    const oil = getOilChangeStatus(vehicle);
    const daysStopped = vehicle.status === 'MANUTENCAO'
        ? getDaysStopped(vehicle.maintenance_since || openOrder?.date_iso)
        : null;

    const driverAlertsCount = assignedDrivers.reduce((acc, d) => {
        const isDriver = d.is_driver === 1 || Boolean(d.is_driver);
        const cnh = getCnhStatus(d.cnh_validity);
        const ccve = getCcveStatus(d.ccve_status, d.ccve_validity);
        const compat = checkDriverVehicleCnhCompatibility(d.cnh_category, vehicle.vehicle_type);
        if (!isDriver || !compat.compatible || cnh.level === 'VENCIDA' || ccve.level === 'VENCIDA') {
            return acc + 1;
        }
        return acc;
    }, 0);

    const handleSaveKm = async (e: React.FormEvent) => {
        e.preventDefault();
        const parsed = Number(kmDraft);
        if (!Number.isFinite(parsed) || parsed < 0) return;
        setSavingKm(true);
        try {
            await onUpdateKm(vehicle, parsed);
            setEditingKm(false);
        } finally {
            setSavingKm(false);
        }
    };

    return (
        <div
            className={cn(
                'card-panel p-5 flex flex-col justify-between gap-4 transition-all hover:border-primary/40',
                vehicle.status === 'MANUTENCAO' && 'border-rose-500/40 bg-rose-500/[0.03]'
            )}
        >
            {/* Topo: Prefixo, Modelo e Semáforo */}
            <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                        <div
                            className={cn(
                                'w-10 h-10 rounded-xl flex items-center justify-center border shrink-0',
                                vehicle.status === 'MANUTENCAO'
                                    ? 'bg-rose-500/15 border-rose-500/30 text-rose-500'
                                    : vehicle.status === 'DISPONIVEL'
                                    ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-500'
                                    : 'bg-primary/10 border-primary/20 text-primary'
                            )}
                        >
                            <Car size={20} />
                        </div>
                        <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                                <h3 className="font-display text-base font-extrabold text-foreground tracking-tight truncate">
                                    {vehicle.prefix}
                                </h3>
                                {vehicle.plate && (
                                    <span className="px-2 py-0.5 rounded bg-elevated border border-border font-mono text-[11px] font-bold text-secondary">
                                        {vehicle.plate}
                                    </span>
                                )}
                            </div>
                            <p className="text-xs text-secondary truncate mt-0.5">
                                {vehicle.model || 'Modelo não informado'}
                                {vehicle.year ? ` • ${vehicle.year}` : ''}
                                {vehicle.vehicle_type ? ` • ${VEHICLE_TYPE_LABELS[vehicle.vehicle_type]}` : ''}
                            </p>
                        </div>
                    </div>

                    <span className={cn('badge-pill border text-[10px] uppercase shrink-0', STATUS_BADGE[vehicle.status])}>
                        {VEHICLE_STATUS_LABELS[vehicle.status]}
                    </span>
                </div>

                {/* Origem / Locadora + Setor */}
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    {vehicle.ownership === 'LOCADA' ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/10 text-amber-500 border border-amber-500/25 font-semibold">
                            <Building2 size={12} />
                            Locadora: {vehicle.rental_company_name || 'Não informada'}
                        </span>
                    ) : (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-primary/10 text-primary border border-primary/20 font-semibold">
                            <Shield size={12} />
                            Própria (PMPE)
                        </span>
                    )}

                    {vehicle.sector && (
                        <span className="px-2.5 py-1 rounded-lg bg-elevated border border-border text-secondary font-medium">
                            Setor: {vehicle.sector}
                        </span>
                    )}
                </div>

                {/* Alerta de viatura parada em manutenção */}
                {vehicle.status === 'MANUTENCAO' && (
                    <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs space-y-1">
                        <div className="flex items-center justify-between gap-2 font-bold text-rose-500">
                            <span className="flex items-center gap-1.5">
                                <Wrench size={13} />
                                {daysStopped !== null
                                    ? `Parada há ${daysStopped} dia${daysStopped === 1 ? '' : 's'}`
                                    : 'Em Manutenção'}
                            </span>
                            {openOrder?.os_number && (
                                <span className="font-mono text-[10px] bg-rose-500/15 px-2 py-0.5 rounded">
                                    OS {openOrder.os_number}
                                </span>
                            )}
                        </div>
                        {(vehicle.maintenance_reason || openOrder?.description) && (
                            <p className="text-foreground/90 text-[11px] leading-snug line-clamp-2">
                                {vehicle.maintenance_reason || openOrder?.description}
                            </p>
                        )}
                        {openOrder?.workshop && (
                            <p className="text-[10px] text-secondary">Oficina: {openOrder.workshop}</p>
                        )}
                    </div>
                )}

                {/* KM Atual + Troca de Óleo */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="p-2.5 rounded-xl bg-elevated/60 border border-border space-y-1">
                        <div className="flex items-center justify-between text-[10px] font-bold uppercase text-secondary">
                            <span className="flex items-center gap-1">
                                <Gauge size={12} className="text-primary" />
                                Odômetro
                            </span>
                            {canEdit && !editingKm && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setKmDraft(String(vehicle.km || 0));
                                        setEditingKm(true);
                                    }}
                                    className="text-primary hover:underline font-semibold cursor-pointer"
                                >
                                    Atualizar
                                </button>
                            )}
                        </div>
                        {editingKm ? (
                            <form onSubmit={handleSaveKm} className="flex items-center gap-1.5">
                                <input
                                    type="number"
                                    min={0}
                                    value={kmDraft}
                                    onChange={(e) => setKmDraft(e.target.value)}
                                    className="input-field py-1 px-2 text-xs font-mono w-full"
                                    autoFocus
                                />
                                <button
                                    type="submit"
                                    disabled={savingKm}
                                    className="btn-primary py-1 px-2 text-[11px]"
                                >
                                    OK
                                </button>
                            </form>
                        ) : (
                            <div className="font-mono text-sm font-bold text-foreground">
                                {(Number(vehicle.km) || 0).toLocaleString('pt-BR')} km
                            </div>
                        )}
                    </div>

                    <div
                        className={cn(
                            'p-2.5 rounded-xl border space-y-1',
                            oil.level === 'VENCIDA'
                                ? 'bg-rose-500/10 border-rose-500/30'
                                : oil.level === 'ATENCAO'
                                ? 'bg-amber-500/10 border-amber-500/30'
                                : oil.level === 'EM_DIA'
                                ? 'bg-emerald-500/10 border-emerald-500/25'
                                : 'bg-elevated/60 border-border'
                        )}
                    >
                        <div className="flex items-center justify-between text-[10px] font-bold uppercase">
                            <span
                                className={cn(
                                    'flex items-center gap-1',
                                    oil.level === 'VENCIDA'
                                        ? 'text-rose-500'
                                        : oil.level === 'ATENCAO'
                                        ? 'text-amber-500'
                                        : oil.level === 'EM_DIA'
                                        ? 'text-emerald-500'
                                        : 'text-secondary'
                                )}
                            >
                                <Droplets size={12} />
                                Troca de Óleo
                            </span>
                            {oil.level === 'VENCIDA' && <AlertTriangle size={12} className="text-rose-500" />}
                            {oil.level === 'EM_DIA' && <CheckCircle2 size={12} className="text-emerald-500" />}
                        </div>
                        <div className="text-[11px] font-semibold text-foreground leading-tight">
                            {oil.level === 'VENCIDA'
                                ? 'Troca Vencida'
                                : oil.level === 'ATENCAO'
                                ? 'Troca Próxima'
                                : oil.level === 'EM_DIA'
                                ? 'Em Dia'
                                : 'Sem registro'}
                        </div>
                        <div className="text-[10px] text-secondary truncate" title={oil.summary}>
                            {oil.summary}
                        </div>
                    </div>
                </div>

                {/* Motoristas Titulares Vinculados */}
                <button
                    type="button"
                    onClick={() => onOpenDetails(vehicle, 'drivers', false)}
                    className={cn(
                        'w-full text-left p-2.5 rounded-xl border transition-colors cursor-pointer space-y-1.5',
                        driverAlertsCount > 0
                            ? 'bg-rose-500/10 border-rose-500/30 hover:border-rose-500/50'
                            : 'bg-elevated/40 border-border hover:border-primary/40'
                    )}
                    title="Clique para gerenciar os motoristas vinculados a esta viatura"
                >
                    <div className="flex items-center justify-between text-[10px] font-bold uppercase">
                        <span className="flex items-center gap-1 text-secondary">
                            <Users size={12} className="text-primary" />
                            Motoristas Titulares ({assignedDrivers.length})
                        </span>
                        {driverAlertsCount > 0 && (
                            <span className="inline-flex items-center gap-1 text-rose-500">
                                <AlertTriangle size={11} />
                                {driverAlertsCount} alerta{driverAlertsCount === 1 ? '' : 's'}
                            </span>
                        )}
                    </div>

                    {assignedDrivers.length === 0 ? (
                        <div className="text-[11px] text-secondary italic">
                            Nenhum motorista vinculado — clique para designar
                        </div>
                    ) : (
                        <div className="flex flex-wrap items-center gap-1">
                            {assignedDrivers.slice(0, 4).map((d) => {
                                const compat = checkDriverVehicleCnhCompatibility(
                                    d.cnh_category,
                                    vehicle.vehicle_type
                                );
                                const isExpired = getCnhStatus(d.cnh_validity).level === 'VENCIDA';
                                const hasIssue =
                                    !Boolean(d.is_driver) || !compat.compatible || isExpired;

                                return (
                                    <span
                                        key={d.id}
                                        className={cn(
                                            'px-2 py-0.5 rounded-md text-[10px] font-semibold border',
                                            hasIssue
                                                ? 'bg-rose-500/15 text-rose-400 border-rose-500/30'
                                                : 'bg-surface text-foreground border-border'
                                        )}
                                    >
                                        {d.rank} {d.war_name}
                                    </span>
                                );
                            })}
                            {assignedDrivers.length > 4 && (
                                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-primary/10 text-primary border border-primary/20">
                                    +{assignedDrivers.length - 4}
                                </span>
                            )}
                        </div>
                    )}
                </button>
            </div>

            {/* Rodapé: Ações */}
            <div className="pt-3 border-t border-border/70 flex flex-wrap items-center justify-between gap-2">
                {canEdit && vehicle.status !== 'BAIXADA' && (
                    <div className="flex items-center gap-1.5">
                        {vehicle.status === 'MANUTENCAO' ? (
                            <button
                                type="button"
                                onClick={() => onOpenDetails(vehicle, 'maintenance')}
                                className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-500 border border-emerald-500/25 text-[11px] font-bold cursor-pointer"
                            >
                                Dar Baixa / Ativar
                            </button>
                        ) : (
                            <button
                                type="button"
                                onClick={() =>
                                    onQuickChangeStatus(
                                        vehicle,
                                        vehicle.status === 'EM_USO' ? 'DISPONIVEL' : 'EM_USO'
                                    )
                                }
                                className="px-2.5 py-1.5 rounded-lg bg-surface hover:bg-surface-hover text-secondary hover:text-foreground border border-border text-[11px] font-semibold cursor-pointer"
                            >
                                {vehicle.status === 'EM_USO' ? 'Marcar Disponível' : 'Marcar Em Uso'}
                            </button>
                        )}
                    </div>
                )}

                <div className="flex items-center gap-1.5 ml-auto">
                    {canEdit && (
                        <button
                            type="button"
                            onClick={() => onOpenDetails(vehicle, 'maintenance', true)}
                            className="btn-secondary text-[11px] py-1.5 px-2.5 text-amber-500 border-amber-500/25 hover:bg-amber-500/10"
                            title="Registrar troca de óleo rápida"
                        >
                            <Droplets size={13} />
                            Óleo
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={() => onOpenDetails(vehicle, 'maintenance', false)}
                        className="btn-secondary text-[11px] py-1.5 px-2.5"
                    >
                        <Wrench size={13} />
                        Detalhes
                    </button>
                    {canEdit && (
                        <button
                            type="button"
                            onClick={() => onEdit(vehicle)}
                            className="btn-secondary p-1.5"
                            title="Editar cadastro da viatura"
                        >
                            <Pencil size={13} />
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
};
