import React, { useState, useEffect } from 'react';
import { financeService, settingsService, diariaTypeService, personnelService } from '../../services';
import { cn } from '../../lib/utils';
import { exportFinancialReportToExcel } from '../../logic/excelExport';
import { DollarSign, Edit2, FileSpreadsheet, Save } from 'lucide-react';

interface FinancialReportViewProps {
    currentMonth: string;
}

export const FinancialReportView = ({ currentMonth }: FinancialReportViewProps) => {
    const [loading, setLoading] = useState(true);
    const [pjesValue, setPjesValue] = useState<string>('200');
    const [diariaTypes, setDiariaTypes] = useState<any[]>([]);
    const [reportData, setReportData] = useState<any[]>([]);

    // Configurações de Edição
    const [showSettings, setShowSettings] = useState(false);
    const [editingValues, setEditingValues] = useState<Record<string, string>>({});

    const loadData = async () => {
        setLoading(true);
        try {
            const settings = await settingsService.getAll();
            const { schedules, diariaSchedules, types } = await financeService.getRecords(currentMonth);

            // Carregar valor da cota PJES
            if (settings.pjes_quota_value) {
                setPjesValue(settings.pjes_quota_value);
            }

            setDiariaTypes(types);

            // Inicializar valores de edição
            const initialEdits: Record<string, string> = {};
            types.forEach(dt => {
                initialEdits[dt.id] = dt.value ? dt.value.toString() : '180';
            });
            setEditingValues(initialEdits);

            // Carregar dados financeiros consolidados
            await calculateFinancials(types, schedules, diariaSchedules, settings.pjes_quota_value || '200');
        } catch (error) {
            console.error("Erro ao carregar dados financeiros:", error);
        } finally {
            setLoading(false);
        }
    };

    const calculateFinancials = async (types: any[], schedules: any[], diariaSchedules: any[], pValue: string) => {
        try {
            const pjesVal = parseFloat(pValue) || 0;

            // 1. Processar dados - usamos os registros passados
            const pMap: Record<string, any> = {};

            // Preencher PJES
            schedules.forEach(s => {
                const pid = s.personnel;
                if (!pMap[pid]) pMap[pid] = { personnel_id: pid, pjesCount: 0, pjesTotal: 0, diarias: {}, diariaTotal: 0 };
                pMap[pid].pjesCount++;
                pMap[pid].pjesTotal += pjesVal;
            });

            // Preencher Diárias
            diariaSchedules.forEach(ds => {
                const pid = ds.personnel;
                if (!pMap[pid]) pMap[pid] = { personnel_id: pid, pjesCount: 0, pjesTotal: 0, diarias: {}, diariaTotal: 0 };

                const type = types.find(t => t.id === ds.diaria_type);
                const typeValue = type?.value || 0;
                const total = typeValue; // Each record is 1 day

                if (!pMap[pid].diarias[ds.diaria_type]) {
                    pMap[pid].diarias[ds.diaria_type] = { count: 0, total: 0 };
                }

                pMap[pid].diarias[ds.diaria_type].count++;
                pMap[pid].diarias[ds.diaria_type].total += total;
                pMap[pid].diariaTotal += total;
            });

            // Adicionar detalhes dos policiais (rank, war_name) - Isso deve vir do expand ou de uma lista separada
            // Para performance, vamos buscar a lista de personnel se pMap tiver muitos entries
            const allPersonnel = await personnelService.getAll();

            // Calcular Total Geral e Remover zerados
            const finalData = Object.values(pMap)
                .map((p: any) => {
                    const info = allPersonnel.find(pers => pers.id === p.personnel_id);
                    return {
                        ...info,
                        ...p,
                        totalReceivable: p.pjesTotal + p.diariaTotal
                    };
                })
                .filter(p => p.totalReceivable > 0)
                .sort((a, b) => b.totalReceivable - a.totalReceivable); // Mais caros primeiro

            setReportData(finalData);

        } catch (error) {
            console.error("Erro ao calcular financeiro:", error);
        }
    };

    const handleSaveSettings = async () => {
        try {
            // Salvar valor PJES
            await settingsService.save('pjes_quota_value', pjesValue);

            // Salvar valores das Diárias
            for (const typeId in editingValues) {
                await diariaTypeService.update(typeId, { value: parseFloat(editingValues[typeId]) });
            }

            setShowSettings(false);
            loadData(); // Recarregar tudo
            alert("Valores atualizados com sucesso!");
        } catch (error) {
            console.error("Erro ao salvar valores:", error);
            alert("Erro ao salvar.");
        }
    };

    const handleExport = async () => {
        // Lógica de exportação será implementada no update do excelExport.ts
        // Por enquanto apenas um alerta
        // alert("Exportando relatório financeiro...");
        exportFinancialReportToExcel(reportData, diariaTypes, pjesValue, currentMonth);
    };

    useEffect(() => {
        loadData();
    }, [currentMonth]);

    // Totais Gerais
    const totalPjes = reportData.reduce((acc, curr) => acc + curr.pjesTotal, 0);
    const totalDiarias = reportData.reduce((acc, curr) => acc + curr.diariaTotal, 0);
    const totalGeneral = totalPjes + totalDiarias;

    return (
        <div className="h-full flex flex-col space-y-4">
            {/* Header / Toolbar */}
            <div className="flex items-center justify-between bg-surface p-4 rounded-lg border border-border">
                <div className="flex items-center gap-3">
                    <div className="bg-primary/20 p-2 rounded-lg">
                        <DollarSign className="text-primary" size={24} />
                    </div>
                    <div>
                        <h2 className="text-lg font-bold text-foreground">Relatório Financeiro</h2>
                        <p className="text-xs text-secondary">
                            Valores estimados baseados nas escalas de {currentMonth}
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-2">
                    <button
                        onClick={() => setShowSettings(!showSettings)}
                        className={cn(
                            "flex items-center gap-2 px-3 py-2 rounded-md transition-colors text-xs font-medium",
                            showSettings ? "bg-primary text-white" : "bg-background text-secondary hover:text-foreground"
                        )}
                    >
                        <Edit2 size={14} />
                        <span>Configurar Valores</span>
                    </button>
                    <button
                        onClick={handleExport}
                        className="flex items-center gap-2 bg-[#217346] text-white px-3 py-2 rounded-md hover:brightness-110 transition-colors text-xs font-bold shadow-sm"
                    >
                        <FileSpreadsheet size={14} />
                        <span>Exportar Excel</span>
                    </button>
                </div>
            </div>

            {/* Painel de Configuração (Collapsible) */}
            {showSettings && (
                <div className="bg-surface/50 border border-primary/30 p-4 rounded-lg animate-in slide-in-from-top-2">
                    <div className="flex gap-8">
                        {/* Config PJES */}
                        <div className="w-1/3 space-y-2">
                            <label className="text-xs font-bold text-secondary uppercase">Valor da Cota PJES (R$)</label>
                            <input
                                type="number"
                                value={pjesValue}
                                onChange={(e) => setPjesValue(e.target.value)}
                                className="w-full bg-background border border-border rounded px-3 py-2 text-foreground focus:border-primary outline-none"
                            />
                        </div>

                        {/* Config Diárias */}
                        <div className="flex-1 space-y-2">
                            <label className="text-xs font-bold text-secondary uppercase">Valores das Diárias (R$)</label>
                            <div className="grid grid-cols-2 gap-2 max-h-40 overflow-auto pr-2">
                                {diariaTypes.map(dt => (
                                    <div key={dt.id} className="flex items-center justify-between bg-background p-2 rounded border border-border">
                                        <span className="text-xs text-foreground truncate" title={dt.name}>{dt.name}</span>
                                        <input
                                            type="number"
                                            value={editingValues[dt.id] || ''}
                                            onChange={(e) => setEditingValues({ ...editingValues, [dt.id]: e.target.value })}
                                            className="w-20 bg-surface border border-border rounded px-2 py-1 text-right text-xs text-foreground focus:border-primary outline-none"
                                        />
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                    <div className="mt-4 flex justify-end">
                        <button
                            onClick={handleSaveSettings}
                            className="flex items-center gap-2 bg-primary text-white px-6 py-2 rounded hover:brightness-110"
                        >
                            <Save size={16} />
                            <span>Salvar e Recalcular</span>
                        </button>
                    </div>
                </div>
            )}

            {/* Cards de Resumo */}
            <div className="grid grid-cols-3 gap-4">
                <div className="bg-surface p-4 rounded-lg border border-border flex flex-col">
                    <span className="text-xs text-secondary uppercase font-bold">Total Geral</span>
                    <span className="text-2xl font-bold text-foreground mt-1">
                        {totalGeneral.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                    </span>
                </div>
                <div className="bg-surface p-4 rounded-lg border border-border flex flex-col">
                    <span className="text-xs text-secondary uppercase font-bold">Total PJES</span>
                    <span className="text-2xl font-bold text-primary mt-1">
                        {totalPjes.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                    </span>
                    <span className="text-[10px] text-secondary mt-1">
                        Base: R$ {parseFloat(pjesValue).toFixed(2)} / cota
                    </span>
                </div>
                <div className="bg-surface p-4 rounded-lg border border-border flex flex-col">
                    <span className="text-xs text-secondary uppercase font-bold">Total Diárias</span>
                    <span className="text-2xl font-bold text-amber-500 mt-1">
                        {totalDiarias.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                    </span>
                </div>
            </div>

            {/* Tabela de Dados */}
            <div className="flex-1 bg-surface border border-border rounded-lg overflow-hidden flex flex-col">
                <div className="overflow-auto flex-1">
                    <table className="w-full text-sm text-left">
                        <thead className="bg-background sticky top-0 z-10 text-xs text-secondary uppercase font-bold">
                            <tr>
                                <th className="px-4 py-3">Policial (Matrícula)</th>
                                <th className="px-4 py-3 text-center text-primary">Cotas PJES</th>
                                <th className="px-4 py-3 text-right text-primary">Valor PJES</th>
                                <th className="px-4 py-3 text-center text-amber-500 border-l border-border/30">Qtd. Diárias</th>
                                <th className="px-4 py-3 text-right text-amber-500">Valor Diárias</th>
                                <th className="px-4 py-3 text-right text-foreground border-l border-border/30 bg-primary/10">Total a Receber</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border/30">
                            {reportData.map(item => (
                                <tr key={item.id} className="hover:bg-white/5 transition-colors group">
                                    <td className="px-4 py-2">
                                        <div className="flex flex-col">
                                            <span className="text-foreground font-medium">{item.rank} {item.war_name}</span>
                                            <span className="text-[10px] text-secondary">{item.id_number}</span>
                                        </div>
                                    </td>
                                    <td className="px-4 py-2 text-center text-foreground/80">{item.pjesCount}</td>
                                    <td className="px-4 py-2 text-right text-primary font-mono">
                                        {item.pjesTotal.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                                    </td>

                                    {/* Detalhe de Diárias (Tooltip simplificado no title por enquanto) */}
                                    <td className="px-4 py-2 text-center text-foreground/80 border-l border-border/30"
                                        title={Object.entries(item.diarias).map(([tid, val]: any) => {
                                            const tname = diariaTypes.find(t => t.id === tid)?.abbreviation;
                                            return `${tname}: ${val.count}`;
                                        }).join('\n')}
                                    >
                                        {(Object.values(item.diarias) as any[]).reduce((a, b) => a + b.count, 0)}
                                    </td>

                                    <td className="px-4 py-2 text-right text-amber-500 font-mono">
                                        {item.diariaTotal.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                                    </td>

                                    <td className="px-4 py-2 text-right text-foreground font-bold border-l border-border/30 bg-primary/5 group-hover:bg-primary/20">
                                        {item.totalReceivable.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                                    </td>
                                </tr>
                            ))}
                            {reportData.length === 0 && !loading && (
                                <tr>
                                    <td colSpan={6} className="px-4 py-8 text-center text-secondary italic">
                                        Nenhuma escala lançada para este mês.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
};
