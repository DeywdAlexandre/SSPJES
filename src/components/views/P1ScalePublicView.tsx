import React, { useState, useMemo, useEffect } from 'react';
import { MonthlyRoster, ServiceBlock } from '../../types';
import { cn } from '../../lib/utils';
import { Printer, FileText, RefreshCw, FileSpreadsheet } from 'lucide-react';
import { settingsService } from '../../services';
import { exportP1ScaleToExcel } from '../../logic/p1ExcelExport';
import { copyElementAsHtml } from '../../lib/copyUtils';
import { Copy } from 'lucide-react';
import { toast } from '../../lib/feedback';

interface P1ScalePublicViewProps {
    activeRoster: MonthlyRoster | null;
    currentMonth: string;
}

export const P1ScalePublicView = ({ activeRoster, currentMonth }: P1ScalePublicViewProps) => {
    const [activeType, setActiveType] = useState<'OPERACIONAL' | 'EXPEDIENTE' | 'OFICIAIS'>('OPERACIONAL');
    const [headerInfo, setHeaderInfo] = useState<any>({
        gov: "GOVERNO DO ESTADO DE PERNAMBUCO",
        secretaria: "SECRETARIA DE DEFESA SOCIAL",
        corporacao: "POLÍCIA MILITAR DE PERNAMBUCO",
        diretoria: "DIRETORIA INTEGRADA DO INTERIOR - II",
        unidade: "9ª COMPANHIA INDEPENDENTE DE POLÍCIA MILITAR",
        comando: "COMPANHIA INDEPENDENTE GOVERNADOR MIGUEL ARRAES DE ALENCAR",
        chefe_p1: "",
        comandante_unidade: "",
        title: `ESCALA DE SERVIÇO ${activeType}`,
    });
    const [loadingConfig, setLoadingConfig] = useState(true);

    const handleExportExcel = async () => {
        if (!activeRoster) return;
        await exportP1ScaleToExcel({
            roster: activeRoster,
            activeType,
            headerInfo,
            monthLabel
        });
    };

    const handleCopyForSEI = async () => {
        const success = await copyElementAsHtml('p1-scale-output');
        if (success) {
            toast.success("Escala formatada e copiada para o SEI!");
        } else {
            toast.error("Erro ao copiar para o SEI.");
        }
    };

    useEffect(() => {
        loadConfig();
    }, [activeType]);

    const loadConfig = async () => {
        const settings = await settingsService.getAll();
        if (settings.p1_report_config) {
            setHeaderInfo({
                ...settings.p1_report_config,
                title: `ESCALA DE SERVIÇO ${activeType}`
            });
        }
        setLoadingConfig(false);
    };

    const filteredServices = useMemo(() => {
        if (!activeRoster) return [];
        return activeRoster.services
            .filter(s => s.type === activeType)
            .sort((a, b) => a.sort_order - b.sort_order);
    }, [activeRoster, activeType]);

    const [year, month] = currentMonth.split('-').map(Number);
    const monthLabel = new Date(year, month - 1, 1).toLocaleString('pt-BR', { month: 'long', year: 'numeric' }).toUpperCase();

    if (loadingConfig) {
        return (
            <div className="flex items-center justify-center p-20 text-secondary">
                <RefreshCw size={24} className="animate-spin mr-2" />
                Carregando informações da unidade...
            </div>
        );
    }

    if (!activeRoster) {
        return (
            <div className="card-panel flex flex-col items-center justify-center p-12 border-dashed text-secondary animate-fade-in">
                <FileText size={48} className="mb-4 opacity-30" />
                <p className="text-sm font-medium text-foreground">Nenhuma escala encontrada para este período ({currentMonth}).</p>
                <p className="text-xs mt-1">Crie e salve uma escala na aba de Edição primeiro.</p>
            </div>
        );
    }

    return (
        <div className="space-y-6 animate-fade-in relative pb-20">
            <header className="card-panel p-4 flex flex-wrap items-center justify-between gap-3 sticky top-0 z-10 no-print">
                <div className="flex bg-elevated p-1 rounded-lg border border-border">
                    {(['OPERACIONAL', 'EXPEDIENTE', 'OFICIAIS'] as const).map((type) => (
                        <button
                            key={type}
                            onClick={() => setActiveType(type)}
                            className={cn(
                                "px-4 py-1.5 rounded-md text-[11px] font-bold transition-all uppercase tracking-wider cursor-pointer",
                                activeType === type ? "bg-primary text-white shadow-sm" : "text-secondary hover:text-foreground"
                            )}
                        >
                            {type}
                        </button>
                    ))}
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                    <button
                        onClick={handleExportExcel}
                        className="inline-flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg font-semibold text-sm transition-all shadow-sm cursor-pointer active:scale-[0.99] group"
                    >
                        <FileSpreadsheet size={18} className="group-hover:scale-110 transition-transform" />
                        BAIXAR EXCEL
                    </button>

                    <button
                        onClick={handleCopyForSEI}
                        className="inline-flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-lg font-semibold text-sm transition-all shadow-sm cursor-pointer active:scale-[0.99] group"
                    >
                        <Copy size={18} className="group-hover:scale-110 transition-transform" />
                        COPIAR P/ SEI
                    </button>

                    <button
                        onClick={() => window.print()}
                        className="btn-primary group"
                    >
                        <Printer size={18} className="group-hover:scale-110 transition-transform" />
                        IMPRIMIR PDF
                    </button>
                </div>
            </header>

            <div className="overflow-x-auto pb-4">
                <div id="p1-scale-output" className="printable-content bg-white p-8 sm:p-12 text-black shadow-2xl min-h-[1122px] w-[800px] mx-auto border border-gray-200">
                <div className="text-center space-y-0.5 mb-8">
                    {headerInfo.logo && (
                        <div className="flex justify-center mb-4">
                            <img src={headerInfo.logo} alt="Brasão" className="h-20 w-auto object-contain" />
                        </div>
                    )}
                    <p className="text-[12px] font-bold">{headerInfo.gov}</p>
                    <p className="text-[11px] font-semibold">{headerInfo.secretaria}</p>
                    <p className="text-[11px] font-semibold">{headerInfo.corporacao}</p>
                    <p className="text-[10px] font-medium">{headerInfo.diretoria}</p>
                    <p className="text-[10px] font-medium">{headerInfo.unidade}</p>
                    <p className="text-[9px] italic text-gray-600">({headerInfo.comando})</p>
                    <div className="h-4" />
                    <h1 className="text-[14px] font-black underline uppercase tracking-tighter">
                        {headerInfo.title}
                    </h1>
                    <h2 className="text-[12px] font-bold uppercase py-2">
                        REFERENTE AO MÊS DE {monthLabel}
                    </h2>
                </div>

                <div className="space-y-8">
                    {filteredServices.length === 0 ? (
                        <p className="text-center text-xs italic text-gray-400 py-10 border border-dashed border-gray-300 rounded">
                            Sem dados lançados para o tipo {activeType}.
                        </p>
                    ) : (
                        filteredServices.map((block) => (
                            <div key={block.id} className="border border-black overflow-hidden">
                                {/* Título do Bloco - Verde Claro */}
                                <div className="bg-[#dcfce7] border-b border-black px-3 py-2 text-center">
                                    <h3 className="text-[13px] font-black uppercase tracking-tight">
                                        {block.title} - {monthLabel}
                                    </h3>
                                </div>

                                {/* Info do Turno - Amarelo */}
                                <div className="bg-[#fef08a] border-b border-black px-3 py-1.5 flex justify-center items-center gap-12 text-[11px] font-bold uppercase">
                                    <div className="flex items-center gap-2">
                                        <span className="text-black/60">HORÁRIO:</span>
                                        <span>{block.shift_time}</span>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <span className="text-black/60">REGIME:</span>
                                        <span>{block.shift_pattern}</span>
                                    </div>
                                </div>

                                <table className="w-full border-collapse">
                                    <thead>
                                        <tr className="bg-[#f3f4f6] border-b border-black text-[10px] font-black uppercase">
                                            <th className="px-2 py-2 text-left w-32 border-r border-black">POSTO/GRAD</th>
                                            <th className="px-2 py-2 text-left w-24 border-r border-black">MATRÍCULA</th>
                                            <th className="px-2 py-2 text-left flex-grow border-r border-black">NOME DE GUERRA</th>
                                            <th className="px-2 py-2 text-center w-32">DIAS</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {block.roster_lines.map((line) => (
                                            <React.Fragment key={line.id}>
                                                {line.assignments.map((assign, idx) => (
                                                    <tr key={`${line.id}-${idx}`} className="text-[11px] border-b border-black last:border-b-0 group">
                                                        <td className="px-2 py-2 font-bold uppercase text-black border-r border-black">
                                                            {assign.rank || '---'}
                                                        </td>
                                                        <td className="px-2 py-2 font-mono text-black border-r border-black">
                                                            {assign.matricula || '---'}
                                                        </td>
                                                        <td className="px-2 py-2 font-black uppercase tracking-tight border-r border-black">
                                                            {assign.war_name}
                                                            <span className="ml-2 text-[9px] font-medium text-gray-500 italic opacity-0 group-hover:opacity-100 transition-opacity no-print">
                                                                ({assign.role})
                                                            </span>
                                                        </td>
                                                        {idx === 0 && (
                                                            <td
                                                                rowSpan={line.assignments.length}
                                                                className="px-2 py-2 text-center bg-gray-50/10 font-bold text-[12px] align-middle"
                                                            >
                                                                {line.days}
                                                            </td>
                                                        )}
                                                    </tr>
                                                ))}
                                            </React.Fragment>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        ))
                    )}
                </div>

                <div className="mt-16 pt-8 border-t border-gray-100">
                    <div className="flex justify-around items-start text-center">
                        <div className="flex flex-col gap-1">
                            <div className="w-48 border-b border-black mb-1 mx-auto" />
                            <p className="text-[10px] font-black uppercase tracking-tighter">{headerInfo.chefe_p1 || "Chefe da P1"}</p>
                            <p className="text-[9px] font-medium text-gray-500">Responsável pela Elaboração</p>
                        </div>

                        <div className="flex flex-col gap-1">
                            <div className="w-48 border-b border-black mb-1 mx-auto" />
                            <p className="text-[10px] font-black uppercase tracking-tighter">{headerInfo.comandante_unidade || "Comandante da Unidade"}</p>
                            <p className="text-[9px] font-medium text-gray-500">Visto / Homologação</p>
                        </div>
                    </div>
                </div>
            </div>
            </div>

            <style dangerouslySetInnerHTML={{
                __html: `
        @media print {
          @page {
            size: portrait;
            margin: 1cm;
          }
          html, body {
            background: white !important;
            height: auto !important;
            width: auto !important;
            overflow: visible !important;
            margin: 0 !important;
            padding: 0 !important;
          }
          .no-print {
            display: none !important;
          }
          /* Esconder elementos específicos do layout que podem estar criando espaço vazio */
          aside, nav, header, .bg-sidebar {
            display: none !important;
          }
          .printable-content {
            display: block !important;
            margin: 0 !important;
            padding: 0 !important;
            width: 100% !important;
            border: none !important;
            box-shadow: none !important;
            height: auto !important;
            overflow: visible !important;
          }
          /* Forçar cores de fundo na impressão */
          * { 
            -webkit-print-color-adjust: exact !important; 
            print-color-adjust: exact !important; 
            color-adjust: exact !important;
          }
          .bg-[#dcfce7] { background-color: #dcfce7 !important; }
          .bg-[#fef08a] { background-color: #fef08a !important; }
          .bg-[#f3f4f6] { background-color: #f3f4f6 !important; }
          .bg-gray-100 { background-color: #f3f4f6 !important; }
        }
      `}} />
        </div>
    );
};
