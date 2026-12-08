import React, { useState, useEffect } from 'react';
import { financeService, settingsService, diariaTypeService, personnelService, externalPersonnelService } from '../../services';
import { exportFinancialReportToExcel } from '../../logic/excelExport';
import { getShiftWeight } from '../../logic/quotaService';
import { DollarSign, Edit2, FileSpreadsheet, Save, Coins, Calendar } from 'lucide-react';
import { PageHeader } from '../ui/PageHeader';
import { StatCard } from '../ui/StatCard';
import { useAuth } from '../../context/AuthContext';

interface FinancialReportViewProps {
    currentMonth: string;
}

export const FinancialReportView = ({ currentMonth }: FinancialReportViewProps) => {
    const { canEditTab } = useAuth();
    const canEdit = canEditTab('financial');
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
            const { schedules, diariaSchedules, types, shiftTypes } = await financeService.getRecords(currentMonth);

            // Carregar valor da cota PJES
            if (settings.pjes_quota_value) {
                setPjesValue(String(settings.pjes_quota_value));
            }

            setDiariaTypes(types);

            // Inicializar valores de edição
            const initialEdits: Record<string, string> = {};
            types.forEach(dt => {
                initialEdits[dt.id] = dt.value ? dt.value.toString() : '180';
            });
            setEditingValues(initialEdits);

            // Carregar dados financeiros consolidados
            await calculateFinancials(types, shiftTypes || [], schedules, diariaSchedules, String(settings.pjes_quota_value || '200'));
        } catch (error) {
            console.error("Erro ao carregar dados financeiros:", error);
        } finally {
            setLoading(false);
        }
    };

    const calculateFinancials = async (types: any[], shiftTypes: any[], schedules: any[], diariaSchedules: any[], pValue: string) => {
        try {
            const pjesVal = parseFloat(pValue) || 0;
            const shiftTypeMap = new Map(shiftTypes.map(st => [st.abbreviation, st]));

            // 1. Processar dados - usamos os registros passados
            const pMap: Record<string, any> = {};

            // Preencher PJES considerando peso da cota (24h = 2 cotas)
            schedules.forEach(s => {
                const pid = s.personnel;
                if (!pMap[pid]) pMap[pid] = { personnel_id: pid, pjesCount: 0, pjesTotal: 0, diarias: {}, diariaTotal: 0 };
                const st = shiftTypeMap.get(s.shift_code);
                const weight = st ? getShiftWeight(st) : 1;
                pMap[pid].pjesCount += weight;
                pMap[pid].pjesTotal += pjesVal * weight;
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

            // Adicionar detalhes dos policiais (orgânicos e externos, incluindo inativos históricos)
            const [organicPersonnel, externalPersonnel] = await Promise.all([
                personnelService.getAll(true),
                externalPersonnelService.getAll(true),
            ]);
            const allPersonnel = [...organicPersonnel, ...externalPersonnel];

            // Calcular Total Geral e Remover zerados
            const finalData = Object.values(pMap)
                .map((p: any) => {
                    const info = allPersonnel.find(pers => pers.id === p.personnel_id);
                    return {
                        rank: info?.rank || '---',
                        war_name: info?.war_name || 'Policial removido',
                        id_number: info?.id_number || p.personnel_id,
                        ...info,
                        ...p,
                        totalReceivable: p.pjesTotal + p.diariaTotal
                    };
                })
                .filter(p => p.totalReceivable > 0)
                .sort((a, b) => b.totalReceivable - a.totalReceivable);

            setReportData(finalData);

        } catch (error) {
            console.error("Erro ao calcular financeiro:", error);
        }
    };

    const handleSaveSettings = async () => {
        try {
            // Salvar valor PJES
            await settingsService.save('pjes_quota_value', parseFloat(pjesValue) || 0);

            // Salvar valores das Diárias
            for (const typeId in editingValues) {
                await diariaTypeService.update(typeId, { value: parseFloat(editingValues[typeId]) || 0 });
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
        <div className="max-w-7xl mx-auto h-full flex flex-col space-y-6 animate-fade-in">
            <PageHeader
                icon={<DollarSign size={22} />}
                title="Relatório Financeiro"
                subtitle={`Valores estimados baseados nas escalas de ${currentMonth}`}
                actions={
                    <>
                        {canEdit && (
                            <button
                                onClick={() => setShowSettings(!showSettings)}
                                className={showSettings ? 'btn-primary' : 'btn-secondary'}
                            >
                                <Edit2 size={15} />
                                <span>Configurar Valores</span>
                            </button>
                        )}
                        <button
                            onClick={handleExport}
                            className="inline-flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg text-sm font-semibold transition-all shadow-sm cursor-pointer active:scale-[0.99]"
                        >
                            <FileSpreadsheet size={15} />
                            <span>Exportar Excel</span>
                        </button>
                    </>
                }
            />

            {/* Painel de Configuração (Collapsible) */}
            {canEdit && showSettings && (
                <div className="card-panel border-primary/30 p-5 animate-fade-in">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        {/* Config PJES */}
                        <div className="space-y-2">
                            <label className="block text-xs font-bold text-secondary uppercase tracking-wider">
                                Valor da Cota PJES (R$)
                            </label>
                            <input
                                type="number"
                                value={pjesValue}
                                onChange={(e) => setPjesValue(e.target.value)}
                                className="input-field w-full font-mono"
                            />
                        </div>

                        {/* Config Diárias */}
                        <div className="md:col-span-2 space-y-2">
                            <label className="block text-xs font-bold text-secondary uppercase tracking-wider">
                                Valores das Diárias (R$)
                            </label>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-48 overflow-y-auto pr-1">
                                {diariaTypes.map(dt => (
                                    <div key={dt.id} className="flex items-center justify-between gap-3 bg-elevated p-2.5 rounded-lg border border-border">
                                        <span className="text-xs font-medium text-foreground truncate" title={dt.name}>{dt.name}</span>
                                        <input
                                            type="number"
                                            value={editingValues[dt.id] || ''}
                                            onChange={(e) => setEditingValues({ ...editingValues, [dt.id]: e.target.value })}
                                            className="input-field w-24 py-1 text-right text-xs font-mono"
                                        />
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                    <div className="mt-5 pt-4 border-t border-border/60 flex justify-end">
                        <button
                            onClick={handleSaveSettings}
                            className="btn-primary"
                        >
                            <Save size={16} />
                            <span>Salvar e Recalcular</span>
                        </button>
                    </div>
                </div>
            )}

            {/* Cards de Resumo */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <StatCard
                    tone="slate"
                    icon={<DollarSign size={20} />}
                    label="Total Geral"
                    value={totalGeneral.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                />
                <StatCard
                    tone="blue"
                    icon={<Coins size={20} />}
                    label="Total PJES"
                    value={totalPjes.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                    hint={`Base: R$ ${(parseFloat(pjesValue) || 0).toFixed(2)} / cota`}
                />
                <StatCard
                    tone="amber"
                    icon={<Calendar size={20} />}
                    label="Total Diárias"
                    value={totalDiarias.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                />
            </div>

            {/* Tabela de Dados */}
            <div className="card-panel overflow-hidden flex-1 flex flex-col min-h-0">
                <div className="overflow-x-auto overflow-y-auto flex-1">
                    <table className="w-full text-sm text-left">
                        <thead className="bg-elevated/80 sticky top-0 z-10 text-xs text-secondary uppercase font-bold border-b border-border">
                            <tr>
                                <th className="px-4 py-3">Policial (Matrícula)</th>
                                <th className="px-4 py-3 text-center text-primary">Cotas PJES</th>
                                <th className="px-4 py-3 text-right text-primary">Valor PJES</th>
                                <th className="px-4 py-3 text-center text-amber-500 border-l border-border/50">Qtd. Diárias</th>
                                <th className="px-4 py-3 text-right text-amber-500">Valor Diárias</th>
                                <th className="px-4 py-3 text-right text-foreground border-l border-border/50 bg-primary/10">Total a Receber</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border/50">
                            {reportData.map(item => (
                                <tr key={item.personnel_id || item.id} className="hover:bg-surface-hover transition-colors group">
                                    <td className="px-4 py-2.5">
                                        <div className="flex flex-col">
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                <span className="text-foreground font-medium">{item.rank} {item.war_name}</span>
                                                {item.is_external && item.origin_ome && (
                                                    <span className="px-1.5 py-0.5 rounded bg-violet-500/15 text-violet-300 border border-violet-500/30 text-[10px] font-bold uppercase">
                                                        {item.origin_ome}
                                                    </span>
                                                )}
                                            </div>
                                            <span className="text-[11px] text-secondary">{item.id_number}</span>
                                        </div>
                                    </td>
                                    <td className="px-4 py-2.5 text-center text-foreground/80">{item.pjesCount}</td>
                                    <td className="px-4 py-2.5 text-right text-primary font-mono">
                                        {item.pjesTotal.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                                    </td>

                                    {/* Detalhe de Diárias (Tooltip simplificado no title por enquanto) */}
                                    <td className="px-4 py-2.5 text-center text-foreground/80 border-l border-border/50"
                                        title={Object.entries(item.diarias).map(([tid, val]: any) => {
                                            const tname = diariaTypes.find(t => t.id === tid)?.abbreviation;
                                            return `${tname}: ${val.count}`;
                                        }).join('\n')}
                                    >
                                        {(Object.values(item.diarias) as any[]).reduce((a, b) => a + b.count, 0)}
                                    </td>

                                    <td className="px-4 py-2.5 text-right text-amber-500 font-mono">
                                        {item.diariaTotal.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                                    </td>

                                    <td className="px-4 py-2.5 text-right text-foreground font-bold font-mono border-l border-border/50 bg-primary/5 group-hover:bg-primary/15">
                                        {item.totalReceivable.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                                    </td>
                                </tr>
                            ))}
                            {reportData.length === 0 && !loading && (
                                <tr>
                                    <td colSpan={6} className="px-4 py-10 text-center text-secondary italic">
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
