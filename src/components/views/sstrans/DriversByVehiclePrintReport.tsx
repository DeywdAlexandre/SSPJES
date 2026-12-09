import React, { useMemo, useState } from 'react';
import { format } from 'date-fns';
import { Printer, X } from 'lucide-react';
import { formatIsoToBr, getCcveStatus, getCnhStatus } from '../../../logic/driverLogic';
import { buildDriverVehicleIndex } from '../../../logic/driverVehicleLogic';
import { Person, VEHICLE_TYPE_LABELS, Vehicle } from '../../../types';

interface DriversByVehiclePrintReportProps {
    isOpen: boolean;
    vehicles: Vehicle[];
    personnel: Person[];
    onClose: () => void;
}

export const DriversByVehiclePrintReport: React.FC<DriversByVehiclePrintReportProps> = ({
    isOpen,
    vehicles,
    personnel,
    onClose,
}) => {
    const [includeEmptyVehicles, setIncludeEmptyVehicles] = useState(false);
    const [includeUnassignedDrivers, setIncludeUnassignedDrivers] = useState(true);

    const index = useMemo(
        () => buildDriverVehicleIndex(vehicles, personnel),
        [vehicles, personnel]
    );

    if (!isOpen) return null;

    const today = format(new Date(), 'dd/MM/yyyy HH:mm');
    const activeVehicles = vehicles
        .filter((v) => v.is_active !== false)
        .sort((a, b) => String(a.prefix || '').localeCompare(String(b.prefix || '')));

    const visibleVehicles = includeEmptyVehicles
        ? activeVehicles
        : activeVehicles.filter(
              (v) => (index.driversByVehicleId.get(v.id) || []).length > 0
          );

    const totalLinkedDrivers = Array.from(index.driversByVehicleId.values()).reduce(
        (acc, list) => acc + list.length,
        0
    );

    return (
        <div className="fixed inset-0 z-[130] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 print:static print:bg-white print:p-0">
            <div className="card-panel w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden print:max-w-none print:max-h-none print:border-0 print:shadow-none print:rounded-none">
                <div className="px-6 py-4 border-b border-border bg-elevated flex flex-wrap items-center justify-between gap-3 print:hidden">
                    <div className="space-y-1">
                        <h3 className="font-bold text-foreground text-base">
                            Relação Motoristas por Viatura (SS-TRANS) — Impressão
                        </h3>
                        <div className="flex flex-wrap items-center gap-4 text-xs text-secondary">
                            <label className="flex items-center gap-1.5 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={includeEmptyVehicles}
                                    onChange={(e) => setIncludeEmptyVehicles(e.target.checked)}
                                    className="w-3.5 h-3.5 rounded accent-primary cursor-pointer"
                                />
                                Incluir viaturas sem motoristas vinculados
                            </label>
                            <label className="flex items-center gap-1.5 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={includeUnassignedDrivers}
                                    onChange={(e) => setIncludeUnassignedDrivers(e.target.checked)}
                                    className="w-3.5 h-3.5 rounded accent-primary cursor-pointer"
                                />
                                Listar motoristas ativos sem viatura ao final
                            </label>
                        </div>
                    </div>

                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() => window.print()}
                            className="btn-primary text-xs px-4 py-2"
                        >
                            <Printer size={15} />
                            Imprimir / Salvar PDF
                        </button>
                        <button type="button" onClick={onClose} className="btn-secondary p-2">
                            <X size={16} />
                        </button>
                    </div>
                </div>

                <div className="p-6 sm:p-8 overflow-y-auto bg-white text-black print:overflow-visible print:p-2 space-y-5">
                    <div className="text-center border-b-2 border-black pb-3 space-y-0.5">
                        <div className="text-xs font-bold uppercase tracking-wider">
                            POLÍCIA MILITAR DE PERNAMBUCO — DINTER II / 9ª CIPM
                        </div>
                        <div className="text-base font-extrabold uppercase">
                            RELAÇÃO DE MOTORISTAS POR VIATURA (SS-TRANS)
                        </div>
                        <div className="text-[11px] text-slate-600">
                            Emitido em {today} • Viaturas exibidas: {visibleVehicles.length} •
                            Motoristas vinculados: {totalLinkedDrivers} • Sem viatura titular:{' '}
                            {index.unassignedActiveDrivers.length}
                        </div>
                    </div>

                    {visibleVehicles.length === 0 ? (
                        <div className="p-6 text-center text-xs text-slate-600 border border-dashed border-slate-400">
                            Nenhuma viatura possui motoristas vinculados até o momento.
                        </div>
                    ) : (
                        <div className="space-y-4">
                            {visibleVehicles.map((v) => {
                                const drivers = index.driversByVehicleId.get(v.id) || [];
                                const alerts = index.vehicleAlertsById.get(v.id);

                                return (
                                    <div
                                        key={v.id}
                                        className="border border-slate-400 break-inside-avoid"
                                    >
                                        <div className="bg-slate-100 px-3 py-2 border-b border-slate-400 flex flex-wrap items-center justify-between gap-2">
                                            <div className="text-xs font-extrabold uppercase">
                                                VT {v.prefix} — {v.model || 'Sem modelo'} (
                                                {VEHICLE_TYPE_LABELS[v.vehicle_type || 'VIATURA']})
                                                {v.plate ? ` • Placa: ${v.plate}` : ''}
                                                {v.sector ? ` • Setor: ${v.sector}` : ''}
                                            </div>
                                            <div className="text-[11px] font-bold">
                                                {drivers.length} motorista{drivers.length === 1 ? '' : 's'}
                                                {alerts && alerts.totalAlerts > 0
                                                    ? ` • ${alerts.totalAlerts} alerta(s)`
                                                    : ''}
                                            </div>
                                        </div>

                                        {drivers.length === 0 ? (
                                            <div className="px-3 py-2 text-[11px] text-slate-600 italic">
                                                Nenhum motorista titular vinculado.
                                            </div>
                                        ) : (
                                            <table className="w-full text-[11px] border-collapse">
                                                <thead>
                                                    <tr className="bg-slate-50 border-b border-slate-300">
                                                        <th className="px-2 py-1 text-left">Grad / Nome</th>
                                                        <th className="px-2 py-1 text-left">Matrícula</th>
                                                        <th className="px-2 py-1 text-left">Nº CNH</th>
                                                        <th className="px-2 py-1 text-center">Cat.</th>
                                                        <th className="px-2 py-1 text-left">Val. CNH</th>
                                                        <th className="px-2 py-1 text-left">BI Designação</th>
                                                        <th className="px-2 py-1 text-left">CCVE</th>
                                                        <th className="px-2 py-1 text-left">Alertas</th>
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y divide-slate-300">
                                                    {drivers.map((d) => {
                                                        const cnh = getCnhStatus(d.cnh_validity);
                                                        const ccve = getCcveStatus(
                                                            d.ccve_status,
                                                            d.ccve_validity
                                                        );
                                                        const incompat = index.incompatibilityByDriverId.get(
                                                            d.id
                                                        );
                                                        const alertsList: string[] = [];
                                                        if (incompat) alertsList.push(incompat);
                                                        if (cnh.level === 'VENCIDA') {
                                                            alertsList.push('CNH vencida');
                                                        }
                                                        if (ccve.level === 'VENCIDA') {
                                                            alertsList.push('CCVE vencido');
                                                        }

                                                        return (
                                                            <tr
                                                                key={d.id}
                                                                className={
                                                                    alertsList.length > 0
                                                                        ? 'bg-rose-50'
                                                                        : ''
                                                                }
                                                            >
                                                                <td className="px-2 py-1 font-semibold">
                                                                    {d.rank} {d.war_name}
                                                                </td>
                                                                <td className="px-2 py-1 font-mono">
                                                                    {d.id_number}
                                                                </td>
                                                                <td className="px-2 py-1 font-mono">
                                                                    {d.cnh_number || '-'}
                                                                </td>
                                                                <td className="px-2 py-1 text-center font-bold">
                                                                    {d.cnh_category || '-'}
                                                                </td>
                                                                <td className="px-2 py-1">
                                                                    {d.cnh_validity
                                                                        ? formatIsoToBr(d.cnh_validity)
                                                                        : '-'}
                                                                </td>
                                                                <td className="px-2 py-1">
                                                                    {d.driver_bi_designation || '-'}
                                                                </td>
                                                                <td className="px-2 py-1">
                                                                    {ccve.label}
                                                                    {d.ccve_validity
                                                                        ? ` (${formatIsoToBr(d.ccve_validity)})`
                                                                        : ''}
                                                                </td>
                                                                <td className="px-2 py-1 font-semibold text-rose-700">
                                                                    {alertsList.length > 0
                                                                        ? alertsList.join(' • ')
                                                                        : 'Regular'}
                                                                </td>
                                                            </tr>
                                                        );
                                                    })}
                                                </tbody>
                                            </table>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    )}

                    {includeUnassignedDrivers && index.unassignedActiveDrivers.length > 0 && (
                        <div className="border border-slate-400 break-inside-avoid pt-0">
                            <div className="bg-amber-50 px-3 py-2 border-b border-slate-400 flex items-center justify-between">
                                <span className="text-xs font-extrabold uppercase">
                                    Motoristas Ativos Sem Viatura Titular Vinculada
                                </span>
                                <span className="text-[11px] font-bold">
                                    {index.unassignedActiveDrivers.length} motorista(s)
                                </span>
                            </div>
                            <table className="w-full text-[11px] border-collapse">
                                <thead>
                                    <tr className="bg-slate-50 border-b border-slate-300">
                                        <th className="px-2 py-1 text-left">Grad / Nome</th>
                                        <th className="px-2 py-1 text-left">Matrícula</th>
                                        <th className="px-2 py-1 text-center">Cat. CNH</th>
                                        <th className="px-2 py-1 text-left">Val. CNH</th>
                                        <th className="px-2 py-1 text-left">BI Designação</th>
                                        <th className="px-2 py-1 text-left">CCVE</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-300">
                                    {index.unassignedActiveDrivers.map((d) => {
                                        const ccve = getCcveStatus(d.ccve_status, d.ccve_validity);
                                        return (
                                            <tr key={d.id}>
                                                <td className="px-2 py-1 font-semibold">
                                                    {d.rank} {d.war_name}
                                                </td>
                                                <td className="px-2 py-1 font-mono">{d.id_number}</td>
                                                <td className="px-2 py-1 text-center font-bold">
                                                    {d.cnh_category || '-'}
                                                </td>
                                                <td className="px-2 py-1">
                                                    {d.cnh_validity
                                                        ? formatIsoToBr(d.cnh_validity)
                                                        : '-'}
                                                </td>
                                                <td className="px-2 py-1">
                                                    {d.driver_bi_designation || '-'}
                                                </td>
                                                <td className="px-2 py-1">
                                                    {ccve.label}
                                                    {d.ccve_validity
                                                        ? ` (${formatIsoToBr(d.ccve_validity)})`
                                                        : ''}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};
