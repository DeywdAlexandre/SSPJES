import { Pencil, Trash2, RotateCcw, Bot, LayoutGrid, CalendarRange, Eye } from 'lucide-react';
import { PjesGeneratorModal } from './PjesGeneratorModal';
import { runPjesGenerator } from '../../logic/pjesAlgorithm';
import { settingsService, volunteerService } from '../../services';
import { Person, ShiftType, ScheduleMap, getRankWeight } from '../../types';
import { cn } from '../../lib/utils';
import { useState, useEffect, useMemo } from 'react';
import { getShiftWeight, getExpectedQuota } from '../../logic/quotaService';
import { DiariaSummary } from './DiariaSummary';
import { GradeCell } from './GradeCell';
import { DiariaTypeModal } from '../DiariaTypeModal';
import { useAuth } from '../../context/AuthContext';

interface PjesGradeViewProps {
    personnel: Person[];
    schedules: ScheduleMap;
    shiftTypes: ShiftType[];
    loading: boolean;
    currentMonth: string;
    ordinaryOperationalDays: Record<string, number[]>;
    ordinaryOfficeServices: Record<string, Record<number, { start: number, end: number }>>;
    personnelAssignments: Record<string, string>;
    handleUpdateSchedule: (personnelId: string, day: number, value: string) => Promise<void>;
    handleDeleteShiftType: (id: string) => void;
    setEditingShift: (st: ShiftType | null) => void;
    setShowShiftModal: (show: boolean) => void;
    diariaData: any;
    diariaSchedules: any;
    handleClearMonth: () => Promise<void>;
}

interface MonthlyVolunteer {
    id?: string;
    personnel_id: string;
    is_volunteer: boolean;
    quota_limit: number;
    is_diaria_volunteer: boolean;
    diaria_quota_limit: number;
}

export const PjesGradeView = ({
    personnel,
    schedules,
    shiftTypes,
    loading: parentLoading,
    currentMonth,
    ordinaryOperationalDays,
    ordinaryOfficeServices,
    personnelAssignments,
    handleUpdateSchedule,
    handleDeleteShiftType,
    setEditingShift,
    setShowShiftModal,
    diariaData,
    diariaSchedules,
    handleClearMonth
}: PjesGradeViewProps) => {
    const [viewMode, setViewMode] = useState<'PJES' | 'DIARIAS' | 'AMBOS'>('AMBOS');
    const [monthlyVolunteers, setMonthlyVolunteers] = useState<Record<string, MonthlyVolunteer>>({});
    const [loading, setLoading] = useState(true);
    const [showGenerator, setShowGenerator] = useState(false);
    const [highlightAbbrev, setHighlightAbbrev] = useState<string>("");
    const [showDiariaModal, setShowDiariaModal] = useState(false);
    const [editingDiaria, setEditingDiaria] = useState<any>(null);
    const { roles } = useAuth();
    const canEdit = roles.is_master || roles.module_pjes;

    // ... 

    const handleRunGenerator = async (selectedIds: string[]) => {
        setLoading(true);
        try {
            const [yearStr, monthStr] = currentMonth.split('-');
            const year = parseInt(yearStr);
            const month = parseInt(monthStr);

            const settings = await settingsService.getAll();
            const schedulingRules = {
                ...(settings.scheduling_rules || {
                    day_off_priority: 'first',
                    spacing_rule: 'distribute',
                    consecutive_max: 2,
                    force_driver_balance: true,
                    diaria_pjes_proximity: 'none'
                }),
                weights: settings.algorithm_weights
            };

            const generatorMode = viewMode === 'DIARIAS' ? 'DIARIAS' : 'PJES';

            // Executar Algoritmo
            const selectedModalities = generatorMode === 'DIARIAS'
                ? diariaData.diariaTypes.filter((dt: any) => selectedIds.includes(dt.id))
                : shiftTypes.filter(st => selectedIds.includes(st.id));

            const { schedule: newSchedules, stats } = await runPjesGenerator(
                currentMonth,
                personnel,
                monthlyVolunteers as any,
                shiftTypes,
                selectedModalities,
                schedules,
                schedulingRules,
                ordinaryOfficeServices,
                ordinaryOperationalDays,
                diariaSchedules.diarias,
                diariaData.diariaTypes,
                personnelAssignments,
                generatorMode
            );

            // Diff e Update
            let changesCount = 0;
            const updates: Promise<void>[] = [];

            if (generatorMode === 'DIARIAS') {
                for (const [key, value] of Object.entries(newSchedules)) {
                    // No modo diárias, newSchedules contém o ID da modalidade de diária
                    if (diariaSchedules.diarias[key] !== value) {
                        const parts = key.split('-');
                        const pId = parts.slice(0, -1).join('-');
                        const d = parseInt(parts[parts.length - 1]);
                        updates.push(diariaSchedules.handleUpdateDiaria(pId, d, value ? value as string : null));
                        changesCount++;
                    }
                }
            } else {
                for (const [key, value] of Object.entries(newSchedules)) {
                    if (schedules[key] !== value) {
                        const [pId, d] = key.split('-');
                        updates.push(handleUpdateSchedule(pId, Number(d), value));
                        changesCount++;
                    }
                }
            }

            await Promise.all(updates);

            let message = `Geração concluída (${generatorMode})!\n\n`;
            message += `${changesCount} escalas definidas/alteradas no total.`;

            if (stats.unfilled > 0) {
                message += `\n\nATENÇÃO: ${stats.unfilled} vagas ficaram vazias por falta de pessoal compatível.\n`;
            }

            alert(message);
        } catch (error) {
            console.error(error);
            alert("Erro ao executar robô: " + error);
        } finally {
            setLoading(false);
            setShowGenerator(false);
        }
    };



    const handleClearSchedule = async () => {
        console.log('🔴 [DEBUG] handleClearSchedule CHAMADO!');
        console.log('🔴 [DEBUG] viewMode atual:', viewMode);

        // Tauri retorna uma Promise do confirm, então precisamos fazer await
        const userConfirmed = await window.confirm("⚠️ TEM CERTEZA?\n\nIsso apagará TODA a grade do mês atual.\n\nEssa ação não pode ser desfeita e removerá todos os lançamentos manuais e automáticos do mês.");

        console.log('🔴 [DEBUG] Resultado do confirm:', userConfirmed);

        if (!userConfirmed) {
            console.log('🔴 [DEBUG] Usuário cancelou a confirmação');
            return;
        }

        console.log('🔴 [DEBUG] Confirmação aceita, iniciando limpeza...');
        setLoading(true);

        try {
            // Limpar baseado no modo de visualização
            if (viewMode === 'PJES') {
                console.log('🔴 [DEBUG] Limpando apenas PJES...');
                await handleClearMonth();
            } else if (viewMode === 'DIARIAS') {
                console.log('🔴 [DEBUG] Limpando apenas DIARIAS...');
                await diariaSchedules.handleClearDiarias();
            } else {
                // AMBOS
                console.log('🔴 [DEBUG] Limpando PJES e DIARIAS...');
                await Promise.all([
                    handleClearMonth(),
                    diariaSchedules.handleClearDiarias()
                ]);
            }

            console.log('🔴 [DEBUG] Limpeza concluída com sucesso!');
            alert("✅ Grade limpa com sucesso!");
        } catch (e) {
            console.error('🔴 [DEBUG] ERRO ao limpar grade:', e);
            alert("❌ Erro ao limpar grade: " + e);
        } finally {
            console.log('🔴 [DEBUG] Finalizando, setLoading(false)');
            setLoading(false);
        }
    };

    const fetchVolunteers = async () => {
        setLoading(true);
        try {
            const results = await volunteerService.getByMonth(currentMonth);
            const map: Record<string, MonthlyVolunteer> = {};
            results.forEach(r => {
                map[r.personnel] = {
                    id: r.id,
                    personnel_id: r.personnel,
                    is_volunteer: r.is_volunteer,
                    quota_limit: r.quota_limit,
                    is_diaria_volunteer: r.is_diaria_volunteer,
                    diaria_quota_limit: r.diaria_quota_limit
                };
            });
            setMonthlyVolunteers(map);
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchVolunteers();
    }, [currentMonth]);

    const volunteerPersonnel = useMemo(() => {
        return personnel
            .filter(p => {
                const vol = monthlyVolunteers[p.id];
                if (!vol) return false;
                if (viewMode === 'PJES') return !!vol.is_volunteer;
                if (viewMode === 'DIARIAS') return !!vol.is_diaria_volunteer;
                return !!vol.is_volunteer || !!vol.is_diaria_volunteer;
            })
            .map(p => {
                const vol = monthlyVolunteers[p.id];
                return {
                    ...p,
                    quota_limit: viewMode === 'DIARIAS' ? vol.diaria_quota_limit : vol.quota_limit,
                    // Store both for use in Ambos view if needed, but the primary quota_limit will be mode-specific
                    pjes_quota_limit: vol.quota_limit,
                    diaria_quota_limit: vol.diaria_quota_limit
                };
            })
            .sort((a, b) => {
                // Lógica de Ordenação Customizada:
                // 1. Policiais de EXPEDIENTE no topo
                // 2. Policiais de OPERACIONAL depois
                // 3. Dentro de cada grupo, por antiguidade (Ranking: CEL -> SD)

                const hasOffice = (Object.keys(ordinaryOfficeServices[a.id] || {}).length) > 0;
                const bHasOffice = (Object.keys(ordinaryOfficeServices[b.id] || {}).length) > 0;

                const hasOper = (ordinaryOperationalDays[a.id]?.length || 0) > 0;
                const bHasOper = (ordinaryOperationalDays[b.id]?.length || 0) > 0;

                // Definir "Peso do Grupo"
                // Grupo 0: Expediente
                // Grupo 1: Operacional (sem expediente)
                // Grupo 2: Outros
                const getGroupWeight = (personId: string) => {
                    if ((Object.keys(ordinaryOfficeServices[personId] || {}).length) > 0) return 0;
                    if ((ordinaryOperationalDays[personId]?.length || 0) > 0) return 1;
                    return 2;
                };

                const groupA = getGroupWeight(a.id);
                const groupB = getGroupWeight(b.id);

                if (groupA !== groupB) return groupA - groupB;

                // Se forem do mesmo grupo, ordena por Posto/Graduação
                const weightA = getRankWeight(a.rank);
                const weightB = getRankWeight(b.rank);
                if (weightA !== weightB) return weightA - weightB;

                // Por fim, por nome
                return (a.full_name || a.war_name || "").localeCompare(b.full_name || b.war_name || "");
            });
    }, [personnel, monthlyVolunteers, ordinaryOfficeServices, ordinaryOperationalDays, viewMode]);


    // Filtrar schedules para considerar APENAS os voluntários ativos do mês no resumo
    const filteredSchedules = useMemo(() => {
        const volunteerIds = new Set(volunteerPersonnel.map(p => p.id));
        const filtered: ScheduleMap = {};
        Object.entries(schedules).forEach(([key, value]) => {
            const parts = key.split('-');
            const personId = parts.slice(0, -1).join('-');
            if (volunteerIds.has(personId)) {
                filtered[key] = value;
            }
        });
        return filtered;
    }, [schedules, volunteerPersonnel, viewMode]);

    const [year, month] = currentMonth.split('-').map(Number);
    const daysInMonth = new Date(year, month, 0).getDate();
    const monthLabel = new Date(year, month - 1, 1).toLocaleString('pt-BR', { month: 'long', year: 'numeric' });

    // Função para verificar se um dia é fim de semana
    const isWeekend = (day: number) => {
        const date = new Date(year, month - 1, day);
        const dayOfWeek = date.getDay();
        return dayOfWeek === 0 || dayOfWeek === 6; // 0 = Domingo, 6 = Sábado
    };

    return (
        <div className="space-y-6 h-full flex flex-col animate-fade-in relative">
            {loading && (
                <div className="absolute inset-0 bg-black/50 backdrop-blur-sm z-50 flex flex-col items-center justify-center text-white rounded-xl">
                    <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-white mb-4"></div>
                    <span className="font-bold text-lg animate-pulse">Processando...</span>
                    <span className="text-xs text-white/70 mt-2">Aguardando confirmação do banco de dados</span>
                </div>
            )}
            <header className="flex items-center justify-between sticky top-0 bg-background z-20 pb-4">
                <div>
                    <h2 className="text-2xl font-bold text-white uppercase tracking-tight">Grade PJES</h2>
                    <p className="text-secondary text-sm">Escala mensal de Operações Extras - <span className="text-primary font-bold uppercase">{monthLabel}</span></p>
                </div>
                <div className="flex gap-3 items-end">
                    <div className="flex flex-col gap-1">
                        <label className="text-[10px] uppercase font-bold text-secondary px-1">Visualização</label>
                        <div className="flex bg-sidebar border border-border rounded-lg p-0.5 shadow-inner">
                            <button
                                onClick={() => setViewMode('PJES')}
                                className={cn(
                                    "px-3 py-1 text-[10px] font-bold rounded-md transition-all",
                                    viewMode === 'PJES' ? "bg-primary text-white shadow-sm" : "text-secondary hover:text-white"
                                )}
                            >
                                PJES
                            </button>
                            <button
                                onClick={() => setViewMode('DIARIAS')}
                                className={cn(
                                    "px-3 py-1 text-[10px] font-bold rounded-md transition-all",
                                    viewMode === 'DIARIAS' ? "bg-amber-500 text-white shadow-sm" : "text-secondary hover:text-white"
                                )}
                            >
                                DIÁRIAS
                            </button>
                            <button
                                onClick={() => setViewMode('AMBOS')}
                                className={cn(
                                    "px-3 py-1 text-[10px] font-bold rounded-md transition-all",
                                    viewMode === 'AMBOS' ? "bg-white/10 text-white shadow-sm" : "text-secondary hover:text-white"
                                )}
                            >
                                AMBOS
                            </button>
                        </div>
                    </div>
                    <div className="flex flex-col gap-1">
                        <label className="text-[10px] uppercase font-bold text-secondary px-1">Destaque por Sigla</label>
                        <select
                            value={highlightAbbrev}
                            onChange={(e) => setHighlightAbbrev(e.target.value)}
                            className="bg-sidebar border border-border px-3 py-1.5 rounded-lg text-xs font-bold text-primary focus:outline-none focus:ring-1 focus:ring-primary/50 hover:border-primary/50 transition-all min-w-[140px] shadow-inner"
                        >
                            <option value="">(NENHUM)</option>
                            {shiftTypes.map(st => (
                                <option key={st.id} value={st.abbreviation}>{st.abbreviation} - {st.name}</option>
                            ))}
                        </select>
                    </div>
                    {canEdit && (
                        <>
                            <button
                                onClick={handleClearSchedule}
                                className="flex items-center gap-2 px-3 py-2 bg-danger/10 hover:bg-danger text-danger hover:text-white rounded-lg text-xs font-bold transition-all border border-danger/20 hover:border-danger shadow-lg uppercase tracking-wider"
                                title="Zerar Grade do Mês"
                            >
                                <Trash2 size={16} />
                            </button>
                            <button
                                onClick={() => setShowGenerator(true)}
                                className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-500 hover:to-blue-500 text-white rounded-lg text-xs font-bold transition-all shadow-lg hover:shadow-purple-500/20 uppercase tracking-wider"
                            >
                                <Bot size={16} />
                                Gerador Automático
                            </button>
                        </>
                    )}
                    <button className="bg-sidebar border border-border px-4 py-2 rounded-lg text-xs font-bold text-secondary hover:text-white transition-all uppercase tracking-wider shadow-sm">
                        {monthLabel}
                    </button>
                </div>
            </header>

            <div className="flex-1 flex flex-col min-h-0 border border-border bg-[#1e1e1e] overflow-hidden rounded-xl shadow-2xl">
                {/* Seção Superior: Policiais */}
                <div className="flex-[3] overflow-auto relative min-h-[300px]">
                    <table className="w-full text-[11px] border-collapse relative table-fixed">
                        <thead className="sticky top-0 z-30 bg-[#252526] shadow-sm">
                            <tr>
                                <th className="px-2 py-3 border-b border-r border-border text-[#bbbbbb] font-bold uppercase w-8 sticky left-0 bg-[#252526] z-40 text-center">M</th>
                                <th className="px-2 py-3 border-b border-r border-border text-[#bbbbbb] font-bold uppercase w-16 sticky left-8 bg-[#252526] z-40 text-left">Grad.</th>
                                <th className="px-2 py-3 border-b border-r border-border text-[#bbbbbb] font-bold uppercase w-24 sticky left-24 bg-[#252526] z-40 text-left">Matrícula</th>
                                <th className="px-2 py-3 border-b border-r border-border text-[#bbbbbb] font-bold uppercase w-40 sticky left-48 bg-[#252526] z-40 text-left">Nome</th>
                                <th className={cn(
                                    "px-1 py-3 border-b border-r border-border font-bold uppercase w-12 sticky left-[352px] bg-[#252526] z-40 text-center",
                                    viewMode === 'DIARIAS' ? "text-amber-500" : "text-[#bbbbbb]"
                                )}>Cotas</th>
                                <th className={cn(
                                    "px-1 py-3 border-b border-r border-border font-bold uppercase w-12 sticky left-[400px] bg-[#252526] z-40 text-center",
                                    viewMode === 'DIARIAS' ? "text-amber-500" : "text-[#bbbbbb]"
                                )}>Esc.</th>
                                <th className={cn(
                                    "px-1 py-3 border-b border-r border-border font-bold uppercase w-12 sticky left-[448px] bg-[#252526] z-40 text-center",
                                    viewMode === 'DIARIAS' ? "text-amber-500" : "text-[#bbbbbb]"
                                )}>Saldo</th>

                                {Array.from({ length: daysInMonth }, (_, i) => (
                                    <th key={i + 1} className={cn(
                                        "px-0 py-3 border-b border-r border-border text-center text-[#bbbbbb] w-8 font-bold",
                                        isWeekend(i + 1) && "bg-warning/10"
                                    )}>
                                        {i + 1}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border/30">
                            {loading || parentLoading ? (
                                <tr><td colSpan={daysInMonth + 6} className="p-12 text-center text-secondary italic">Carregando voluntários do mês...</td></tr>
                            ) : volunteerPersonnel.length === 0 ? (
                                <tr>
                                    <td colSpan={daysInMonth + 6} className="p-20 text-center text-secondary">
                                        <RotateCcw className="mx-auto mb-4 opacity-20" size={48} />
                                        <p className="text-lg font-bold">Nenhum voluntário escalado para este mês.</p>
                                        <p className="text-sm">Vá em <span className="text-primary font-bold">PJES &gt; Voluntários</span> para habilitar o efetivo.</p>
                                    </td>
                                </tr>
                            ) : (
                                volunteerPersonnel.map((p) => {
                                    const getShiftWeight = (abbrev: string) => {
                                        const st = shiftTypes.find(s => s.abbreviation === abbrev);
                                        if (!st) return 0;
                                        const timeToMin = (str: string) => {
                                            const [h, m] = str.toLowerCase().replace('h', ':').split(':').map(Number);
                                            return (h * 60) + (m || 0);
                                        };
                                        const start = timeToMin(st.start_time);
                                        const end = timeToMin(st.end_time);
                                        const duration = end <= start ? (1440 - start) + end : end - start;
                                        return duration > 1320 ? 2 : 1;
                                    };

                                    const vol = monthlyVolunteers[p.id];
                                    const isDiariaMode = viewMode === 'DIARIAS' || (viewMode === 'AMBOS' && !!vol?.is_diaria_volunteer && !vol?.is_volunteer);

                                    const scheduledCount = isDiariaMode
                                        ? Object.keys(diariaSchedules.diarias)
                                            .filter(key => key.startsWith(`${p.id}-`)).length
                                        : Object.keys(schedules)
                                            .filter(key => key.startsWith(`${p.id}-`) && schedules[key].trim() !== "")
                                            .reduce((acc, key) => acc + getShiftWeight(schedules[key]), 0);

                                    const quotaLimit = isDiariaMode ? vol?.diaria_quota_limit : vol?.quota_limit;
                                    const remaining = (quotaLimit || 0) - scheduledCount;

                                    return (
                                        <tr key={p.id} className="hover:bg-[#2a2d2e] group border-b border-border/10 transition-colors">
                                            <td className="px-2 py-1.5 border-r border-border bg-[#1e1e1e] sticky left-0 z-30 text-center font-bold text-blue-400 group-hover:bg-[#2a2d2e] text-[10px]">
                                                {p.is_driver === 1 ? (p.cnh_category?.toUpperCase() || 'CNH') : ''}
                                            </td>
                                            <td className="px-2 py-1.5 border-r border-border bg-[#1e1e1e] sticky left-8 z-30 font-bold text-primary truncate group-hover:bg-[#2a2d2e]">
                                                {p.rank}
                                            </td>
                                            <td className="px-2 py-1.5 border-r border-border bg-[#1e1e1e] sticky left-24 z-30 text-secondary font-mono text-[10px] group-hover:bg-[#2a2d2e]">
                                                {p.id_number}
                                            </td>
                                            <td className="px-2 py-1.5 border-r border-border bg-[#1e1e1e] sticky left-48 z-30 font-bold text-white truncate group-hover:bg-[#2a2d2e]">
                                                {p.war_name}
                                            </td>
                                            <td className={cn(
                                                "px-1 py-1.5 border-r border-border bg-[#1e1e1e] sticky left-[352px] z-30 text-center group-hover:bg-[#2a2d2e] font-bold",
                                                isDiariaMode ? "text-amber-500/80" : "text-secondary"
                                            )}>
                                                {quotaLimit}
                                            </td>
                                            <td className={cn(
                                                "px-1 py-1.5 border-r border-border bg-[#1e1e1e] sticky left-[400px] z-30 text-center font-bold group-hover:bg-[#2a2d2e]",
                                                scheduledCount > quotaLimit ? "text-danger" : isDiariaMode ? "text-amber-500" : "text-success"
                                            )}>
                                                {scheduledCount}
                                            </td>
                                            <td className={cn(
                                                "px-1 py-1.5 border-r border-border bg-[#1e1e1e] sticky left-[448px] z-30 text-center font-bold group-hover:bg-[#2a2d2e]",
                                                remaining < 0 ? "text-danger" : isDiariaMode ? "text-amber-300" : "text-secondary"
                                            )}>
                                                {remaining}
                                            </td>

                                            {Array.from({ length: daysInMonth }, (_, i) => {
                                                const day = i + 1;
                                                const isOrdinaryDuty = ordinaryOperationalDays[p.id]?.includes(day);
                                                const officeService = ordinaryOfficeServices[p.id]?.[day];

                                                return (
                                                    <GradeCell
                                                        key={day}
                                                        personId={p.id}
                                                        day={day}
                                                        value={schedules[`${p.id}-${day}`] || ''}
                                                        isOrdinaryDuty={isOrdinaryDuty || false}
                                                        officeService={officeService || null}
                                                        isWeekend={isWeekend(day)}
                                                        isHighlighted={highlightAbbrev ? schedules[`${p.id}-${day}`] === highlightAbbrev : false}
                                                        diariaTypeId={diariaSchedules.diarias[`${p.id}-${day}`] || null}
                                                        diariaTypes={diariaData.diariaTypes}
                                                        shiftTypes={shiftTypes}
                                                        pjesSchedules={schedules}
                                                        ordinaryOperationalDays={ordinaryOperationalDays}
                                                        ordinaryOfficeServices={ordinaryOfficeServices}
                                                        diariaSchedules={diariaSchedules.diarias}
                                                        viewMode={viewMode}
                                                        onUpdatePJES={(val) => {
                                                            if (val && !shiftTypes.some(st => st.abbreviation === val)) {
                                                                handleUpdateSchedule(p.id, day, '');
                                                            } else {
                                                                handleUpdateSchedule(p.id, day, val);
                                                            }
                                                        }}
                                                        onUpdateDiaria={(typeId) => diariaSchedules.handleUpdateDiaria(p.id, day, typeId)}
                                                    />
                                                );
                                            })}
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>

                {/* Seção Inferior: Extras / Resumo */}
                <div className="flex-1 bg-[#252526] border-t border-border flex flex-col min-h-[400px]">
                    {/* Bloco PJES */}
                    <div className={cn("flex flex-col flex-1", viewMode === 'DIARIAS' && "hidden")}>
                        <div className="px-4 py-1.5 bg-[#2d2d2d] flex items-center justify-between border-b border-border/50">
                            <span className="text-[10px] font-bold text-secondary uppercase tracking-widest">Resumo de Atividades / Plantões Extras</span>
                            {canEdit && (
                                <button
                                    onClick={() => {
                                        setEditingShift(null);
                                        setShowShiftModal(true);
                                    }}
                                    className="text-[10px] text-primary hover:underline font-bold"
                                >
                                    + ADICIONAR MODALIDADE
                                </button>
                            )}
                        </div>

                        <div className="flex-1 overflow-auto relative">
                            <table className="w-full text-[11px] border-collapse table-fixed">
                                <thead className="sticky top-0 z-30 bg-[#252526] shadow-inner">
                                    <tr>
                                        <th className="px-2 py-2 border-b border-r border-border w-16 sticky left-0 bg-[#252526] z-40"></th>
                                        <th className="px-2 py-2 border-b border-r border-border text-[#bbbbbb] font-bold uppercase w-24 sticky left-16 bg-[#252526] z-40 text-center">Horário</th>
                                        <th className="px-2 py-2 border-b border-r border-border text-[#bbbbbb] font-bold uppercase w-40 sticky left-40 bg-[#252526] z-40 text-left">Modalidade</th>
                                        <th className="px-1 py-2 border-b border-r border-border text-[#bbbbbb] font-bold uppercase w-12 sticky left-[320px] bg-[#252526] z-40 text-center">Abrev.</th>
                                        <th className="px-1 py-1 border-b border-r border-border text-[#bbbbbb] font-bold uppercase w-24 sticky left-[368px] bg-[#2d2d2d] z-40 text-[9px] text-center leading-tight">Meta / Real / Saldo</th>

                                        {Array.from({ length: daysInMonth }, (_, i) => (
                                            <th key={i + 1} className={cn(
                                                "px-0 py-2 border-b border-r border-border text-center text-[#999999] w-8 font-medium",
                                                isWeekend(i + 1) && "bg-warning/10"
                                            )}>
                                                {i + 1}
                                            </th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-border/20">
                                    {shiftTypes.map((st) => {
                                        const weight = getShiftWeight(st);
                                        const monthTotal = Object.values(filteredSchedules)
                                            .filter(val => val === st.abbreviation)
                                            .length * weight;

                                        const expected = getExpectedQuota(st, year, month);
                                        const diff = monthTotal - expected;
                                        const isHighlighted = highlightAbbrev === st.abbreviation;

                                        return (
                                            <tr key={st.id} className={cn(
                                                "hover:bg-[#2a2d2e] group transition-colors",
                                                isHighlighted && "bg-primary/10 border-l-4 border-l-primary"
                                            )}>
                                                <td className="px-2 py-1.5 border-r border-border bg-[#252526] sticky left-0 z-10 group-hover:bg-[#2a2d2e] flex items-center justify-center gap-1">
                                                    {canEdit && (
                                                        <div className="flex items-center opacity-0 group-hover:opacity-100 transition-opacity">
                                                            <button
                                                                onClick={() => {
                                                                    setEditingShift(st);
                                                                    setShowShiftModal(true);
                                                                }}
                                                                className="p-1 hover:text-white text-secondary"
                                                                title="Editar"
                                                            >
                                                                <Pencil size={12} />
                                                            </button>
                                                            <button
                                                                onClick={async () => {
                                                                    if (await confirm(`Deseja excluir a modalidade ${st.name}?`)) {
                                                                        handleDeleteShiftType(st.id);
                                                                    }
                                                                }}
                                                                className="p-1 hover:text-danger text-secondary"
                                                                title="Excluir"
                                                            >
                                                                <Trash2 size={12} />
                                                            </button>
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="px-2 py-1.5 border-r border-border bg-[#252526] sticky left-16 z-10 text-center text-secondary text-[9px] group-hover:bg-[#2a2d2e] font-mono">
                                                    {st.start_time} - {st.end_time}
                                                </td>
                                                <td className="px-2 py-1.5 border-r border-border bg-[#252526] sticky left-40 z-10 font-bold text-secondary truncate group-hover:bg-[#2a2d2e]">
                                                    {st.name}
                                                </td>
                                                <td className="px-2 py-1.5 border-r border-border bg-[#252526] sticky left-[320px] z-10 text-center text-primary font-bold group-hover:bg-[#2a2d2e]">
                                                    {st.abbreviation}
                                                </td>
                                                <td className="px-1 py-1.5 border-r border-border bg-[#2d2d2d] sticky left-[368px] z-10 text-center text-white font-bold group-hover:bg-[#333333] whitespace-nowrap">
                                                    <div className="flex items-center justify-center gap-1 text-[10px]">
                                                        <span className="text-secondary opacity-50" title={`Esperado (Meta): ${expected}`}>{expected}</span>
                                                        <span className="text-secondary opacity-30">/</span>
                                                        <span className="text-white" title={`No Mês: ${monthTotal}`}>{monthTotal}</span>
                                                        <span className="text-secondary opacity-30">/</span>
                                                        <span className={cn(
                                                            "font-black",
                                                            diff === 0 ? "text-success" : diff > 0 ? "text-primary" : "text-danger"
                                                        )} title={`Diferença: ${diff > 0 ? '+' : ''}${diff}`}>
                                                            {diff > 0 ? `+${diff}` : diff}
                                                        </span>
                                                    </div>
                                                </td>

                                                {Array.from({ length: daysInMonth }, (_, i) => {
                                                    const day = i + 1;
                                                    const date = new Date(year, month - 1, day);
                                                    const weekday = date.getDay();

                                                    let isTargetDay = false;
                                                    if (st.specific_days && st.specific_days.length > 0) {
                                                        const specificDates = st.specific_days.split(',').map(Number);
                                                        if (specificDates.includes(day)) isTargetDay = true;
                                                    } else {
                                                        const mask = st.days_mask ? st.days_mask.split(',').map(Number) : [0, 1, 2, 3, 4, 5, 6];
                                                        if (mask.includes(weekday)) isTargetDay = true;
                                                    }

                                                    const required = isTargetDay ? (st.personnel_count || 1) : 0;
                                                    const count = Object.keys(filteredSchedules).filter(key => {
                                                        const [_, d] = key.split('-');
                                                        return parseInt(d) === day && filteredSchedules[key] === st.abbreviation;
                                                    }).length;

                                                    const isDeficit = isTargetDay && count < required;
                                                    const isComplete = isTargetDay && count >= required && count > 0;

                                                    return (
                                                        <td key={day} className={cn(
                                                            "p-0 border-r border-border/10 text-center h-8 transition-colors",
                                                            isComplete ? "bg-success/10 text-success font-bold" :
                                                                isDeficit ? "bg-danger/10 text-danger font-black animate-pulse" :
                                                                    "text-secondary/30",
                                                            isWeekend(day) && "bg-warning/5"
                                                        )} title={isDeficit ? `Vagas não preenchidas: ${count}/${required}` : ""}>
                                                            {count || 0}
                                                        </td>
                                                    );
                                                })}
                                            </tr>
                                        );
                                    })}
                                    <tr className="bg-[#1e1e1e] border-t-2 border-border shadow-lg">
                                        <td colSpan={5} className="px-4 py-3 sticky left-0 z-30 bg-[#1e1e1e] font-bold text-[#bbbbbb] uppercase text-[10px] border-r border-border">
                                            Total de Policiais em Atividade PJES (Diário)
                                        </td>
                                        {Array.from({ length: daysInMonth }, (_, i) => {
                                            const dailyTotal = Object.keys(filteredSchedules).filter(key => {
                                                const [_, day] = key.split('-');
                                                return parseInt(day) === (i + 1) && filteredSchedules[key] !== "";
                                            }).length;
                                            return (
                                                <td key={i + 1} className={cn(
                                                    "text-center font-bold text-white bg-[#252526] border-r border-border/20",
                                                    isWeekend(i + 1) && "bg-warning/20"
                                                )}>
                                                    {dailyTotal}
                                                </td>
                                            );
                                        })}
                                    </tr>
                                </tbody>
                            </table>
                        </div>
                    </div>

                    {/* Separador de Ênfase */}
                    <div className={cn("h-4 bg-gradient-to-b from-black/50 to-transparent border-t border-white/5", (viewMode === 'PJES' || viewMode === 'DIARIAS') && "hidden")} />

                    {/* Bloco Diárias */}
                    <div className={cn("flex flex-col flex-1", viewMode === 'PJES' && "hidden")}>
                        <DiariaSummary
                            diariaTypes={diariaData.diariaTypes}
                            diarias={diariaSchedules.diarias}
                            daysInMonth={daysInMonth}
                            year={year}
                            month={month}
                            isWeekend={isWeekend}
                            onAdd={() => {
                                setEditingDiaria(null);
                                setShowDiariaModal(true);
                            }}
                            onEdit={(dt) => {
                                setEditingDiaria(dt);
                                setShowDiariaModal(true);
                            }}
                            onDelete={(id) => diariaData.handleDeleteDiariaType(id)}
                        />
                    </div>
                </div>

                <DiariaTypeModal
                    show={showDiariaModal}
                    editingDiaria={editingDiaria}
                    setShow={setShowDiariaModal}
                    onSave={(name, abbr, start, end) => {
                        if (editingDiaria) {
                            diariaData.handleUpdateDiariaType(editingDiaria.id, name, abbr, '#f59e0b', start, end);
                        } else {
                            diariaData.handleAddDiariaType(name, abbr, '#f59e0b', start, end);
                        }
                        setShowDiariaModal(false);
                        setEditingDiaria(null);
                    }}
                />

                <datalist id="pjes-codes">
                    {shiftTypes.map(st => (
                        <option key={st.id} value={st.abbreviation}>{st.name}</option>
                    ))}
                </datalist>

                <datalist id="diaria-codes">
                    {diariaData.diariaTypes.map((dt: any) => (
                        <option key={dt.id} value={dt.abbreviation}>{dt.name}</option>
                    ))}
                </datalist>

                <PjesGeneratorModal
                    isOpen={showGenerator}
                    onClose={() => setShowGenerator(false)}
                    shiftTypes={shiftTypes}
                    diariaTypes={diariaData.diariaTypes}
                    currentMonth={currentMonth}
                    generatorMode={viewMode === 'DIARIAS' ? 'DIARIAS' : 'PJES'}
                    onGenerate={handleRunGenerator}
                />
            </div>
        </div>
    );
};
