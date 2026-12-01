import { Pencil, Trash2, RotateCcw, Bot, CalendarRange } from 'lucide-react';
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
import { PageHeader } from '../ui/PageHeader';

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
        <div className="space-y-5 h-full flex flex-col relative">
            {loading && (
                <div className="absolute inset-0 bg-background/75 backdrop-blur-xs z-50 flex flex-col items-center justify-center text-foreground rounded-xl">
                    <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary mb-3"></div>
                    <span className="font-bold text-sm">Processando grade...</span>
                    <span className="text-xs text-secondary mt-1">Atualizando escalas do mês</span>
                </div>
            )}

            <PageHeader
                icon={<CalendarRange size={22} />}
                title="Grade PJES & Diárias"
                badge={monthLabel}
                subtitle="Escala mensal de operações extras e diárias com validação automática de conflitos."
                actions={
                    <div className="flex flex-wrap items-center gap-2.5">
                        {/* Segmented Control */}
                        <div className="flex bg-elevated border border-border rounded-xl p-0.5">
                            <button
                                onClick={() => setViewMode('PJES')}
                                className={cn(
                                    'px-3 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer',
                                    viewMode === 'PJES'
                                        ? 'bg-primary text-white shadow-2xs'
                                        : 'text-secondary hover:text-foreground'
                                )}
                            >
                                PJES
                            </button>
                            <button
                                onClick={() => setViewMode('DIARIAS')}
                                className={cn(
                                    'px-3 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer',
                                    viewMode === 'DIARIAS'
                                        ? 'bg-amber-500 text-white shadow-2xs'
                                        : 'text-secondary hover:text-foreground'
                                )}
                            >
                                Diárias
                            </button>
                            <button
                                onClick={() => setViewMode('AMBOS')}
                                className={cn(
                                    'px-3 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer',
                                    viewMode === 'AMBOS'
                                        ? 'bg-surface-hover text-foreground shadow-2xs'
                                        : 'text-secondary hover:text-foreground'
                                )}
                            >
                                Ambos
                            </button>
                        </div>

                        {/* Destaque por sigla */}
                        <select
                            value={highlightAbbrev}
                            onChange={(e) => setHighlightAbbrev(e.target.value)}
                            className="input-field py-1.5 text-xs font-semibold min-w-[160px]"
                            title="Destacar modalidade na grade"
                        >
                            <option value="">Destaque: Nenhum</option>
                            {shiftTypes.map((st) => (
                                <option key={st.id} value={st.abbreviation}>
                                    {st.abbreviation} — {st.name}
                                </option>
                            ))}
                        </select>

                        {canEdit && (
                            <>
                                <button
                                    onClick={handleClearSchedule}
                                    className="inline-flex items-center gap-1.5 px-3 py-2 bg-danger/10 hover:bg-danger text-danger hover:text-white rounded-lg text-xs font-semibold transition-all border border-danger/25 cursor-pointer"
                                    title="Zerar Grade do Mês"
                                >
                                    <Trash2 size={15} />
                                    <span className="hidden sm:inline">Limpar</span>
                                </button>
                                <button
                                    onClick={() => setShowGenerator(true)}
                                    className="inline-flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-primary to-indigo-600 hover:brightness-110 text-white rounded-lg text-xs font-semibold transition-all shadow-md shadow-primary/20 cursor-pointer"
                                >
                                    <Bot size={16} />
                                    Gerador Automático
                                </button>
                            </>
                        )}
                    </div>
                }
            />

            <div className="flex-1 flex flex-col min-h-0 card-panel overflow-hidden">
                {/* Seção Superior: Policiais */}
                <div className="flex-[3] overflow-auto relative min-h-[300px]">
                    <table className="w-full text-[11px] border-collapse relative table-fixed">
                        <thead className="sticky top-0 z-30 bg-elevated border-b border-border">
                            <tr>
                                <th className="px-2 py-2.5 border-b border-r border-border text-secondary font-bold uppercase w-8 sticky left-0 bg-elevated z-40 text-center">M</th>
                                <th className="px-2 py-2.5 border-b border-r border-border text-secondary font-bold uppercase w-16 sticky left-8 bg-elevated z-40 text-left">Grad.</th>
                                <th className="px-2 py-2.5 border-b border-r border-border text-secondary font-bold uppercase w-24 sticky left-24 bg-elevated z-40 text-left">Matrícula</th>
                                <th className="px-2 py-2.5 border-b border-r border-border text-secondary font-bold uppercase w-40 sticky left-48 bg-elevated z-40 text-left">Nome</th>
                                <th className={cn(
                                    'px-1 py-2.5 border-b border-r border-border font-bold uppercase w-12 sticky left-[352px] bg-elevated z-40 text-center',
                                    viewMode === 'DIARIAS' ? 'text-amber-500' : 'text-secondary'
                                )}>Cotas</th>
                                <th className={cn(
                                    'px-1 py-2.5 border-b border-r border-border font-bold uppercase w-12 sticky left-[400px] bg-elevated z-40 text-center',
                                    viewMode === 'DIARIAS' ? 'text-amber-500' : 'text-secondary'
                                )}>Esc.</th>
                                <th className={cn(
                                    'px-1 py-2.5 border-b border-r border-border font-bold uppercase w-12 sticky left-[448px] bg-elevated z-40 text-center',
                                    viewMode === 'DIARIAS' ? 'text-amber-500' : 'text-secondary'
                                )}>Saldo</th>

                                {Array.from({ length: daysInMonth }, (_, i) => (
                                    <th key={i + 1} className={cn(
                                        'px-0 py-2.5 border-b border-r border-border text-center text-secondary w-8 font-bold',
                                        isWeekend(i + 1) && 'bg-warning/10 text-amber-500'
                                    )}>
                                        {i + 1}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border/40">
                            {loading || parentLoading ? (
                                <tr><td colSpan={daysInMonth + 7} className="p-12 text-center text-secondary italic">Carregando voluntários do mês...</td></tr>
                            ) : volunteerPersonnel.length === 0 ? (
                                <tr>
                                    <td colSpan={daysInMonth + 7} className="p-16 text-center text-secondary">
                                        <RotateCcw className="mx-auto mb-3 opacity-30" size={40} />
                                        <p className="text-base font-bold text-foreground">Nenhum voluntário escalado para este mês.</p>
                                        <p className="text-xs mt-1">Vá em <span className="text-primary font-semibold">PJES &amp; Diárias &gt; Voluntários &amp; Cotas</span> para habilitar o efetivo.</p>
                                    </td>
                                </tr>
                            ) : (
                                volunteerPersonnel.map((p) => {
                                    const getShiftWeightLocal = (abbrev: string) => {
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
                                            .filter(key => key.startsWith(`${p.id}-`) && schedules[key].trim() !== '')
                                            .reduce((acc, key) => acc + getShiftWeightLocal(schedules[key]), 0);

                                    const quotaLimit = isDiariaMode ? vol?.diaria_quota_limit : vol?.quota_limit;
                                    const remaining = (quotaLimit || 0) - scheduledCount;

                                    return (
                                        <tr key={p.id} className="hover:bg-surface-hover group transition-colors">
                                            <td className="px-2 py-1.5 border-r border-border bg-sidebar sticky left-0 z-30 text-center font-bold text-blue-500 group-hover:bg-surface-hover text-[10px]">
                                                {p.is_driver === 1 ? (p.cnh_category?.toUpperCase() || 'CNH') : ''}
                                            </td>
                                            <td className="px-2 py-1.5 border-r border-border bg-sidebar sticky left-8 z-30 font-semibold text-primary truncate group-hover:bg-surface-hover">
                                                {p.rank}
                                            </td>
                                            <td className="px-2 py-1.5 border-r border-border bg-sidebar sticky left-24 z-30 text-secondary font-mono text-[10px] group-hover:bg-surface-hover">
                                                {p.id_number}
                                            </td>
                                            <td className="px-2 py-1.5 border-r border-border bg-sidebar sticky left-48 z-30 font-semibold text-foreground truncate group-hover:bg-surface-hover">
                                                {p.war_name}
                                            </td>
                                            <td className={cn(
                                                'px-1 py-1.5 border-r border-border bg-sidebar sticky left-[352px] z-30 text-center group-hover:bg-surface-hover font-bold font-mono',
                                                isDiariaMode ? 'text-amber-500' : 'text-secondary'
                                            )}>
                                                {quotaLimit}
                                            </td>
                                            <td className={cn(
                                                'px-1 py-1.5 border-r border-border bg-sidebar sticky left-[400px] z-30 text-center font-bold font-mono group-hover:bg-surface-hover',
                                                scheduledCount > (quotaLimit || 0) ? 'text-danger' : isDiariaMode ? 'text-amber-500' : 'text-success'
                                            )}>
                                                {scheduledCount}
                                            </td>
                                            <td className={cn(
                                                'px-1 py-1.5 border-r border-border bg-sidebar sticky left-[448px] z-30 text-center font-bold font-mono group-hover:bg-surface-hover',
                                                remaining < 0 ? 'text-danger' : isDiariaMode ? 'text-amber-500' : 'text-secondary'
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
                <div className="flex-1 bg-sidebar border-t border-border flex flex-col min-h-[380px]">
                    {/* Bloco PJES */}
                    <div className={cn('flex flex-col flex-1', viewMode === 'DIARIAS' && 'hidden')}>
                        <div className="px-4 py-2 bg-elevated flex items-center justify-between border-b border-border">
                            <span className="text-[11px] font-bold text-secondary uppercase tracking-wider">
                                Resumo de Atividades / Plantões Extras
                            </span>
                            {canEdit && (
                                <button
                                    onClick={() => {
                                        setEditingShift(null);
                                        setShowShiftModal(true);
                                    }}
                                    className="text-[11px] text-primary hover:underline font-semibold cursor-pointer"
                                >
                                    + Adicionar Modalidade
                                </button>
                            )}
                        </div>

                        <div className="flex-1 overflow-auto relative">
                            <table className="w-full text-[11px] border-collapse table-fixed">
                                <thead className="sticky top-0 z-30 bg-elevated">
                                    <tr>
                                        <th className="px-2 py-2 border-b border-r border-border w-16 sticky left-0 bg-elevated z-40"></th>
                                        <th className="px-2 py-2 border-b border-r border-border text-secondary font-bold uppercase w-24 sticky left-16 bg-elevated z-40 text-center">Horário</th>
                                        <th className="px-2 py-2 border-b border-r border-border text-secondary font-bold uppercase w-40 sticky left-40 bg-elevated z-40 text-left">Modalidade</th>
                                        <th className="px-1 py-2 border-b border-r border-border text-secondary font-bold uppercase w-12 sticky left-[320px] bg-elevated z-40 text-center">Abrev.</th>
                                        <th className="px-1 py-1 border-b border-r border-border text-secondary font-bold uppercase w-24 sticky left-[368px] bg-surface z-40 text-[9px] text-center leading-tight">Meta / Real / Saldo</th>

                                        {Array.from({ length: daysInMonth }, (_, i) => (
                                            <th key={i + 1} className={cn(
                                                'px-0 py-2 border-b border-r border-border text-center text-secondary w-8 font-semibold',
                                                isWeekend(i + 1) && 'bg-warning/10'
                                            )}>
                                                {i + 1}
                                            </th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-border/40">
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
                                                'hover:bg-surface-hover group transition-colors',
                                                isHighlighted && 'bg-primary/10 border-l-4 border-l-primary'
                                            )}>
                                                <td className="px-2 py-1.5 border-r border-border bg-sidebar sticky left-0 z-10 group-hover:bg-surface-hover flex items-center justify-center gap-1">
                                                    {canEdit && (
                                                        <div className="flex items-center opacity-0 group-hover:opacity-100 transition-opacity">
                                                            <button
                                                                onClick={() => {
                                                                    setEditingShift(st);
                                                                    setShowShiftModal(true);
                                                                }}
                                                                className="p-1 hover:text-foreground text-secondary cursor-pointer"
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
                                                                className="p-1 hover:text-danger text-secondary cursor-pointer"
                                                                title="Excluir"
                                                            >
                                                                <Trash2 size={12} />
                                                            </button>
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="px-2 py-1.5 border-r border-border bg-sidebar sticky left-16 z-10 text-center text-secondary text-[9px] group-hover:bg-surface-hover font-mono">
                                                    {st.start_time} - {st.end_time}
                                                </td>
                                                <td className="px-2 py-1.5 border-r border-border bg-sidebar sticky left-40 z-10 font-semibold text-foreground truncate group-hover:bg-surface-hover">
                                                    {st.name}
                                                </td>
                                                <td className="px-2 py-1.5 border-r border-border bg-sidebar sticky left-[320px] z-10 text-center text-primary font-bold group-hover:bg-surface-hover">
                                                    {st.abbreviation}
                                                </td>
                                                <td className="px-1 py-1.5 border-r border-border bg-elevated sticky left-[368px] z-10 text-center text-foreground font-bold group-hover:bg-surface-hover whitespace-nowrap">
                                                    <div className="flex items-center justify-center gap-1 text-[10px] font-mono">
                                                        <span className="text-secondary" title={`Esperado (Meta): ${expected}`}>{expected}</span>
                                                        <span className="text-secondary/40">/</span>
                                                        <span className="text-foreground" title={`No Mês: ${monthTotal}`}>{monthTotal}</span>
                                                        <span className="text-secondary/40">/</span>
                                                        <span className={cn(
                                                            'font-bold',
                                                            diff === 0 ? 'text-success' : diff > 0 ? 'text-primary' : 'text-danger'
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
                                                        const [, d] = key.split('-');
                                                        return parseInt(d) === day && filteredSchedules[key] === st.abbreviation;
                                                    }).length;

                                                    const isDeficit = isTargetDay && count < required;
                                                    const isComplete = isTargetDay && count >= required && count > 0;

                                                    return (
                                                        <td key={day} className={cn(
                                                            'p-0 border-r border-border/20 text-center h-8 transition-colors font-mono',
                                                            isComplete ? 'bg-emerald-500/12 text-emerald-500 font-bold' :
                                                                isDeficit ? 'bg-rose-500/15 text-rose-500 font-bold animate-pulse' :
                                                                    'text-secondary/35',
                                                            isWeekend(day) && 'bg-warning/5'
                                                        )} title={isDeficit ? `Vagas não preenchidas: ${count}/${required}` : ''}>
                                                            {count || 0}
                                                        </td>
                                                    );
                                                })}
                                            </tr>
                                        );
                                    })}
                                    <tr className="bg-elevated border-t-2 border-border">
                                        <td colSpan={5} className="px-4 py-2.5 sticky left-0 z-30 bg-elevated font-bold text-foreground uppercase text-[10px] border-r border-border">
                                            Total de Policiais em Atividade PJES (Diário)
                                        </td>
                                        {Array.from({ length: daysInMonth }, (_, i) => {
                                            const dailyTotal = Object.keys(filteredSchedules).filter(key => {
                                                const [, day] = key.split('-');
                                                return parseInt(day) === (i + 1) && filteredSchedules[key] !== '';
                                            }).length;
                                            return (
                                                <td key={i + 1} className={cn(
                                                    'text-center font-bold font-mono text-foreground bg-elevated border-r border-border/20',
                                                    isWeekend(i + 1) && 'bg-warning/15'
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

                    {/* Separador */}
                    <div className={cn('h-2 bg-background border-y border-border', (viewMode === 'PJES' || viewMode === 'DIARIAS') && 'hidden')} />

                    {/* Bloco Diárias */}
                    <div className={cn('flex flex-col flex-1', viewMode === 'PJES' && 'hidden')}>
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
