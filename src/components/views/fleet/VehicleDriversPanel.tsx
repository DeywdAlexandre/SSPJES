import React, { useMemo, useState } from 'react';
import {
    AlertTriangle,
    ArrowRightLeft,
    Award,
    CheckCircle2,
    CreditCard,
    Search,
    Trash2,
    UserPlus,
    Users,
} from 'lucide-react';
import { cn } from '../../../lib/utils';
import { confirmDialog } from '../../../lib/feedback';
import { getCcveStatus, getCnhStatus } from '../../../logic/driverLogic';
import {
    buildDriverVehicleIndex,
    checkDriverVehicleCnhCompatibility,
} from '../../../logic/driverVehicleLogic';
import { Person, Vehicle, getRankWeight } from '../../../types';

interface VehicleDriversPanelProps {
    vehicle: Vehicle;
    allVehicles: Vehicle[];
    personnel: Person[];
    canEdit: boolean;
    onSaveDrivers: (vehicleId: string, nextDriverIds: string[]) => Promise<void>;
}

export const VehicleDriversPanel: React.FC<VehicleDriversPanelProps> = ({
    vehicle,
    allVehicles,
    personnel,
    canEdit,
    onSaveDrivers,
}) => {
    const [search, setSearch] = useState('');
    const [onlyCompatible, setOnlyCompatible] = useState(true);
    const [saving, setSaving] = useState(false);

    const { driversByVehicleId, vehicleByDriverId } = useMemo(
        () => buildDriverVehicleIndex(allVehicles, personnel),
        [allVehicles, personnel]
    );

    const assignedDrivers = driversByVehicleId.get(vehicle.id) || [];
    const assignedSet = useMemo(
        () => new Set(assignedDrivers.map((d) => d.id)),
        [assignedDrivers]
    );

    const requiredRuleLabel =
        vehicle.vehicle_type === 'MOTOCICLETA'
            ? 'Motocicleta — exige CNH categoria A (ex.: A, AB, AC, AD, AE)'
            : 'Viatura 4 Rodas / Apoio — exige CNH categoria B, C, D ou E';

    const candidates = useMemo(() => {
        const q = search.trim().toLowerCase();

        return personnel
            .filter((p) => {
                const isDriver = p.is_driver === 1 || Boolean(p.is_driver);
                if (!isDriver) return false;
                if (assignedSet.has(p.id)) return false;

                if (onlyCompatible) {
                    const compat = checkDriverVehicleCnhCompatibility(
                        p.cnh_category,
                        vehicle.vehicle_type
                    );
                    if (!compat.compatible) return false;
                }

                if (!q) return true;
                return (
                    (p.war_name || '').toLowerCase().includes(q) ||
                    (p.full_name || '').toLowerCase().includes(q) ||
                    (p.id_number || '').toLowerCase().includes(q) ||
                    (p.cnh_category || '').toLowerCase().includes(q)
                );
            })
            .sort((a, b) => {
                const wDiff = getRankWeight(a.rank) - getRankWeight(b.rank);
                if (wDiff !== 0) return wDiff;
                return (a.war_name || '').localeCompare(b.war_name || '', 'pt-BR');
            });
    }, [personnel, assignedSet, onlyCompatible, vehicle.vehicle_type, search]);

    const handleRemoveDriver = async (driverId: string) => {
        if (!canEdit || saving) return;
        setSaving(true);
        try {
            const nextIds = assignedDrivers
                .filter((d) => d.id !== driverId)
                .map((d) => d.id);
            await onSaveDrivers(vehicle.id, nextIds);
        } finally {
            setSaving(false);
        }
    };

    const handleAddDriver = async (person: Person) => {
        if (!canEdit || saving) return;
        const previousVehicle = vehicleByDriverId.get(person.id);
        const compat = checkDriverVehicleCnhCompatibility(
            person.cnh_category,
            vehicle.vehicle_type
        );

        if (!compat.compatible) {
            const proceed = await confirmDialog({
                title: 'Compatibilidade de CNH',
                message: `Atenção: ${person.rank} ${person.war_name} possui "${compat.reason}". Deseja vincular mesmo assim?`,
                confirmLabel: 'Vincular Mesmo Assim',
                variant: 'warning',
            });
            if (!proceed) return;
        } else if (previousVehicle && previousVehicle.id !== vehicle.id) {
            const proceed = await confirmDialog({
                title: 'Transferir Motorista de Viatura',
                message: `${person.rank} ${person.war_name} já está vinculado à VT ${previousVehicle.prefix} (${previousVehicle.model || 'Sem modelo'}). Ao vincular aqui, ele será movido automaticamente para ${vehicle.prefix}. Confirmar?`,
                confirmLabel: 'Confirmar Transferência',
                variant: 'default',
            });
            if (!proceed) return;
        }

        setSaving(true);
        try {
            const nextIds = [...assignedDrivers.map((d) => d.id), person.id];
            await onSaveDrivers(vehicle.id, nextIds);
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="space-y-6">
            {/* Regra de CNH exigida pelo veículo */}
            <div className="p-3.5 rounded-xl bg-primary/10 border border-primary/20 text-xs flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-semibold text-foreground">
                    <Users size={15} className="text-primary shrink-0" />
                    <span>{requiredRuleLabel}</span>
                </div>
                <span className="text-[11px] font-bold text-primary">
                    {assignedDrivers.length} motorista{assignedDrivers.length === 1 ? '' : 's'} titular{assignedDrivers.length === 1 ? '' : 'es'}
                </span>
            </div>

            {/* Lista de motoristas vinculados */}
            <div className="space-y-2.5">
                <h4 className="text-xs font-bold uppercase tracking-wider text-secondary">
                    Motoristas Titulares Vinculados ({assignedDrivers.length})
                </h4>

                {assignedDrivers.length === 0 ? (
                    <div className="p-6 rounded-xl border border-dashed border-border bg-elevated/30 text-center text-xs text-secondary italic">
                        Nenhum motorista vinculado a esta viatura ainda.
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                        {assignedDrivers.map((driver) => {
                            const isDriverActive = driver.is_driver === 1 || Boolean(driver.is_driver);
                            const cnh = getCnhStatus(driver.cnh_validity);
                            const ccve = getCcveStatus(driver.ccve_status, driver.ccve_validity);
                            const compat = checkDriverVehicleCnhCompatibility(
                                driver.cnh_category,
                                vehicle.vehicle_type
                            );
                            const hasProblem =
                                !isDriverActive || !compat.compatible || cnh.level === 'VENCIDA';

                            return (
                                <div
                                    key={driver.id}
                                    className={cn(
                                        'p-3 rounded-xl border flex items-start justify-between gap-2',
                                        hasProblem
                                            ? 'bg-rose-500/10 border-rose-500/35'
                                            : 'bg-elevated/60 border-border'
                                    )}
                                >
                                    <div className="min-w-0 space-y-1.5">
                                        <div className="flex flex-wrap items-center gap-1.5">
                                            <span className="text-xs font-bold text-foreground">
                                                {driver.rank} {driver.war_name}
                                            </span>
                                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-surface border border-border text-secondary">
                                                {driver.id_number}
                                            </span>
                                            {driver.cnh_category && (
                                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-400 border border-blue-500/30">
                                                    Cat. {driver.cnh_category}
                                                </span>
                                            )}
                                        </div>

                                        <div className="flex flex-wrap items-center gap-2 text-[10px]">
                                            <span
                                                className={cn(
                                                    'inline-flex items-center gap-1 font-semibold',
                                                    cnh.level === 'VENCIDA'
                                                        ? 'text-rose-500'
                                                        : cnh.level === 'ATENCAO'
                                                          ? 'text-amber-500'
                                                          : cnh.level === 'EM_DIA'
                                                            ? 'text-emerald-500'
                                                            : 'text-secondary'
                                                )}
                                            >
                                                <CreditCard size={11} />
                                                CNH: {cnh.label}
                                            </span>
                                            <span
                                                className={cn(
                                                    'inline-flex items-center gap-1 font-semibold',
                                                    ccve.level === 'VENCIDA'
                                                        ? 'text-rose-500'
                                                        : ccve.level === 'ATENCAO' || ccve.level === 'AUSENTE'
                                                          ? 'text-amber-500'
                                                          : ccve.level === 'EM_DIA'
                                                            ? 'text-emerald-500'
                                                            : 'text-secondary'
                                                )}
                                            >
                                                <Award size={11} />
                                                CCVE: {ccve.label}
                                            </span>
                                        </div>

                                        {(!isDriverActive || !compat.compatible) && (
                                            <div className="text-[10px] font-bold text-rose-500 flex items-center gap-1">
                                                <AlertTriangle size={11} className="shrink-0" />
                                                <span>
                                                    {!isDriverActive
                                                        ? 'Policial não está habilitado como motorista ativo'
                                                        : compat.reason}
                                                </span>
                                            </div>
                                        )}
                                    </div>

                                    {canEdit && (
                                        <button
                                            type="button"
                                            disabled={saving}
                                            onClick={() => handleRemoveDriver(driver.id)}
                                            className="p-1.5 rounded-lg text-secondary hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer shrink-0 disabled:opacity-40"
                                            title="Desvincular motorista desta viatura"
                                        >
                                            <Trash2 size={14} />
                                        </button>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* Adicionar motorista à viatura */}
            {canEdit && (
                <div className="p-4 rounded-xl bg-elevated/50 border border-border space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold uppercase tracking-wider text-foreground flex items-center gap-1.5">
                            <UserPlus size={14} className="text-primary" />
                            Adicionar Motorista à Viatura
                        </span>

                        <label className="flex items-center gap-1.5 text-[11px] font-semibold text-secondary cursor-pointer">
                            <input
                                type="checkbox"
                                checked={onlyCompatible}
                                onChange={(e) => setOnlyCompatible(e.target.checked)}
                                className="w-3.5 h-3.5 rounded accent-primary cursor-pointer"
                            />
                            Mostrar apenas CNH compatível
                        </label>
                    </div>

                    <div className="relative">
                        <Search
                            size={14}
                            className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary pointer-events-none"
                        />
                        <input
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Buscar motorista por nome, matrícula ou categoria..."
                            className="input-field pl-9 w-full text-xs"
                        />
                    </div>

                    <div className="max-h-60 overflow-y-auto divide-y divide-border/50 border border-border rounded-xl bg-surface">
                        {candidates.length === 0 ? (
                            <div className="p-5 text-center text-xs text-secondary italic">
                                Nenhum motorista disponível com os filtros atuais.
                            </div>
                        ) : (
                            candidates.slice(0, 40).map((person) => {
                                const previousVehicle = vehicleByDriverId.get(person.id);
                                const compat = checkDriverVehicleCnhCompatibility(
                                    person.cnh_category,
                                    vehicle.vehicle_type
                                );
                                const cnh = getCnhStatus(person.cnh_validity);

                                return (
                                    <div
                                        key={person.id}
                                        className="px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 hover:bg-surface-hover/50"
                                    >
                                        <div className="min-w-0 space-y-0.5">
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                <span className="text-xs font-bold text-foreground">
                                                    {person.rank} {person.war_name}
                                                </span>
                                                <span className="text-[10px] font-mono text-secondary">
                                                    {person.id_number}
                                                </span>
                                                <span
                                                    className={cn(
                                                        'text-[10px] font-bold px-1.5 py-0.5 rounded border',
                                                        compat.compatible
                                                            ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/25'
                                                            : 'bg-rose-500/10 text-rose-500 border-rose-500/30'
                                                    )}
                                                >
                                                    CNH {person.cnh_category || 'N/I'} • {cnh.label}
                                                </span>
                                                {previousVehicle && (
                                                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-500 border border-amber-500/30">
                                                        <ArrowRightLeft size={10} />
                                                        Mover de VT {previousVehicle.prefix}
                                                    </span>
                                                )}
                                            </div>
                                            {!compat.compatible && compat.reason && (
                                                <div className="text-[10px] text-rose-500 font-semibold">
                                                    {compat.reason}
                                                </div>
                                            )}
                                        </div>

                                        <button
                                            type="button"
                                            disabled={saving}
                                            onClick={() => handleAddDriver(person)}
                                            className="btn-secondary text-[11px] py-1 px-2.5 shrink-0 disabled:opacity-40"
                                        >
                                            {previousVehicle ? (
                                                <CheckCircle2 size={12} className="text-amber-500" />
                                            ) : (
                                                <UserPlus size={12} />
                                            )}
                                            {previousVehicle ? 'Mover p/ esta VT' : 'Vincular'}
                                        </button>
                                    </div>
                                );
                            })
                        )}
                    </div>
                </div>
            )}
        </div>
    );
};
