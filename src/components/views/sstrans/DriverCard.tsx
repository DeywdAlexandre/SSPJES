import React from 'react';
import {
    AlertTriangle,
    Award,
    Bike,
    Car,
    CheckCircle2,
    CreditCard,
    FileBadge2,
    Pencil,
    Power,
    ShieldCheck,
    Truck,
    UserPlus,
} from 'lucide-react';
import { cn } from '../../../lib/utils';
import { formatIsoToBr, getCcveStatus, getCnhStatus } from '../../../logic/driverLogic';
import { checkDriverVehicleCnhCompatibility } from '../../../logic/driverVehicleLogic';
import { Person, Vehicle } from '../../../types';

interface DriverCardProps {
    person: Person;
    assignedVehicle?: Vehicle | null;
    canEdit: boolean;
    onEdit: (person: Person) => void;
    onEnableAndEdit: (person: Person) => void;
    onToggleDriver: (person: Person) => void;
}

export const DriverCard: React.FC<DriverCardProps> = ({
    person,
    assignedVehicle = null,
    canEdit,
    onEdit,
    onEnableAndEdit,
    onToggleDriver,
}) => {
    const isDriver = person.is_driver === 1 || Boolean(person.is_driver);
    const cnh = getCnhStatus(person.cnh_validity);
    const ccve = getCcveStatus(person.ccve_status, person.ccve_validity);
    const vehicleCompat =
        isDriver && assignedVehicle
            ? checkDriverVehicleCnhCompatibility(
                  person.cnh_category,
                  assignedVehicle.vehicle_type
              )
            : { compatible: true };

    const hasExpired =
        (isDriver && (cnh.level === 'VENCIDA' || ccve.level === 'VENCIDA')) ||
        !vehicleCompat.compatible;
    const hasAttention =
        isDriver &&
        !hasExpired &&
        (cnh.level === 'ATENCAO' || cnh.level === 'SEM_INFO' || ccve.level === 'ATENCAO' || ccve.level === 'AUSENTE');
    const allOk =
        isDriver && cnh.level === 'EM_DIA' && ccve.level === 'EM_DIA' && vehicleCompat.compatible;

    const biText = (person.driver_bi_designation || '').trim();
    const isDispensadoBi = /\bDISPENSAD[OA]\b/i.test(biText);

    return (
        <div
            className={cn(
                'card-panel p-5 flex flex-col justify-between gap-4 transition-all hover:border-primary/40',
                hasExpired && 'border-rose-500/40 bg-rose-500/[0.03]',
                !hasExpired && hasAttention && 'border-amber-500/30',
                !isDriver && 'opacity-80'
            )}
        >
            {/* Topo: Ícone, Graduação/Nome, Matrícula e Badge CNH */}
            <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                        <div
                            className={cn(
                                'w-10 h-10 rounded-xl flex items-center justify-center border shrink-0',
                                !isDriver
                                    ? 'bg-elevated border-border text-secondary'
                                    : hasExpired
                                      ? 'bg-rose-500/15 border-rose-500/30 text-rose-500'
                                      : allOk
                                        ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-500'
                                        : hasAttention
                                          ? 'bg-amber-500/15 border-amber-500/30 text-amber-500'
                                          : 'bg-primary/10 border-primary/20 text-primary'
                            )}
                        >
                            <Truck size={20} />
                        </div>

                        <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                                <h3 className="font-display text-sm font-extrabold text-foreground tracking-tight truncate">
                                    {person.rank} {person.war_name}
                                </h3>
                                <span className="px-2 py-0.5 rounded bg-elevated border border-border font-mono text-[10px] font-bold text-secondary shrink-0">
                                    {person.id_number}
                                </span>
                            </div>
                            <p className="text-[11px] text-secondary truncate mt-0.5">
                                {person.full_name && person.full_name !== person.war_name
                                    ? person.full_name
                                    : person.role || 'Efetivo 9ª CIPM'}
                            </p>
                        </div>
                    </div>

                    {isDriver ? (
                        <span className="badge-pill border text-[10px] uppercase shrink-0 bg-blue-500/15 text-blue-400 border-blue-500/30 font-bold">
                            {person.cnh_category?.trim()
                                ? `CNH ${person.cnh_category.trim().toUpperCase()}`
                                : 'Motorista'}
                        </span>
                    ) : (
                        <span className="badge-pill border text-[10px] uppercase shrink-0 bg-elevated text-secondary border-border">
                            Não Motorista
                        </span>
                    )}
                </div>

                {/* BI Designação + Viatura Titular */}
                {(biText || isDriver || assignedVehicle) && (
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        {assignedVehicle ? (
                            <span
                                className={cn(
                                    'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-bold',
                                    !vehicleCompat.compatible
                                        ? 'bg-rose-500/15 text-rose-400 border-rose-500/35'
                                        : assignedVehicle.vehicle_type === 'MOTOCICLETA'
                                          ? 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                                          : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/25'
                                )}
                                title={
                                    assignedVehicle.plate
                                        ? `Placa ${assignedVehicle.plate}`
                                        : 'Viatura titular vinculada'
                                }
                            >
                                {assignedVehicle.vehicle_type === 'MOTOCICLETA' ? (
                                    <Bike size={12} />
                                ) : (
                                    <Car size={12} />
                                )}
                                VT {assignedVehicle.prefix}
                                {assignedVehicle.model ? ` • ${assignedVehicle.model}` : ''}
                            </span>
                        ) : (
                            isDriver && (
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-dashed border-border text-secondary font-medium">
                                    Sem viatura titular
                                </span>
                            )
                        )}

                        {biText && (
                            <span
                                className={cn(
                                    'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-semibold',
                                    isDispensadoBi
                                        ? 'bg-rose-500/10 text-rose-400 border-rose-500/30'
                                        : 'bg-primary/10 text-primary border-primary/20'
                                )}
                            >
                                <FileBadge2 size={12} />
                                BI Designação: {biText}
                            </span>
                        )}
                    </div>
                )}

                {!vehicleCompat.compatible && vehicleCompat.reason && (
                    <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/35 text-rose-400 text-[11px] font-semibold flex items-center gap-2">
                        <AlertTriangle size={14} className="shrink-0" />
                        <span>{vehicleCompat.reason}</span>
                    </div>
                )}

                {/* Grid de Documentos (CNH + CCVE) */}
                {isDriver ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {/* CNH */}
                        <div
                            className={cn(
                                'p-2.5 rounded-xl border space-y-1',
                                cnh.level === 'VENCIDA'
                                    ? 'bg-rose-500/10 border-rose-500/30'
                                    : cnh.level === 'ATENCAO'
                                      ? 'bg-amber-500/10 border-amber-500/30'
                                      : cnh.level === 'EM_DIA'
                                        ? 'bg-emerald-500/10 border-emerald-500/25'
                                        : 'bg-elevated/60 border-border'
                            )}
                        >
                            <div className="flex items-center justify-between text-[10px] font-bold uppercase">
                                <span
                                    className={cn(
                                        'flex items-center gap-1',
                                        cnh.level === 'VENCIDA'
                                            ? 'text-rose-500'
                                            : cnh.level === 'ATENCAO'
                                              ? 'text-amber-500'
                                              : cnh.level === 'EM_DIA'
                                                ? 'text-emerald-500'
                                                : 'text-secondary'
                                    )}
                                >
                                    <CreditCard size={12} />
                                    CNH
                                </span>
                                {cnh.level === 'VENCIDA' && <AlertTriangle size={12} className="text-rose-500" />}
                                {cnh.level === 'EM_DIA' && <CheckCircle2 size={12} className="text-emerald-500" />}
                            </div>
                            <div className="text-[11px] font-bold text-foreground leading-tight">
                                {cnh.label}
                            </div>
                            <div className="text-[10px] text-secondary font-mono truncate">
                                {person.cnh_number ? `Reg. ${person.cnh_number}` : 'Reg. não inf.'}
                                {person.cnh_validity ? ` • ${formatIsoToBr(person.cnh_validity)}` : ''}
                            </div>
                        </div>

                        {/* CCVE */}
                        <div
                            className={cn(
                                'p-2.5 rounded-xl border space-y-1',
                                ccve.level === 'VENCIDA'
                                    ? 'bg-rose-500/10 border-rose-500/30'
                                    : ccve.level === 'ATENCAO' || ccve.level === 'AUSENTE'
                                      ? 'bg-amber-500/10 border-amber-500/30'
                                      : ccve.level === 'EM_DIA'
                                        ? 'bg-emerald-500/10 border-emerald-500/25'
                                        : 'bg-elevated/60 border-border'
                            )}
                        >
                            <div className="flex items-center justify-between text-[10px] font-bold uppercase">
                                <span
                                    className={cn(
                                        'flex items-center gap-1',
                                        ccve.level === 'VENCIDA'
                                            ? 'text-rose-500'
                                            : ccve.level === 'ATENCAO' || ccve.level === 'AUSENTE'
                                              ? 'text-amber-500'
                                              : ccve.level === 'EM_DIA'
                                                ? 'text-emerald-500'
                                                : 'text-secondary'
                                    )}
                                >
                                    <Award size={12} />
                                    CCVE
                                </span>
                                {ccve.level === 'VENCIDA' && <AlertTriangle size={12} className="text-rose-500" />}
                                {ccve.level === 'EM_DIA' && <ShieldCheck size={12} className="text-emerald-500" />}
                            </div>
                            <div className="text-[11px] font-bold text-foreground leading-tight">
                                {ccve.label}
                            </div>
                            <div className="text-[10px] text-secondary truncate">
                                {ccve.detail}
                            </div>
                        </div>
                    </div>
                ) : (
                    <div className="p-3 rounded-xl border border-dashed border-border bg-elevated/30 text-xs text-secondary italic">
                        Policial não habilitado como motorista no sistema.
                    </div>
                )}
            </div>

            {/* Rodapé de Ações */}
            <div className="pt-3 border-t border-border/70 flex flex-wrap items-center justify-between gap-2">
                {canEdit ? (
                    isDriver ? (
                        <>
                            <button
                                type="button"
                                onClick={() => onEdit(person)}
                                className="btn-secondary text-xs py-1.5 px-3 flex-1"
                            >
                                <Pencil size={13} />
                                Editar CNH / CCVE
                            </button>
                            <button
                                type="button"
                                onClick={() => onToggleDriver(person)}
                                className="px-2.5 py-1.5 rounded-lg border border-border text-xs font-semibold text-secondary hover:text-rose-400 hover:border-rose-500/40 hover:bg-rose-500/10 transition-colors inline-flex items-center gap-1 cursor-pointer"
                                title="Desabilitar motorista"
                            >
                                <Power size={13} />
                                Desabilitar
                            </button>
                        </>
                    ) : (
                        <button
                            type="button"
                            onClick={() => onEnableAndEdit(person)}
                            className="btn-primary text-xs py-1.5 px-3 w-full"
                        >
                            <UserPlus size={14} />
                            Habilitar como Motorista
                        </button>
                    )
                ) : (
                    <span className="text-[11px] text-secondary italic">Somente leitura</span>
                )}
            </div>
        </div>
    );
};
