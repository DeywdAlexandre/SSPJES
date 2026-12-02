import React from 'react';
import { format } from 'date-fns';
import { Printer, X } from 'lucide-react';
import { getDaysStopped, getOilChangeStatus } from '../../../logic/fleetLogic';
import { MaintenanceRecord, VEHICLE_STATUS_LABELS, Vehicle } from '../../../types';

interface FleetPrintReportProps {
    isOpen: boolean;
    vehicles: Vehicle[];
    openOrdersMap: Map<string, MaintenanceRecord>;
    onClose: () => void;
}

export const FleetPrintReport: React.FC<FleetPrintReportProps> = ({
    isOpen,
    vehicles,
    openOrdersMap,
    onClose,
}) => {
    if (!isOpen) return null;

    const today = format(new Date(), 'dd/MM/yyyy HH:mm');
    const activeCount = vehicles.filter((v) => v.status === 'DISPONIVEL' || v.status === 'EM_USO').length;
    const maintCount = vehicles.filter((v) => v.status === 'MANUTENCAO').length;

    return (
        <div className="fixed inset-0 z-[120] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 print:static print:bg-white print:p-0">
            <div className="card-panel w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden print:max-w-none print:max-h-none print:border-0 print:shadow-none print:rounded-none">
                <div className="px-6 py-4 border-b border-border bg-elevated flex items-center justify-between print:hidden">
                    <h3 className="font-bold text-foreground text-base">Mapa de Situação da Frota — Impressão</h3>
                    <div className="flex items-center gap-2">
                        <button type="button" onClick={() => window.print()} className="btn-primary text-xs px-4 py-2">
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
                            MAPA DE SITUAÇÃO DA FROTA (SS-TRANS)
                        </div>
                        <div className="text-[11px] text-slate-600">
                            Emitido em {today} • Total exibido: {vehicles.length} viatura(s) • Operantes: {activeCount} • Paradas (Manutenção): {maintCount}
                        </div>
                    </div>

                    <table className="w-full text-[11px] border-collapse border border-slate-400">
                        <thead>
                            <tr className="bg-slate-100">
                                <th className="border border-slate-400 px-2 py-1.5 text-left">Prefixo</th>
                                <th className="border border-slate-400 px-2 py-1.5 text-left">Placa</th>
                                <th className="border border-slate-400 px-2 py-1.5 text-left">Modelo / Setor</th>
                                <th className="border border-slate-400 px-2 py-1.5 text-left">Locadora / Vínculo</th>
                                <th className="border border-slate-400 px-2 py-1.5 text-right">KM Atual</th>
                                <th className="border border-slate-400 px-2 py-1.5 text-left">Situação</th>
                                <th className="border border-slate-400 px-2 py-1.5 text-left">Troca de Óleo</th>
                            </tr>
                        </thead>
                        <tbody>
                            {vehicles.map((v) => {
                                const order = openOrdersMap.get(v.id);
                                const days = v.status === 'MANUTENCAO'
                                    ? getDaysStopped(v.maintenance_since || order?.date_iso)
                                    : null;
                                const oil = getOilChangeStatus(v);

                                return (
                                    <tr key={v.id} className={v.status === 'MANUTENCAO' ? 'bg-rose-50' : ''}>
                                        <td className="border border-slate-400 px-2 py-1.5 font-bold">{v.prefix}</td>
                                        <td className="border border-slate-400 px-2 py-1.5 font-mono">{v.plate || '-'}</td>
                                        <td className="border border-slate-400 px-2 py-1.5">
                                            <div className="font-semibold">{v.model || '-'}</div>
                                            {v.sector && <div className="text-[10px] text-slate-600">{v.sector}</div>}
                                        </td>
                                        <td className="border border-slate-400 px-2 py-1.5">
                                            {v.ownership === 'LOCADA' ? v.rental_company_name || 'Locada' : 'Própria (PMPE)'}
                                        </td>
                                        <td className="border border-slate-400 px-2 py-1.5 text-right font-mono">
                                            {(v.km || 0).toLocaleString('pt-BR')} km
                                        </td>
                                        <td className="border border-slate-400 px-2 py-1.5">
                                            <div className="font-semibold">{VEHICLE_STATUS_LABELS[v.status]}</div>
                                            {v.status === 'MANUTENCAO' && (
                                                <div className="text-[10px] text-rose-700">
                                                    {days !== null ? `Parada há ${days}d` : ''}
                                                    {order?.os_number ? ` • OS ${order.os_number}` : ''}
                                                    {v.maintenance_reason ? ` — ${v.maintenance_reason}` : ''}
                                                </div>
                                            )}
                                        </td>
                                        <td className="border border-slate-400 px-2 py-1.5">
                                            <span
                                                className={
                                                    oil.level === 'VENCIDA'
                                                        ? 'font-bold text-rose-700'
                                                        : oil.level === 'ATENCAO'
                                                        ? 'font-bold text-amber-700'
                                                        : ''
                                                }
                                            >
                                                {oil.summary}
                                            </span>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
};
