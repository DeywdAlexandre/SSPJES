import { Trash2, RotateCcw, Bot, CalendarRange } from 'lucide-react';
import { PjesGeneratorModal } from './PjesGeneratorModal';
import { runPjesGenerator } from '../../logic/pjesAlgorithm';
import { settingsService, volunteerService } from '../../services';
import {
    Person,
    ShiftType,
    ScheduleMap,
    P1Vacation,
    P1Absence,
    MonthlyRoster,
    ScheduleBlock,
    ScheduleBlockReason,
    getRankWeight,
} from '../../types';
import { cn } from '../../lib/utils';
import { useState, useEffect, useMemo } from 'react';
import { DiariaSummary } from './DiariaSummary';
import { GradeCell } from './GradeCell';
import { DiariaTypeModal } from '../DiariaTypeModal';
import { useAuth } from '../../context/AuthContext';
import { PageHeader } from '../ui/PageHeader';
import { PjesTotalsSection } from './pjes/PjesTotalsSection';
import { ClearGradeModal, ClearGradeSelection } from './pjes/ClearGradeModal';
import { resolvePersonReadiness } from '../../logic/personnelStatus';

interface ScheduleBlockMethods {
    blocks: Record<string, ScheduleBlock>;
    blocksCount: number;
    setBlock: (personnelId: string, day: number, reason?: ScheduleBlockReason, note?: string | null) => Promise<void>;
    removeBlock: (personnelId: string, day: number) => Promise<void>;
    clearMonthBlocks: () => Promise<void>;
}

interface PjesGradeViewProps {
    personnel: Person[];
    vacations?: P1Vacation[];
    absences?: P1Absence[];
    schedules: ScheduleMap;
    shiftTypes: ShiftType[];
    loading: boolean;
    currentMonth: string;
    ordinaryOperationalDays: Record<string, number[]>;
    ordinaryOfficeServices: Record<string, Record<number, { start: number; end: number }>>;
    personnelAssignments: Record<string, string>;
    activeRoster?: MonthlyRoster | null;
    scheduleBlockMethods?: ScheduleBlockMethods;
    handleUpdateSchedule: (personnelId: string, day: number, value: string) => Promise<void>;
    handleDeleteShiftType: (id: string) => void;
    setEditingShift: (st: ShiftType | null) => void;
    setShowShiftModal: (show: boolean) => void;
    diariaData: any;
    diariaSchedules: any;
    handleClearMonth: (shiftCodes?: string[]) => Promise<void>;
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
    vacations = [],
    absences = [],
    schedules,
    shiftTypes,
    loading: parentLoading,
    currentMonth,
    ordinaryOperationalDays,
    ordinaryOfficeServices,
    personnelAssignments,
    activeRoster = null,
    scheduleBlockMethods,
    handleUpdateSchedule,
    handleDeleteShiftType,
    setEditingShift,
    setShowShiftModal,
    diariaData,
    diariaSchedules,
    handleClearMonth,
}: PjesGradeViewProps) => {
    const [viewMode, setViewMode] = useState<'PJES' | 'DIARIAS' | 'AMBOS'>('AMBOS');
    const [monthlyVolunteers, setMonthlyVolunteers] = useState<Record<string, MonthlyVolunteer>>({});
    const [loading, setLoading] = useState(true);
    const [showGenerator, setShowGenerator] = useState(false);
    const [showClearModal, setShowClearModal] = useState(false);
    const [highlightAbbrev, setHighlightAbbrev] = useState<string>('');
    const [showDiariaModal, setShowDiariaModal] = useState(false);
    const [editingDiaria, setEditingDiaria] = useState<any>(null);
    const { canEditTab } = useAuth();
    const canEdit = canEditTab('pjes-grade');
    const scheduleBlocks = scheduleBlockMethods?.blocks || {};
    const blocksCount = scheduleBlockMethods?.blocksCount || 0;

    const handleRunGenerator = async (selectedIds: string[]): Promise<string[]> => {
        setLoading(true);
        try {
            const settings = await settingsService.getAll();
            const schedulingRules = {
                ...(settings.scheduling_rules || {
                    day_off_priority: 'first',
                    spacing_rule: 'distribute',
                    consecutive_max: 2,
                    force_driver_balance: true,
                    diaria_pjes_proximity: 'none',
                }),
                weights: settings.algorithm_weights,
            };

            const generatorMode = viewMode === 'DIARIAS' ? 'DIARIAS' : 'PJES';

            // Executar Algoritmo (passa todo o efetivo; férias/indisponibilidade e afastamentos por dia são checados dentro do algoritmo)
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
                generatorMode,
                vacations,
                absences,
                activeRoster,
                scheduleBlocks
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
                        updates.push(diariaSchedules.handleUpdateDiaria(pId, d, value ? (value as string) : null));
                        changesCount++;
                    }
                }
            } else {
                for (const [key, value] of Object.entries(newSchedules)) {
                    if (schedules[key] !== value) {
                        const lastDash = key.lastIndexOf('-');
                        const pId = lastDash > 0 ? key.slice(0, lastDash) : key;
                        const d = lastDash > 0 ? key.slice(lastDash + 1) : '1';
                        updates.push(handleUpdateSchedule(pId, Number(d), value));
                        changesCount++;
                    }
                }
            }

            await Promise.all(updates);

            const resultLogs: string[] = [
                `✅ Geração (${generatorMode}): ${changesCount} escala(s) definida(s)/alterada(s).`,
            ];

            if (stats.unfilled > 0) {
                resultLogs.push(`⚠️ ${stats.unfilled} vaga(s) ficaram vazias por falta de pessoal compatível:`);
                stats.details.slice(0, 5).forEach((detail) => resultLogs.push(`⚠️ ${detail}`));
                if (stats.details.length > 5) {
                    resultLogs.push(`⚠️ ... e mais ${stats.details.length - 5} vaga(s) não preenchida(s).`);
                }
            }

            if (stats.diagnostics.length > 0) {
                resultLogs.push(`📋 Diagnóstico de voluntários sem escala (${stats.diagnostics.length}):`);
                resultLogs.push(...stats.diagnostics);
            }

            return resultLogs;
        } catch (error) {
            console.error(error);
            throw error;
        } finally {
            setLoading(false);
        }
    };

    const handleToggleBlock = async (personnelId: string, day: number, shouldBlock: boolean) => {
        if (!canEdit || !scheduleBlockMethods) return;
        try {
            if (shouldBlock) {
                const key = `${personnelId}-${day}`;
                const cleanupTasks: Promise<void>[] = [];
                if (schedules[key]) {
                    cleanupTasks.push(handleUpdateSchedule(personnelId, day, ''));
                }
                if (diariaSchedules.diarias[key]) {
                    cleanupTasks.push(diariaSchedules.handleUpdateDiaria(personnelId, day, null));
                }
                if (cleanupTasks.length > 0) {
                    await Promise.all(cleanupTasks);
                }
                await scheduleBlockMethods.setBlock(personnelId, day, 'BLOQUEIO_MANUAL', null);
            } else {
                await scheduleBlockMethods.removeBlock(personnelId, day);
            }
        } catch (err) {
            console.error('Erro ao atualizar bloqueio na grade:', err);
            alert('Erro ao atualizar bloqueio (X): ' + err);
        }
    };

    const handleConfirmClear = async (selection: ClearGradeSelection) => {
        setLoading(true);
        try {
            const tasks: Promise<void>[] = [];
            if (selection.pjesShiftCodes === 'ALL') {
                tasks.push(handleClearMonth());
            } else if (
                Array.isArray(selection.pjesShiftCodes) &&
                selection.pjesShiftCodes.length > 0
            ) {
                tasks.push(handleClearMonth(selection.pjesShiftCodes));
            }

            if (selection.diariaTypeIds === 'ALL') {
                tasks.push(diariaSchedules.handleClearDiarias());
            } else if (
                Array.isArray(selection.diariaTypeIds) &&
                selection.diariaTypeIds.length > 0
            ) {
                tasks.push(diariaSchedules.handleClearDiarias(selection.diariaTypeIds));
            }

            if (selection.clearManualBlocks && scheduleBlockMethods) {
                tasks.push(scheduleBlockMethods.clearMonthBlocks());
            }
            await Promise.all(tasks);
        } catch (e) {
            console.error('❌ Erro ao limpar grade:', e);
            alert('❌ Erro ao limpar grade: ' + e);
            throw e;
        } finally {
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
                    diaria_quota_limit: r.diaria_quota_limit,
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
                    pjes_quota_limit: vol.quota_limit,
                    diaria_quota_limit: vol.diaria_quota_limit,
                };
            })
            .sort((a, b) => {
                // 1. Policiais de EXPEDIENTE no topo
                // 2. Policiais de OPERACIONAL depois
                // 3. Policiais da casa sem grupo ordinário definido
                // 4. Policiais externos de outras OMEs ao final
                // Dentro de cada grupo, por antiguidade (Ranking: CEL -> SD)
                const getGroupWeight = (person: Person) => {
                    if (person.is_external) return 3;
                    if (Object.keys(ordinaryOfficeServices[person.id] || {}).length > 0) return 0;
                    if ((ordinaryOperationalDays[person.id]?.length || 0) > 0) return 1;
                    return 2;
                };

                const groupA = getGroupWeight(a);
                const groupB = getGroupWeight(b);

                if (groupA !== groupB) return groupA - groupB;

                const weightA = getRankWeight(a.rank);
                const weightB = getRankWeight(b.rank);
                if (weightA !== weightB) return weightA - weightB;

                return (a.full_name || a.war_name || '').localeCompare(b.full_name || b.war_name || '');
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
    }, [schedules, volunteerPersonnel]);

    const [year, month] = currentMonth.split('-').map(Number);
    const daysInMonth = new Date(year, month, 0).getDate();
    const monthLabel = new Date(year, month - 1, 1).toLocaleString('pt-BR', { month: 'long', year: 'numeric' });

    const isWeekend = (day: number) => {
        const date = new Date(year, month - 1, day);
        const dayOfWeek = date.getDay();
        return dayOfWeek === 0 || dayOfWeek === 6;
    };

    const getShiftWeightLocal = (abbrev: string) => {
        const st = shiftTypes.find(s => s.abbreviation === abbrev);
        if (!st) return 0;
        const timeToMin = (str: string) => {
            const [h, m] = str.toLowerCase().replace('h', ':').split(':').map(Number);
            return h * 60 + (m || 0);
        };
        const start = timeToMin(st.start_time);
        const end = timeToMin(st.end_time);
        const duration = end <= start ? 1440 - start + end : end - start;
        return duration > 1320 ? 2 : 1;
    };

    return (
        <div className="space-y-5 pb-8 relative animate-fade-in">
            {loading && (
                <div className="fixed inset-0 bg-background/75 backdrop-blur-xs z-50 flex flex-col items-center justify-center text-foreground">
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
                                    onClick={() => setShowClearModal(true)}
                                    className="btn-secondary text-danger border-danger/25 bg-danger/10 hover:bg-danger hover:text-white text-xs py-2 px-3"
                                    title="Zerar Grade do Mês"
                                >
                                    <Trash2 size={15} />
                                    <span className="hidden sm:inline">Limpar</span>
                                </button>
                                <button
                                    onClick={() => setShowGenerator(true)}
                                    className="btn-primary text-xs py-2 px-4"
                                >
                                    <Bot size={16} />
                                    Gerador Automático
                                </button>
                            </>
                        )}
                    </div>
                }
            />

            <div className="card-panel overflow-hidden">
                {/* Seção Superior: Policiais */}
                <div className="overflow-auto relative max-h-[62vh] min-h-[280px]">
                    <table
                        className="min-w-full text-[11px] border-collapse relative table-fixed"
                        style={{ width: `${496 + daysInMonth * 32}px` }}
                    >
                        <thead className="sticky top-0 z-30 bg-elevated border-b border-border">
                            <tr>
                                <th className="px-2 py-2.5 border-b border-r border-border text-secondary font-bold uppercase w-8 sticky left-0 bg-elevated z-40 text-center">
                                    M
                                </th>
                                <th className="px-2 py-2.5 border-b border-r border-border text-secondary font-bold uppercase w-16 xl:sticky xl:left-8 bg-elevated xl:z-40 text-left">
                                    Grad.
                                </th>
                                <th className="px-2 py-2.5 border-b border-r border-border text-secondary font-bold uppercase w-24 xl:sticky xl:left-24 bg-elevated xl:z-40 text-left">
                                    Matrícula
                                </th>
                                <th className="px-2 py-2.5 border-b border-r border-border text-secondary font-bold uppercase w-40 sticky left-8 xl:left-48 bg-elevated z-40 text-left">
                                    Nome
                                </th>
                                <th className={cn(
                                    'px-1 py-2.5 border-b border-r border-border font-bold uppercase w-12 xl:sticky xl:left-[352px] bg-elevated xl:z-40 text-center',
                                    viewMode === 'DIARIAS' ? 'text-amber-500' : 'text-secondary'
                                )}>
                                    Cotas
                                </th>
                                <th className={cn(
                                    'px-1 py-2.5 border-b border-r border-border font-bold uppercase w-12 xl:sticky xl:left-[400px] bg-elevated xl:z-40 text-center',
                                    viewMode === 'DIARIAS' ? 'text-amber-500' : 'text-secondary'
                                )}>
                                    Esc.
                                </th>
                                <th className={cn(
                                    'px-1 py-2.5 border-b border-r border-border font-bold uppercase w-12 xl:sticky xl:left-[448px] bg-elevated xl:z-40 text-center',
                                    viewMode === 'DIARIAS' ? 'text-amber-500' : 'text-secondary'
                                )}>
                                    Saldo
                                </th>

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
                                <tr>
                                    <td colSpan={daysInMonth + 7} className="p-12 text-center text-secondary italic">
                                        Carregando voluntários do mês...
                                    </td>
                                </tr>
                            ) : volunteerPersonnel.length === 0 ? (
                                <tr>
                                    <td colSpan={daysInMonth + 7} className="p-16 text-center text-secondary">
                                        <RotateCcw className="mx-auto mb-3 opacity-30" size={40} />
                                        <p className="text-base font-bold text-foreground">
                                            Nenhum voluntário escalado para este mês.
                                        </p>
                                        <p className="text-xs mt-1">
                                            Vá em <span className="text-primary font-semibold">PJES &amp; Diárias &gt; Voluntários &amp; Cotas</span> para habilitar o efetivo.
                                        </p>
                                    </td>
                                </tr>
                            ) : (
                                volunteerPersonnel.map((p) => {
                                    const vol = monthlyVolunteers[p.id];
                                    const isDiariaMode = viewMode === 'DIARIAS' || (viewMode === 'AMBOS' && !!vol?.is_diaria_volunteer && !vol?.is_volunteer);

                                    const scheduledCount = isDiariaMode
                                        ? Object.keys(diariaSchedules.diarias).filter(key => key.startsWith(`${p.id}-`)).length
                                        : Object.keys(schedules)
                                            .filter(key => key.startsWith(`${p.id}-`) && schedules[key].trim() !== '')
                                            .reduce((acc, key) => acc + getShiftWeightLocal(schedules[key]), 0);

                                    const quotaLimit = isDiariaMode ? vol?.diaria_quota_limit : vol?.quota_limit;
                                    const remaining = (quotaLimit || 0) - scheduledCount;
                                    const readiness = resolvePersonReadiness(p, vacations, absences, currentMonth);

                                    return (
                                        <tr key={p.id} className="hover:bg-surface-hover group transition-colors">
                                            <td className="px-2 py-1.5 border-r border-border bg-sidebar sticky left-0 z-30 text-center font-bold text-blue-500 group-hover:bg-surface-hover text-[10px]">
                                                {p.is_driver === 1 ? (p.cnh_category?.toUpperCase() || 'CNH') : ''}
                                            </td>
                                            <td className="px-2 py-1.5 border-r border-border bg-sidebar xl:sticky xl:left-8 xl:z-30 font-semibold text-primary truncate group-hover:bg-surface-hover">
                                                {p.rank}
                                            </td>
                                            <td className="px-2 py-1.5 border-r border-border bg-sidebar xl:sticky xl:left-24 xl:z-30 text-secondary font-mono text-[10px] group-hover:bg-surface-hover">
                                                {p.id_number}
                                            </td>
                                            <td className="px-2 py-1.5 border-r border-border bg-sidebar sticky left-8 xl:left-48 z-30 font-semibold text-foreground group-hover:bg-surface-hover">
                                                <div className="flex items-center justify-between gap-1 min-w-0">
                                                    <span className="truncate">{p.war_name}</span>
                                                    <div className="flex items-center gap-1 shrink-0">
                                                        {p.is_external && p.origin_ome && (
                                                            <span
                                                                className="px-1.5 py-0.2 rounded-full border border-violet-500/30 bg-violet-500/15 text-violet-300 text-[9px] font-bold uppercase shrink-0"
                                                                title={`Efetivo Externo — ${p.origin_ome}`}
                                                            >
                                                                {p.origin_ome}
                                                            </span>
                                                        )}
                                                        {readiness.category !== 'ATIVO' && (
                                                        <span
                                                            className={cn(
                                                                'px-1.5 py-0.2 rounded-full border text-[9px] font-bold uppercase shrink-0',
                                                                readiness.badgeClass
                                                            )}
                                                            title={readiness.obsText || readiness.type}
                                                        >
                                                            {readiness.type}
                                                        </span>
                                                    )}
                                                    </div>
                                                </div>
                                            </td>
                                            <td className={cn(
                                                'px-1 py-1.5 border-r border-border bg-sidebar xl:sticky xl:left-[352px] xl:z-30 text-center group-hover:bg-surface-hover font-bold font-mono',
                                                isDiariaMode ? 'text-amber-500' : 'text-secondary'
                                            )}>
                                                {quotaLimit}
                                            </td>
                                            <td className={cn(
                                                'px-1 py-1.5 border-r border-border bg-sidebar xl:sticky xl:left-[400px] xl:z-30 text-center font-bold font-mono group-hover:bg-surface-hover',
                                                scheduledCount > (quotaLimit || 0) ? 'text-danger' : isDiariaMode ? 'text-amber-500' : 'text-success'
                                            )}>
                                                {scheduledCount}
                                            </td>
                                            <td className={cn(
                                                'px-1 py-1.5 border-r border-border bg-sidebar xl:sticky xl:left-[448px] xl:z-30 text-center font-bold font-mono group-hover:bg-surface-hover',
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
                                                        manualBlock={scheduleBlocks[`${p.id}-${day}`] || null}
                                                        scheduleBlocks={scheduleBlocks}
                                                        viewMode={viewMode}
                                                        onUpdatePJES={(val) => {
                                                            if (val && !shiftTypes.some(st => st.abbreviation === val)) {
                                                                handleUpdateSchedule(p.id, day, '');
                                                            } else {
                                                                handleUpdateSchedule(p.id, day, val);
                                                            }
                                                        }}
                                                        onUpdateDiaria={(typeId) => diariaSchedules.handleUpdateDiaria(p.id, day, typeId)}
                                                        onToggleBlock={(shouldBlock) => handleToggleBlock(p.id, day, shouldBlock)}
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
            </div>

            {/* Resumo PJES */}
            <div className={cn('card-panel overflow-hidden bg-sidebar', viewMode === 'DIARIAS' && 'hidden')}>
                <PjesTotalsSection
                    shiftTypes={shiftTypes}
                    filteredSchedules={filteredSchedules}
                    daysInMonth={daysInMonth}
                    year={year}
                    month={month}
                    highlightAbbrev={highlightAbbrev}
                    canEdit={canEdit}
                    hidden={viewMode === 'DIARIAS'}
                    isWeekend={isWeekend}
                    onAddShiftType={() => {
                        setEditingShift(null);
                        setShowShiftModal(true);
                    }}
                    onEditShiftType={(st) => {
                        setEditingShift(st);
                        setShowShiftModal(true);
                    }}
                    onDeleteShiftType={handleDeleteShiftType}
                />
            </div>

            {/* Resumo Diárias */}
            <div className={cn('card-panel overflow-hidden bg-sidebar', viewMode === 'PJES' && 'hidden')}>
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
                <option value="X">Não escalar / Bloquear dia</option>
                {shiftTypes.map(st => (
                    <option key={st.id} value={st.abbreviation}>{st.name}</option>
                ))}
            </datalist>

            <datalist id="diaria-codes">
                <option value="X">Não escalar / Bloquear dia</option>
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

            <ClearGradeModal
                isOpen={showClearModal}
                currentMonth={currentMonth}
                viewMode={viewMode}
                shiftTypes={shiftTypes}
                diariaTypes={diariaData.diariaTypes}
                schedules={schedules}
                diariaSchedules={diariaSchedules.diarias}
                blocksCount={blocksCount}
                onClose={() => setShowClearModal(false)}
                onConfirm={handleConfirmClear}
            />
        </div>
    );
};
