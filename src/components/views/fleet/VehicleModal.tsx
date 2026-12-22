import React, { useEffect, useState } from 'react';
import { Building2, Car, Plus, Trash2, X } from 'lucide-react';
import { format } from 'date-fns';
import { cn } from '../../../lib/utils';
import { toast } from '../../../lib/feedback';
import {
    RentalCompany,
    VEHICLE_STATUS_LABELS,
    VEHICLE_TYPE_LABELS,
    Vehicle,
    VehicleOwnership,
    VehicleStatus,
    VehicleType,
} from '../../../types';

interface VehicleModalProps {
    isOpen: boolean;
    vehicle: Vehicle | null;
    rentalCompanies: RentalCompany[];
    onClose: () => void;
    onSave: (data: Partial<Vehicle>, existingId?: string) => Promise<void>;
    onDelete?: (vehicle: Vehicle) => Promise<void>;
    onOpenRentalCompanies: () => void;
}

export const VehicleModal: React.FC<VehicleModalProps> = ({
    isOpen,
    vehicle,
    rentalCompanies,
    onClose,
    onSave,
    onDelete,
    onOpenRentalCompanies,
}) => {
    const [prefix, setPrefix] = useState('');
    const [plate, setPlate] = useState('');
    const [model, setModel] = useState('');
    const [year, setYear] = useState('');
    const [vehicleType, setVehicleType] = useState<VehicleType>('VIATURA');
    const [sector, setSector] = useState('');
    const [ownership, setOwnership] = useState<VehicleOwnership>('LOCADA');
    const [rentalCompanyId, setRentalCompanyId] = useState('');
    const [rentalCompanyName, setRentalCompanyName] = useState('');
    const [status, setStatus] = useState<VehicleStatus>('DISPONIVEL');
    const [km, setKm] = useState('0');
    const [fuelLevel, setFuelLevel] = useState('CHEIO');
    const [oilIntervalKm, setOilIntervalKm] = useState('10000');
    const [oilIntervalMonths, setOilIntervalMonths] = useState('6');
    const [lastOilKm, setLastOilKm] = useState('');
    const [lastOilDate, setLastOilDate] = useState('');
    const [maintenanceSince, setMaintenanceSince] = useState('');
    const [maintenanceReason, setMaintenanceReason] = useState('');
    const [notes, setNotes] = useState('');
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (!isOpen) return;
        if (vehicle) {
            setPrefix(vehicle.prefix || '');
            setPlate(vehicle.plate || '');
            setModel(vehicle.model || '');
            setYear(vehicle.year || '');
            setVehicleType(vehicle.vehicle_type || 'VIATURA');
            setSector(vehicle.sector || '');
            setOwnership(vehicle.ownership || 'PROPRIA');
            setRentalCompanyId(vehicle.rental_company_id || '');
            setRentalCompanyName(vehicle.rental_company_name || '');
            setStatus(vehicle.status || 'DISPONIVEL');
            setKm(String(vehicle.km ?? 0));
            setFuelLevel(vehicle.fuel_level || 'CHEIO');
            setOilIntervalKm(String(vehicle.oil_change_interval_km ?? 10000));
            setOilIntervalMonths(String(vehicle.oil_change_interval_months ?? 6));
            setLastOilKm(
                vehicle.last_oil_change_km !== undefined && vehicle.last_oil_change_km !== null
                    ? String(vehicle.last_oil_change_km)
                    : ''
            );
            setLastOilDate(vehicle.last_oil_change_date || '');
            setMaintenanceSince(vehicle.maintenance_since || '');
            setMaintenanceReason(vehicle.maintenance_reason || '');
            setNotes(vehicle.notes || '');
        } else {
            setPrefix('');
            setPlate('');
            setModel('');
            setYear('');
            setVehicleType('VIATURA');
            setSector('');
            setOwnership(rentalCompanies.length > 0 ? 'LOCADA' : 'PROPRIA');
            setRentalCompanyId(rentalCompanies[0]?.id || '');
            setRentalCompanyName(rentalCompanies[0]?.name || '');
            setStatus('DISPONIVEL');
            setKm('0');
            setFuelLevel('CHEIO');
            setOilIntervalKm('10000');
            setOilIntervalMonths('6');
            setLastOilKm('');
            setLastOilDate('');
            setMaintenanceSince('');
            setMaintenanceReason('');
            setNotes('');
        }
    }, [isOpen, vehicle, rentalCompanies]);

    if (!isOpen) return null;

    const handleSelectCompany = (id: string) => {
        setRentalCompanyId(id);
        const found = rentalCompanies.find((c) => c.id === id);
        setRentalCompanyName(found ? found.name : '');
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!prefix.trim()) {
            toast.warning('Informe o prefixo da viatura (ex: M-901, VTR-01).');
            return;
        }
        if (ownership === 'LOCADA' && !rentalCompanyName.trim()) {
            toast.warning('Selecione ou informe o nome da locadora da viatura.');
            return;
        }

        setSaving(true);
        try {
            const payload: Partial<Vehicle> = {
                prefix: prefix.trim().toUpperCase(),
                plate: plate.trim().toUpperCase(),
                model: model.trim(),
                year: year.trim(),
                vehicle_type: vehicleType,
                sector: sector.trim(),
                ownership,
                rental_company_id: ownership === 'LOCADA' ? rentalCompanyId : '',
                rental_company_name: ownership === 'LOCADA' ? rentalCompanyName.trim() : '',
                status,
                km: Number(km) || 0,
                fuel_level: fuelLevel,
                oil_change_interval_km: Number(oilIntervalKm) || 0,
                oil_change_interval_months: Number(oilIntervalMonths) || 0,
                last_oil_change_date: lastOilDate,
                maintenance_since:
                    status === 'MANUTENCAO'
                        ? maintenanceSince || format(new Date(), 'yyyy-MM-dd')
                        : '',
                maintenance_reason: status === 'MANUTENCAO' ? maintenanceReason.trim() : '',
                notes: notes.trim(),
            };

            if (lastOilKm.trim() !== '') {
                payload.last_oil_change_km = Number(lastOilKm) || 0;
            }

            await onSave(payload, vehicle?.id);
            onClose();
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            <div className="card-panel w-full max-w-2xl overflow-hidden animate-fade-in flex flex-col max-h-[92vh]">
                <div className="bg-elevated/80 px-6 py-4 border-b border-border flex items-center justify-between shrink-0">
                    <h3 className="text-lg font-bold text-foreground flex items-center gap-2">
                        <Car size={20} className="text-primary" />
                        <span>{vehicle ? `Editar Viatura — ${vehicle.prefix}` : 'Cadastrar Nova Viatura'}</span>
                    </h3>
                    <button onClick={onClose} type="button" className="text-secondary hover:text-foreground cursor-pointer">
                        <X size={20} />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="p-6 space-y-5 overflow-y-auto">
                    {/* Identificação */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div>
                            <label className="block text-[11px] font-bold text-secondary uppercase mb-1">
                                Prefixo *
                            </label>
                            <input
                                required
                                value={prefix}
                                onChange={(e) => setPrefix(e.target.value)}
                                placeholder="Ex: GT-901"
                                className="input-field w-full uppercase font-bold"
                            />
                        </div>
                        <div>
                            <label className="block text-[11px] font-bold text-secondary uppercase mb-1">
                                Placa
                            </label>
                            <input
                                value={plate}
                                onChange={(e) => setPlate(e.target.value)}
                                placeholder="Ex: RZU-1A23"
                                className="input-field w-full uppercase font-mono"
                            />
                        </div>
                        <div>
                            <label className="block text-[11px] font-bold text-secondary uppercase mb-1">
                                Tipo
                            </label>
                            <select
                                value={vehicleType}
                                onChange={(e) => {
                                    const next = e.target.value as VehicleType;
                                    setVehicleType(next);
                                    if (!vehicle && next === 'MOTOCICLETA' && oilIntervalKm === '10000') {
                                        setOilIntervalKm('2000');
                                    }
                                }}
                                className="input-field w-full"
                            >
                                {(Object.keys(VEHICLE_TYPE_LABELS) as VehicleType[]).map((t) => (
                                    <option key={t} value={t}>
                                        {VEHICLE_TYPE_LABELS[t]}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div className="sm:col-span-2">
                            <label className="block text-[11px] font-bold text-secondary uppercase mb-1">
                                Modelo / Marca
                            </label>
                            <input
                                value={model}
                                onChange={(e) => setModel(e.target.value)}
                                placeholder="Ex: Renault Duster / Toyota Hilux / XRE 300"
                                className="input-field w-full"
                            />
                        </div>
                        <div>
                            <label className="block text-[11px] font-bold text-secondary uppercase mb-1">
                                Ano
                            </label>
                            <input
                                value={year}
                                onChange={(e) => setYear(e.target.value)}
                                placeholder="Ex: 2024"
                                className="input-field w-full font-mono"
                            />
                        </div>
                    </div>

                    {/* Vínculo / Locadora e Setor */}
                    <div className="p-4 rounded-xl bg-elevated/50 border border-border space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-bold text-foreground uppercase tracking-wider flex items-center gap-1.5">
                                <Building2 size={14} className="text-primary" />
                                Vínculo & Locadora
                            </span>
                            <button
                                type="button"
                                onClick={onOpenRentalCompanies}
                                className="text-xs font-semibold text-primary hover:underline flex items-center gap-1 cursor-pointer"
                            >
                                <Plus size={13} />
                                Gerenciar Locadoras
                            </button>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                            <button
                                type="button"
                                onClick={() => setOwnership('LOCADA')}
                                className={cn(
                                    'py-2 px-3 rounded-lg border text-xs font-semibold transition-all cursor-pointer',
                                    ownership === 'LOCADA'
                                        ? 'bg-amber-500/15 border-amber-500 text-amber-500'
                                        : 'bg-surface border-border text-secondary hover:border-primary'
                                )}
                            >
                                Viatura Locada
                            </button>
                            <button
                                type="button"
                                onClick={() => setOwnership('PROPRIA')}
                                className={cn(
                                    'py-2 px-3 rounded-lg border text-xs font-semibold transition-all cursor-pointer',
                                    ownership === 'PROPRIA'
                                        ? 'bg-primary/15 border-primary text-primary'
                                        : 'bg-surface border-border text-secondary hover:border-primary'
                                )}
                            >
                                Própria (PMPE)
                            </button>
                        </div>

                        {ownership === 'LOCADA' && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-[11px] font-bold text-secondary uppercase mb-1">
                                        Locadora Cadastrada
                                    </label>
                                    <select
                                        value={rentalCompanyId}
                                        onChange={(e) => handleSelectCompany(e.target.value)}
                                        className="input-field w-full"
                                    >
                                        <option value="">Selecionar ou digitar ao lado...</option>
                                        {rentalCompanies.map((c) => (
                                            <option key={c.id} value={c.id}>
                                                {c.name}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-[11px] font-bold text-secondary uppercase mb-1">
                                        Nome da Locadora *
                                    </label>
                                    <input
                                        value={rentalCompanyName}
                                        onChange={(e) => {
                                            setRentalCompanyName(e.target.value);
                                            if (rentalCompanyId) setRentalCompanyId('');
                                        }}
                                        placeholder="Ex: Localiza / CS Brasil / Movida"
                                        className="input-field w-full"
                                    />
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Situação Operacional e Odômetro */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div>
                            <label className="block text-[11px] font-bold text-secondary uppercase mb-1">
                                Situação Atual
                            </label>
                            <select
                                value={status}
                                onChange={(e) => {
                                    const next = e.target.value as VehicleStatus;
                                    setStatus(next);
                                    if (next === 'MANUTENCAO' && !maintenanceSince) {
                                        setMaintenanceSince(format(new Date(), 'yyyy-MM-dd'));
                                    }
                                }}
                                className="input-field w-full"
                            >
                                {(Object.keys(VEHICLE_STATUS_LABELS) as VehicleStatus[]).map((st) => (
                                    <option key={st} value={st}>
                                        {VEHICLE_STATUS_LABELS[st]}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className="block text-[11px] font-bold text-secondary uppercase mb-1">
                                Setor / Emprego
                            </label>
                            <input
                                value={sector}
                                onChange={(e) => setSector(e.target.value)}
                                placeholder="Ex: GT Sede / Rural / ROCAM"
                                className="input-field w-full"
                            />
                        </div>
                        <div>
                            <label className="block text-[11px] font-bold text-secondary uppercase mb-1">
                                KM Atual
                            </label>
                            <input
                                type="number"
                                min={0}
                                value={km}
                                onChange={(e) => setKm(e.target.value)}
                                className="input-field w-full font-mono"
                            />
                        </div>
                    </div>

                    {status === 'MANUTENCAO' && (
                        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/25 grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                                <label className="block text-[11px] font-bold text-rose-500 uppercase mb-1">
                                    Parada Desde
                                </label>
                                <input
                                    type="date"
                                    value={maintenanceSince}
                                    onChange={(e) => setMaintenanceSince(e.target.value)}
                                    className="input-field w-full"
                                />
                            </div>
                            <div className="sm:col-span-2">
                                <label className="block text-[11px] font-bold text-rose-500 uppercase mb-1">
                                    Motivo / Problema
                                </label>
                                <input
                                    value={maintenanceReason}
                                    onChange={(e) => setMaintenanceReason(e.target.value)}
                                    placeholder="Ex: Embreagem / Aguardando peça na oficina"
                                    className="input-field w-full"
                                />
                            </div>
                        </div>
                    )}

                    {/* Controle de Troca de Óleo */}
                    <div className="p-4 rounded-xl bg-elevated/50 border border-border space-y-3">
                        <span className="text-xs font-bold text-foreground uppercase tracking-wider block">
                            Parâmetros da Troca de Óleo
                        </span>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                            <div>
                                <label className="block text-[10px] font-bold text-secondary uppercase mb-1">
                                    Intervalo (KM)
                                </label>
                                <input
                                    type="number"
                                    min={0}
                                    value={oilIntervalKm}
                                    onChange={(e) => setOilIntervalKm(e.target.value)}
                                    className="input-field w-full font-mono text-xs"
                                />
                            </div>
                            <div>
                                <label className="block text-[10px] font-bold text-secondary uppercase mb-1">
                                    Intervalo (Meses)
                                </label>
                                <input
                                    type="number"
                                    min={0}
                                    value={oilIntervalMonths}
                                    onChange={(e) => setOilIntervalMonths(e.target.value)}
                                    className="input-field w-full font-mono text-xs"
                                />
                            </div>
                            <div>
                                <label className="block text-[10px] font-bold text-secondary uppercase mb-1">
                                    KM Última Troca
                                </label>
                                <input
                                    type="number"
                                    min={0}
                                    value={lastOilKm}
                                    onChange={(e) => setLastOilKm(e.target.value)}
                                    placeholder="Opcional"
                                    className="input-field w-full font-mono text-xs"
                                />
                            </div>
                            <div>
                                <label className="block text-[10px] font-bold text-secondary uppercase mb-1">
                                    Data Última Troca
                                </label>
                                <input
                                    type="date"
                                    value={lastOilDate}
                                    onChange={(e) => setLastOilDate(e.target.value)}
                                    className="input-field w-full text-xs"
                                />
                            </div>
                        </div>
                    </div>

                    <div>
                        <label className="block text-[11px] font-bold text-secondary uppercase mb-1">
                            Observações Gerais
                        </label>
                        <textarea
                            rows={2}
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                            placeholder="Avarias prévias, equipamento embarcado, tombamento..."
                            className="input-field w-full resize-none"
                        />
                    </div>

                    <div className="pt-4 border-t border-border flex flex-wrap items-center justify-between gap-3">
                        {vehicle && onDelete ? (
                            <button
                                type="button"
                                onClick={async () => {
                                    await onDelete(vehicle);
                                    onClose();
                                }}
                                className="btn-secondary text-danger border-danger/25 hover:bg-danger/10 text-xs"
                            >
                                <Trash2 size={14} />
                                Mover p/ Lixeira
                            </button>
                        ) : (
                            <div />
                        )}

                        <div className="flex items-center gap-2 ml-auto">
                            <button type="button" onClick={onClose} className="btn-secondary px-4">
                                Cancelar
                            </button>
                            <button type="submit" disabled={saving} className="btn-primary px-5">
                                {saving ? 'Salvando...' : vehicle ? 'Salvar Alterações' : 'Cadastrar Viatura'}
                            </button>
                        </div>
                    </div>
                </form>
            </div>
        </div>
    );
};
