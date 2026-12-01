import React, { useMemo, useState, useEffect } from 'react';
import { Person, ShiftType, DiariaType, ScheduleMap } from '../../types';
import { cn } from '../../lib/utils';
import { Printer, ChevronLeft, FileSpreadsheet, Copy } from 'lucide-react';
import { copyElementAsHtml } from '../../lib/copyUtils';
import { exportScaleToExcel } from '../../logic/excelExport';
import { generateDailyAssignments } from '../../logic/pjesReportLogic';

interface PjesScaleOutputViewProps {
    personnel: Person[];
    schedules: ScheduleMap;
    personnelMap?: Record<string, Person>; // Opcional, se não passado cria localmente
    shiftTypes: ShiftType[];
    activeShiftType: ShiftType | DiariaType;
    currentMonth: string;
    isDiaria?: boolean;
}

export const PjesScaleOutputView = ({
    personnel,
    schedules,
    personnelMap: externalPersonnelMap,
    shiftTypes,
    activeShiftType,
    currentMonth,
    isDiaria = false
}: PjesScaleOutputViewProps) => {
    const [ome, setOme] = useState('9ª CIPM');
    const [local, setLocal] = useState('');

    useEffect(() => {
        if (activeShiftType) {
            setLocal(activeShiftType.name.toUpperCase());
        }
    }, [activeShiftType]);

    const handleCopyForSEI = async () => {
        const success = await copyElementAsHtml('pjes-scale-output');
        if (success) {
            alert(`Escala ${isDiaria ? 'de Diárias' : 'PJES'} formatada e copiada para o SEI!`);
        } else {
            alert("Erro ao copiar para o SEI.");
        }
    };

    const [year, month] = currentMonth.split('-').map(Number);
    const daysInMonth = new Date(year, month, 0).getDate();
    const monthLabel = new Date(year, month - 1, 1).toLocaleString('pt-BR', { month: 'long', year: 'numeric' });

    const cityName = useMemo(() => {
        if (!activeShiftType) return '';
        const nameUpper = activeShiftType.name.toUpperCase();

        // Tentar extrair cidade (Ex: "FÓRUM DE TRINDADE" -> "TRINDADE")
        if (nameUpper.includes(' DE ')) {
            const parts = nameUpper.split(' DE ');
            return parts[parts.length - 1];
        }
        return nameUpper;
    }, [activeShiftType]);

    // Mapear pessoal por ID para acesso rápido
    const internalPersonnelMap = useMemo(() => {
        if (externalPersonnelMap) return externalPersonnelMap;
        const map: Record<string, Person> = {};
        personnel.forEach(p => map[p.id] = p);
        return map;
    }, [personnel, externalPersonnelMap]);

    // Consolidar dados da escala por dia usando a lógica centralizada
    const dailyAssignments = useMemo(() => {
        return generateDailyAssignments(schedules, internalPersonnelMap, activeShiftType, ome, isDiaria);
    }, [schedules, internalPersonnelMap, activeShiftType, ome, isDiaria]);

    const totalCotas = dailyAssignments.reduce((acc, curr) => acc + (Number(curr.cotas) || 0), 0);

    return (
        <div className="space-y-6 animate-fade-in p-4 bg-white text-black min-h-screen">
            {/* Header de Controle (Não impresso) */}
            <header className="flex items-center justify-between border-b pb-4 mb-4 print:hidden px-4 py-2 bg-gray-100 rounded-lg no-print">
                <div className="flex gap-6 items-center">
                    <div className="flex flex-col">
                        <label className="text-[10px] font-bold text-gray-500 uppercase">Título da Escala</label>
                        <input
                            value={local}
                            onChange={e => setLocal(e.target.value.toUpperCase())}
                            className="bg-white border border-gray-300 px-2 py-1 rounded text-sm font-bold w-64"
                        />
                    </div>
                    <div className="flex flex-col">
                        <label className="text-[10px] font-bold text-gray-500 uppercase">OME</label>
                        <input
                            value={ome}
                            onChange={e => setOme(e.target.value.toUpperCase())}
                            className="bg-white border border-gray-300 px-2 py-1 rounded text-sm font-bold w-32"
                        />
                    </div>
                </div>
                <div className="flex gap-4">
                    <button
                        onClick={() => {
                            console.log('Baixar Excel clicked');
                            try {
                                exportScaleToExcel({
                                    local: local || cityName,
                                    ome: ome,
                                    monthLabel: monthLabel,
                                    activeShiftType: activeShiftType,
                                    rows: dailyAssignments,
                                    totalCotas: totalCotas
                                });
                            } catch (error) {
                                console.error('Error exporting Excel:', error);
                                alert('Erro ao gerar Excel. Verifique o console.');
                            }
                        }}
                        className="flex items-center gap-2 bg-[#217346] text-white px-4 py-2 rounded-lg font-bold text-sm hover:brightness-110 transition-all shadow-md group border border-[#1e613c]"
                    >
                        <FileSpreadsheet size={16} className="group-hover:scale-110 transition-transform" />
                        BAIXAR EXCEL
                    </button>
                    <button
                        onClick={handleCopyForSEI}
                        className="flex items-center gap-2 bg-indigo-600 text-white px-4 py-2 rounded-lg font-bold text-sm hover:brightness-110 transition-all shadow-md group"
                    >
                        <Copy size={16} className="group-hover:scale-110 transition-transform" />
                        COPIAR P/ SEI
                    </button>
                    <button
                        onClick={() => window.print()}
                        className="flex items-center gap-2 bg-primary text-white px-4 py-2 rounded-lg font-bold text-sm hover:brightness-110 transition-all shadow-md group"
                    >
                        <Printer size={16} className="group-hover:scale-110 transition-transform" />
                        IMPRIMIR ESCALA
                    </button>
                </div>
            </header>

            {/* Modelo de Escala (O que será impresso) */}
            <div id="pjes-scale-output" className="printable-content max-w-4xl mx-auto border-2 border-black p-1 shadow-xl print:shadow-none print:border-none bg-white">
                {/* Título Principal */}
                <div className="bg-[#c6efce] border border-black p-2 text-center font-bold text-sm uppercase mb-[-1px]">
                    ESCALA {local} - {ome} – {monthLabel}
                </div>
                <div className="bg-[#ffff00] border border-black p-1 text-center font-bold text-[10px] uppercase mb-[-1px]">
                    LOCAL: {cityName} - {activeShiftType.start_time} AS {activeShiftType.end_time}
                </div>

                <table className="w-full border-collapse border border-black text-[10px]">
                    <thead className="bg-[#e2efda]">
                        <tr className="border-b border-black font-bold">
                            <th className="border-r border-black p-1 text-center w-[12%]">GRADUAÇÃO</th>
                            <th className="border-r border-black p-1 text-center w-[12%]">MATRÍCULA</th>
                            <th className="border-r border-black p-1 text-center w-[25%]">NOME DE GUERRA</th>
                            <th className="border-r border-black p-1 text-center w-[10%]">OME</th>
                            <th className="border-r border-black p-1 text-center w-[8%]">FUNÇÃO</th>
                            <th className="border-r border-black p-1 text-center w-[5%]">DIAS</th>
                            <th className="border-r border-black p-1 text-center w-[5%]">COTAS</th>
                            <th className="p-1 text-center w-[23%]">JORNADA</th>
                        </tr>
                    </thead>
                    <tbody>
                        {dailyAssignments.map((row, idx) => {
                            // Lógica para cor alternada baseada no DIA
                            // Se o dia for PAR -> Branco, IMPAR -> Cinza (ou vice-versa)
                            // O usuário pediu: "dia 1 mantem, dia 2 cinza, dia 3 mantem..."
                            // Se dia % 2 === 0 -> Cinza
                            const isEvenDay = row.dia % 2 === 0;
                            return (
                                <tr key={idx} className={cn(
                                    "border-b border-black print:border-black transition-colors",
                                    isEvenDay ? "bg-[#f2f2f2] print:bg-[#f2f2f2]" : "bg-white print:bg-white"
                                )}>
                                    <td className="border-r border-black p-1 text-center font-medium whitespace-nowrap">{row.rank}</td>
                                    <td className="border-r border-black p-1 text-center font-mono">{row.matricula}</td>
                                    <td className="border-r border-black p-1 text-left px-2 font-bold uppercase">{row.warName}</td>
                                    <td className="border-r border-black p-1 text-center">{row.ome}</td>
                                    <td className="border-r border-black p-1 text-center uppercase">{row.funcao}</td>
                                    <td className="border-r border-black p-1 text-center font-bold">{row.dia}</td>
                                    <td className="border-r border-black p-1 text-center font-bold">{row.cotas}</td>
                                    <td className="p-1 text-center italic">{row.jornada}</td>
                                </tr>
                            );
                        })}
                        {/* Linha de Total */}
                        <tr className="bg-[#d9d9d9] font-bold">
                            <td colSpan={6} className="border-r border-black p-2 text-center uppercase tracking-widest text-[12px]">TOTAL</td>
                            <td className="border-r border-black p-2 text-center text-[12px]">{totalCotas}</td>
                            <td className="p-2"></td>
                        </tr>
                    </tbody>
                </table>
            </div>

            {/* Estilo para Impressão */}
            <style dangerouslySetInnerHTML={{
                __html: `
                @media print {
                    @page {
                        margin: 0.5cm;
                        size: portrait;
                    }
                    body * {
                        visibility: hidden;
                    }
                    .printable-content, .printable-content * {
                        visibility: visible;
                    }
                    .printable-content {
                        position: absolute;
                        left: 0;
                        top: 0;
                        width: 100%;
                        margin: 0;
                        border: none !important;
                        box-shadow: none !important;
                    }
                    
                    /* Garantir cores de fundo */
                    div.bg-\\[\\#c6efce\\], thead.bg-\\[\\#e2efda\\] {
                        background-color: #c6efce !important; /* Ajustando para o verde do header */
                        -webkit-print-color-adjust: exact;
                        print-color-adjust: exact;
                    }
                    div.bg-\\[\\#ffff00\\] {
                        background-color: #ffff00 !important;
                        -webkit-print-color-adjust: exact;
                        print-color-adjust: exact;
                    }
                    thead.bg-\\[\\#e2efda\\] {
                       background-color: #e2efda !important;
                       -webkit-print-color-adjust: exact;
                       print-color-adjust: exact;
                    }
                    tr.bg-\\[\\#d9d9d9\\] {
                        background-color: #d9d9d9 !important;
                         -webkit-print-color-adjust: exact;
                        print-color-adjust: exact;
                    }

                    tr.bg-\\[\\#f2f2f2\\] {
                        background-color: #f2f2f2 !important;
                        -webkit-print-color-adjust: exact;
                        print-color-adjust: exact;
                    }
                    tr.bg-white {
                        background-color: white !important;
                    }
                }
            `}} />
        </div>
    );
};
