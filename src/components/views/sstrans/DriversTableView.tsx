import React, { useMemo, useState } from 'react';
import { AlertCircle, AlertTriangle, CheckCircle, Save, XCircle } from 'lucide-react';
import { cn } from '../../../lib/utils';
import { getCcveStatus, getCnhStatus } from '../../../logic/driverLogic';
import { checkDriverVehicleCnhCompatibility } from '../../../logic/driverVehicleLogic';
import { Person, Vehicle } from '../../../types';

interface DriversTableViewProps {
    personnel: Person[];
    vehicles: Vehicle[];
    vehicleByDriverId: Map<string, Vehicle>;
    canEdit: boolean;
    onToggleDriver: (person: Person) => Promise<void>;
    onSaveRow: (
        personId: string,
        patch: Partial<Person>,
        targetVehicleId?: string | null
    ) => Promise<void>;
}

interface DriverEditState {
    num: string;
    cat: string;
    val: string;
    bi: string;
    ccveStatus: string;
    ccveVal: string;
    vehicleId: string;
}

export const DriversTableView: React.FC<DriversTableViewProps> = ({
    personnel,
    vehicles,
    vehicleByDriverId,
    canEdit,
    onToggleDriver,
    onSaveRow,
}) => {
    const [edits, setEdits] = useState<Record<string, DriverEditState>>({});
    const [savingId, setSavingId] = useState<string | null>(null);

    const sortedVehicles = useMemo(
        () =>
            [...vehicles]
                .filter((v) => v.is_active !== false)
                .sort((a, b) => String(a.prefix || '').localeCompare(String(b.prefix || ''))),
        [vehicles]
    );

    const vehiclesMap = useMemo(
        () => new Map(sortedVehicles.map((v) => [v.id, v])),
        [sortedVehicles]
    );

    const getInitialEdit = (p: Person): DriverEditState => ({
        num: p.cnh_number || '',
        cat: p.cnh_category || '',
        val: p.cnh_validity || '',
        bi: p.driver_bi_designation || '',
        ccveStatus: p.ccve_status || (p.ccve_validity ? 'ATIVO' : ''),
        ccveVal: p.ccve_validity || '',
        vehicleId: vehicleByDriverId.get(p.id)?.id || '',
    });

    const handleFieldChange = (person: Person, field: keyof DriverEditState, value: string) => {
        setEdits((prev) => {
            const current = prev[person.id] || getInitialEdit(person);
            const next = { ...current, [field]: value };
            if (field === 'ccveStatus' && value !== 'ATIVO' && value !== 'VENCIDO') {
                next.ccveVal = '';
            }
            return { ...prev, [person.id]: next };
        });
    };

    const handleSave = async (person: Person) => {
        const edit = edits[person.id];
        if (!edit) return;
        setSavingId(person.id);
        try {
            await onSaveRow(
                person.id,
                {
                    cnh_number: edit.num.trim(),
                    cnh_category: edit.cat.trim().toUpperCase(),
                    cnh_validity: edit.val,
                    driver_bi_designation: edit.bi.trim(),
                    ccve_status: edit.ccveStatus as Person['ccve_status'],
                    ccve_validity:
                        edit.ccveStatus === 'ATIVO' || edit.ccveStatus === 'VENCIDO'
                            ? edit.ccveVal
                            : '',
                },
                edit.vehicleId || null
            );
            setEdits((prev) => {
                const next = { ...prev };
                delete next[person.id];
                return next;
            });
        } finally {
            setSavingId(null);
        }
    };

    return (
        <div className="card-panel overflow-hidden flex-1 flex flex-col min-h-0">
            <div className="overflow-x-auto overflow-y-auto flex-1 max-h-[68vh]">
                <table className="w-full text-sm text-left min-w-[920px]">
                    <thead className="text-xs text-secondary uppercase bg-elevated/80 sticky top-0 z-10 border-b border-border">
                        <tr>
                            <th className="px-4 py-3 font-bold w-64">Grad/Nome</th>
                            <th className="px-4 py-3 font-bold text-center w-24">Motorista?</th>
                            <th className="px-4 py-3 font-bold">CNH, BI de Designação &amp; CCVE</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-border/50">
                        {personnel.map((person) => {
                            const isDriver = person.is_driver === 1 || Boolean(person.is_driver);
                            const edit = edits[person.id];
                            const hasChanges = Boolean(edit);
                            const isSavingRow = savingId === person.id;

                            const currentNum = edit?.num ?? person.cnh_number ?? '';
                            const currentCat = edit?.cat ?? person.cnh_category ?? '';
                            const currentVal = edit?.val ?? person.cnh_validity ?? '';
                            const currentBi = edit?.bi ?? person.driver_bi_designation ?? '';
                            const currentCcveStatus =
                                edit?.ccveStatus ??
                                person.ccve_status ??
                                (person.ccve_validity ? 'ATIVO' : '');
                            const currentCcveVal = edit?.ccveVal ?? person.ccve_validity ?? '';
                            const currentVehicleId =
                                edit?.vehicleId ?? vehicleByDriverId.get(person.id)?.id ?? '';
                            const selectedVehicle = currentVehicleId
                                ? vehiclesMap.get(currentVehicleId) || vehicleByDriverId.get(person.id) || null
                                : null;

                            const cnhStatus = getCnhStatus(currentVal);
                            const ccveStatus = getCcveStatus(currentCcveStatus, currentCcveVal);
                            const compat =
                                isDriver && selectedVehicle
                                    ? checkDriverVehicleCnhCompatibility(
                                          currentCat,
                                          selectedVehicle.vehicle_type
                                      )
                                    : { compatible: true };

                            return (
                                <tr key={person.id} className="hover:bg-surface-hover transition-colors group">
                                    <td className="px-4 py-3 align-top">
                                        <div className="flex flex-col gap-0.5">
                                            <span
                                                className={cn(
                                                    'font-bold text-xs',
                                                    isDriver ? 'text-foreground' : 'text-secondary'
                                                )}
                                            >
                                                {person.rank} {person.war_name}
                                            </span>
                                            <span className="text-[11px] text-secondary font-mono">
                                                Mat: {person.id_number}
                                            </span>
                                            {isDriver && ccveStatus.level !== 'SEM_INFO' && (
                                                <span
                                                    className={cn(
                                                        'inline-block mt-1 px-1.5 py-0.5 rounded border text-[10px] font-bold w-fit',
                                                        ccveStatus.level === 'VENCIDA' &&
                                                            'bg-danger/10 text-danger border-danger/30',
                                                        (ccveStatus.level === 'ATENCAO' ||
                                                            ccveStatus.level === 'AUSENTE') &&
                                                            'bg-amber-500/15 text-amber-400 border-amber-500/30',
                                                        ccveStatus.level === 'EM_DIA' &&
                                                            'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                                                    )}
                                                >
                                                    CCVE: {ccveStatus.label}
                                                </span>
                                            )}
                                        </div>
                                    </td>

                                    <td className="px-4 py-3 text-center align-top">
                                        <input
                                            type="checkbox"
                                            checked={isDriver}
                                            onChange={() => onToggleDriver(person)}
                                            disabled={!canEdit}
                                            className="w-4 h-4 rounded border-border bg-elevated text-primary focus:ring-primary cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed mt-1"
                                        />
                                    </td>

                                    <td className="px-4 py-2.5 align-top">
                                        {isDriver ? (
                                            <div className="flex flex-wrap items-end gap-2.5 animate-fade-in">
                                                <div className="flex flex-col gap-0.5">
                                                    <span className="text-[10px] text-secondary font-bold uppercase tracking-wider">
                                                        Registro CNH
                                                    </span>
                                                    <input
                                                        type="text"
                                                        value={currentNum}
                                                        onChange={(e) =>
                                                            handleFieldChange(person, 'num', e.target.value)
                                                        }
                                                        disabled={!canEdit || isSavingRow}
                                                        placeholder="Nº CNH"
                                                        className="input-field py-1 px-2.5 text-xs font-mono w-32 disabled:opacity-70"
                                                    />
                                                </div>

                                                <div className="flex flex-col gap-0.5">
                                                    <span className="text-[10px] text-secondary font-bold uppercase tracking-wider">
                                                        Cat.
                                                    </span>
                                                    <input
                                                        type="text"
                                                        value={currentCat}
                                                        onChange={(e) =>
                                                            handleFieldChange(person, 'cat', e.target.value)
                                                        }
                                                        disabled={!canEdit || isSavingRow}
                                                        placeholder="AB"
                                                        className="input-field py-1 px-2 text-xs w-14 text-center uppercase disabled:opacity-70"
                                                        maxLength={4}
                                                    />
                                                </div>

                                                <div className="flex flex-col gap-0.5">
                                                    <span className="text-[10px] text-secondary font-bold uppercase tracking-wider">
                                                        Val. CNH
                                                    </span>
                                                    <div className="flex items-center gap-1.5">
                                                        <input
                                                            type="date"
                                                            value={currentVal}
                                                            onChange={(e) =>
                                                                handleFieldChange(person, 'val', e.target.value)
                                                            }
                                                            disabled={!canEdit || isSavingRow}
                                                            className="input-field py-1 px-2 text-xs w-34 disabled:opacity-70"
                                                        />
                                                        {!hasChanges && currentVal && (
                                                            <span
                                                                className={cn(
                                                                    'flex items-center',
                                                                    cnhStatus.level === 'VENCIDA' && 'text-red-500',
                                                                    cnhStatus.level === 'ATENCAO' && 'text-amber-500',
                                                                    cnhStatus.level === 'EM_DIA' && 'text-emerald-500'
                                                                )}
                                                                title={`CNH ${cnhStatus.label}`}
                                                            >
                                                                {cnhStatus.level === 'VENCIDA' ? (
                                                                    <XCircle size={15} />
                                                                ) : cnhStatus.level === 'ATENCAO' ? (
                                                                    <AlertCircle size={15} />
                                                                ) : (
                                                                    <CheckCircle size={15} />
                                                                )}
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>

                                                <div className="flex flex-col gap-0.5">
                                                    <span className="text-[10px] text-secondary font-bold uppercase tracking-wider">
                                                        BI Designação
                                                    </span>
                                                    <input
                                                        type="text"
                                                        value={currentBi}
                                                        onChange={(e) =>
                                                            handleFieldChange(person, 'bi', e.target.value)
                                                        }
                                                        disabled={!canEdit || isSavingRow}
                                                        placeholder="Ex: 058, 27/03/2024"
                                                        className="input-field py-1 px-2.5 text-xs w-36 disabled:opacity-70"
                                                    />
                                                </div>

                                                <div className="flex flex-col gap-0.5">
                                                    <span className="text-[10px] text-secondary font-bold uppercase tracking-wider">
                                                        CCVE
                                                    </span>
                                                    <div className="flex items-center gap-1.5">
                                                        <select
                                                            value={currentCcveStatus}
                                                            onChange={(e) =>
                                                                handleFieldChange(
                                                                    person,
                                                                    'ccveStatus',
                                                                    e.target.value
                                                                )
                                                            }
                                                            disabled={!canEdit || isSavingRow}
                                                            className="input-field py-1 px-2 text-xs w-28 disabled:opacity-70"
                                                        >
                                                            <option value="">Sem info</option>
                                                            <option value="ATIVO">Com Data</option>
                                                            <option value="VENCIDO">Vencido</option>
                                                            <option value="NAO_TEM">Não tem</option>
                                                            <option value="DESCONHECIDO">Não sabe</option>
                                                        </select>
                                                        {(currentCcveStatus === 'ATIVO' ||
                                                            currentCcveStatus === 'VENCIDO') && (
                                                            <input
                                                                type="date"
                                                                value={currentCcveVal}
                                                                onChange={(e) =>
                                                                    handleFieldChange(
                                                                        person,
                                                                        'ccveVal',
                                                                        e.target.value
                                                                    )
                                                                }
                                                                disabled={!canEdit || isSavingRow}
                                                                className="input-field py-1 px-2 text-xs w-34 disabled:opacity-70"
                                                            />
                                                        )}
                                                    </div>
                                                </div>

                                                <div className="flex flex-col gap-0.5">
                                                    <span className="text-[10px] text-secondary font-bold uppercase tracking-wider">
                                                        Viatura Titular
                                                    </span>
                                                    <div className="flex items-center gap-1.5">
                                                        <select
                                                            value={currentVehicleId}
                                                            onChange={(e) =>
                                                                handleFieldChange(
                                                                    person,
                                                                    'vehicleId',
                                                                    e.target.value
                                                                )
                                                            }
                                                            disabled={!canEdit || isSavingRow}
                                                            className={cn(
                                                                'input-field py-1 px-2 text-xs w-44 disabled:opacity-70',
                                                                !compat.compatible &&
                                                                    'border-rose-500/60 text-rose-400'
                                                            )}
                                                        >
                                                            <option value="">Sem viatura</option>
                                                            {sortedVehicles.map((v) => (
                                                                <option key={v.id} value={v.id}>
                                                                    {v.prefix}
                                                                    {v.model ? ` • ${v.model}` : ''}
                                                                </option>
                                                            ))}
                                                        </select>
                                                        {!compat.compatible && compat.reason && (
                                                            <span
                                                                className="text-rose-500 shrink-0"
                                                                title={compat.reason}
                                                            >
                                                                <AlertTriangle size={15} />
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>

                                                {hasChanges && (
                                                    <button
                                                        type="button"
                                                        disabled={isSavingRow}
                                                        onClick={() => handleSave(person)}
                                                        className="ml-1 inline-flex items-center justify-center p-1.5 bg-primary hover:bg-primary-hover text-white rounded-lg shadow-sm transition-colors cursor-pointer disabled:opacity-50"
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
    );
};
