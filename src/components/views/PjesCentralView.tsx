import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Bot, CalendarDays, LayoutGrid, Paintbrush, Trash2, User } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useOfficeConflictConfig } from '../../hooks/useOfficeConflictConfig';
import { cn } from '../../lib/utils';
import { toast } from '../../lib/feedback';
import { runPjesGenerator } from '../../logic/pjesAlgorithm';
import { resolveMonthlySchedulingRules } from '../../logic/monthlyModalities';
import { resolveAllowOfficeConflict } from '../../logic/officeConflictConfig';
import {
    CentralModalityItem,
    MonthlyVolunteerRecord,
    buildCentralModalities,
    buildRosterGroupIndex,
    computeDayHealth,
} from '../../logic/pjesCentralLogic';
import { settingsService, volunteerService } from '../../services';
import {
    DiariaType,
    MonthlyRoster,
    P1Absence,
    P1Vacation,
    Person,
    ScheduleBlock,
    ScheduleBlockReason,
    ScheduleMap,
    ShiftType,
} from '../../types';
import { PageHeader } from '../ui/PageHeader';
import { PjesGeneratorModal } from './PjesGeneratorModal';
import { ClearGradeModal, ClearGradeSelection } from './pjes/ClearGradeModal';
import { CentralDayView } from './pjes/central/CentralDayView';
import { CentralMatrixView } from './pjes/central/CentralMatrixView';
import { CentralPersonView } from './pjes/central/CentralPersonView';

interface ScheduleBlockMethods {
    blocks: Record<string, ScheduleBlock>;
    blocksCount: number;
    setBlock: (
        personnelId: string,
        day: number,
        reason?: ScheduleBlockReason,
        note?: string | null
    ) => Promise<void>;
    removeBlock: (personnelId: string, day: number) => Promise<void>;
    clearMonthBlocks: () => Promise<void>;
}

interface PjesCentralViewProps {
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
    diariaData: {
        diariaTypes: DiariaType[];
    };
    diariaSchedules: {
        diarias: Record<string, string>;
        handleUpdateDiaria: (personnelId: any, day: number, typeId: string | null) => Promise<void>;
        handleClearDiarias: (diariaTypeIds?: string[]) => Promise<void>;
    };
    handleClearMonth: (shiftCodes?: string[]) => Promise<void>;
}

type CentralSubView = 'day' | 'matrix' | 'person';

export const PjesCentralView = ({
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
    diariaData,
    diariaSchedules,
    handleClearMonth,
}: PjesCentralViewProps) => {
    const { canEditTab } = useAuth();
    const canEdit = canEditTab('pjes-grade');
    const { allowOfficeConflict } = useOfficeConflictConfig();

    const [subView, setSubView] = useState<CentralSubView>('day');
    const [scope, setScope] = useState<'AMBOS' | 'PJES' | 'DIARIAS'>('AMBOS');
    const [selectedDay, setSelectedDay] = useState<number>(1);
    const [monthlyVolunteers, setMonthlyVolunteers] = useState<
        Record<string, MonthlyVolunteerRecord>
    >({});
    const [loading, setLoading] = useState(true);
    const [showGenerator, setShowGenerator] = useState(false);
    const [showClearModal, setShowClearModal] = useState(false);

    const scheduleBlocks = scheduleBlockMethods?.blocks || {};
    const blocksCount = scheduleBlockMethods?.blocksCount || 0;

    const [year, month] = currentMonth.split('-').map(Number);
    const daysInMonth = new Date(year, month, 0).getDate();
    const monthLabel = new Date(year, month - 1, 1).toLocaleString('pt-BR', {
        month: 'long',
        year: 'numeric',
    });

    useEffect(() => {
        if (selectedDay > daysInMonth) {
            setSelectedDay(1);
        }
    }, [daysInMonth, selectedDay]);

    useEffect(() => {
        let active = true;
        const loadVols = async () => {
            setLoading(true);
            try {
                const results = await volunteerService.getByMonth(currentMonth);
                if (!active) return;
                const map: Record<string, MonthlyVolunteerRecord> = {};
                for (const r of results) {
                    map[r.personnel] = {
                        id: r.id,
                        personnel_id: r.personnel,
                        is_volunteer: Boolean(r.is_volunteer),
                        quota_limit: Number(r.quota_limit) || 0,
                        is_diaria_volunteer: Boolean(r.is_diaria_volunteer),
                        diaria_quota_limit: Number(r.diaria_quota_limit) || 0,
                    };
                }
                setMonthlyVolunteers(map);
            } catch (err) {
                console.error('Erro ao carregar voluntários na Central de Escala:', err);
            } finally {
                if (active) setLoading(false);
            }
        };
        loadVols();
        return () => {
            active = false;
        };
    }, [currentMonth]);

    const modalities = useMemo(
        () => buildCentralModalities(shiftTypes, diariaData.diariaTypes, scope),
        [shiftTypes, diariaData.diariaTypes, scope]
    );

    const allModalities = useMemo(
        () => buildCentralModalities(shiftTypes, diariaData.diariaTypes, 'AMBOS'),
        [shiftTypes, diariaData.diariaTypes]
    );

    const groupIndex = useMemo(
        () =>
            buildRosterGroupIndex(
                activeRoster,
                personnel,
                ordinaryOfficeServices,
                ordinaryOperationalDays
            ),
        [activeRoster, personnel, ordinaryOfficeServices, ordinaryOperationalDays]
    );

    const dayHealthList = useMemo(
        () =>
            Array.from({ length: daysInMonth }, (_, i) =>
                computeDayHealth(
                    i + 1,
                    year,
                    month,
                    modalities,
                    personnel,
                    schedules,
                    diariaSchedules.diarias
                )
            ),
        [daysInMonth, year, month, modalities, personnel, schedules, diariaSchedules.diarias]
    );

    const handleAssign = async (
        personId: string,
        modality: CentralModalityItem,
        day: number
    ) => {
        if (!canEdit) return;
        if (modality.kind === 'PJES') {
            await handleUpdateSchedule(personId, day, modality.abbreviation);
        } else {
            await diariaSchedules.handleUpdateDiaria(personId, day, modality.id);
        }
    };

    const handleUnassign = async (
        personId: string,
        modality: CentralModalityItem,
        day: number
    ) => {
        if (!canEdit) return;
        if (modality.kind === 'PJES') {
            await handleUpdateSchedule(personId, day, '');
        } else {
            await diariaSchedules.handleUpdateDiaria(personId, day, null);
        }
    };

    const handleToggleBlock = async (
        personId: string,
        day: number,
        shouldBlock: boolean
    ) => {
        if (!canEdit || !scheduleBlockMethods) return;
        try {
            if (shouldBlock) {
                const key = `${personId}-${day}`;
                const cleanupTasks: Promise<void>[] = [];
                if (schedules[key]) {
                    cleanupTasks.push(handleUpdateSchedule(personId, day, ''));
                }
                if (diariaSchedules.diarias[key]) {
                    cleanupTasks.push(diariaSchedules.handleUpdateDiaria(personId, day, null));
                }
                if (cleanupTasks.length > 0) {
                    await Promise.all(cleanupTasks);
                }
                await scheduleBlockMethods.setBlock(personId, day, 'BLOQUEIO_MANUAL', null);
            } else {
                await scheduleBlockMethods.removeBlock(personId, day);
            }
        } catch (err) {
            console.error('Erro ao atualizar bloqueio na Central de Escala:', err);
            toast.error('Erro ao atualizar bloqueio (X): ' + (err instanceof Error ? err.message : String(err)));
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
            console.error('Erro ao limpar grade:', e);
            toast.error('Erro ao limpar grade: ' + (e instanceof Error ? e.message : String(e)));
            throw e;
        } finally {
            setLoading(false);
        }
    };

    const handleRunGenerator = async (selectedIds: string[]): Promise<string[]> => {
        setLoading(true);
        try {
            const settings = await settingsService.getAll();
            const { rules: monthlyRules } = resolveMonthlySchedulingRules(settings, currentMonth);
            const allowOffice = resolveAllowOfficeConflict(settings);
            const schedulingRules = {
                ...monthlyRules,
                allow_office_conflict: allowOffice,
                weights: settings.algorithm_weights,
            };

            const generatorMode = scope === 'DIARIAS' ? 'DIARIAS' : 'PJES';
            const selectedModalities =
                generatorMode === 'DIARIAS'
                    ? diariaData.diariaTypes.filter((dt) => selectedIds.includes(dt.id))
                    : shiftTypes.filter((st) => selectedIds.includes(st.id));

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

            let changesCount = 0;
            const updates: Promise<void>[] = [];

            if (generatorMode === 'DIARIAS') {
                for (const [key, value] of Object.entries(newSchedules)) {
                    if (diariaSchedules.diarias[key] !== value) {
                        const parts = key.split('-');
                        const pId = parts.slice(0, -1).join('-');
                        const d = parseInt(parts[parts.length - 1], 10);
                        updates.push(
                            diariaSchedules.handleUpdateDiaria(pId, d, value ? String(value) : null)
                        );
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
            if (allowOffice) {
                resultLogs.push(
                    'ℹ️ Choque com Expediente autorizado nesta geração (compensação posterior).'
                );
            }

            if (stats.unfilled > 0) {
                resultLogs.push(
                    `⚠️ ${stats.unfilled} vaga(s) ficaram vazias por falta de pessoal compatível:`
                );
                stats.details.slice(0, 5).forEach((detail) => resultLogs.push(`⚠️ ${detail}`));
                if (stats.details.length > 5) {
                    resultLogs.push(
                        `⚠️ ... e mais ${stats.details.length - 5} vaga(s) não preenchida(s).`
                    );
                }
            }

            if (stats.diagnostics.length > 0) {
                resultLogs.push(
                    `📋 Diagnóstico de voluntários sem escala (${stats.diagnostics.length}):`
                );
                resultLogs.push(...stats.diagnostics);
            }

            return resultLogs;
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="space-y-5 pb-8 relative animate-fade-in">
            {(loading || parentLoading) && (
                <div className="fixed inset-0 bg-background/75 backdrop-blur-xs z-50 flex flex-col items-center justify-center text-foreground">
                    <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary mb-3" />
                    <span className="font-bold text-sm">Sincronizando Central de Escala...</span>
                    <span className="text-xs text-secondary mt-1">
                        Integrada em tempo real com a Grade PJES
                    </span>
                </div>
            )}

            <PageHeader
                icon={<LayoutGrid size={22} />}
                title="Central de Escala PJES & Diárias"
                badge={monthLabel}
                subtitle="Alocação guiada por dia/modalidade, matriz mensal com pincel rápido e agenda individual — sincronizada com a Grade PJES."
                actions={
                    <div className="flex flex-wrap items-center gap-2.5">
                        {/* Alternador das 3 Visões */}
                        <div className="flex bg-elevated border border-border rounded-xl p-0.5">
                            <button
                                type="button"
                                onClick={() => setSubView('day')}
                                className={cn(
                                    'inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer',
                                    subView === 'day'
                                        ? 'bg-primary text-white shadow-2xs'
                                        : 'text-secondary hover:text-foreground'
                                )}
                            >
                                <CalendarDays size={13} />
                                Por Dia
                            </button>
                            <button
                                type="button"
                                onClick={() => setSubView('matrix')}
                                className={cn(
                                    'inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer',
                                    subView === 'matrix'
                                        ? 'bg-primary text-white shadow-2xs'
                                        : 'text-secondary hover:text-foreground'
                                )}
                            >
                                <Paintbrush size={13} />
                                Matriz + Pincel
                            </button>
                            <button
                                type="button"
                                onClick={() => setSubView('person')}
                                className={cn(
                                    'inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer',
                                    subView === 'person'
                                        ? 'bg-primary text-white shadow-2xs'
                                        : 'text-secondary hover:text-foreground'
                                )}
                            >
                                <User size={13} />
                                Por Policial
                            </button>
                        </div>

                        {/* Filtro de Escopo */}
                        <div className="flex bg-elevated border border-border rounded-xl p-0.5">
                            <button
                                type="button"
                                onClick={() => setScope('PJES')}
                                className={cn(
                                    'px-2.5 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer',
                                    scope === 'PJES'
                                        ? 'bg-primary text-white shadow-2xs'
                                        : 'text-secondary hover:text-foreground'
                                )}
                            >
                                PJES
                            </button>
                            <button
                                type="button"
                                onClick={() => setScope('DIARIAS')}
                                className={cn(
                                    'px-2.5 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer',
                                    scope === 'DIARIAS'
                                        ? 'bg-amber-500 text-white shadow-2xs'
                                        : 'text-secondary hover:text-foreground'
                                )}
                            >
                                Diárias
                            </button>
                            <button
                                type="button"
                                onClick={() => setScope('AMBOS')}
                                className={cn(
                                    'px-2.5 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer',
                                    scope === 'AMBOS'
                                        ? 'bg-surface-hover text-foreground shadow-2xs'
                                        : 'text-secondary hover:text-foreground'
                                )}
                            >
                                Ambos
                            </button>
                        </div>

                        {canEdit && (
                            <>
                                <button
                                    type="button"
                                    onClick={() => setShowClearModal(true)}
                                    className="btn-secondary text-danger border-danger/25 bg-danger/10 hover:bg-danger hover:text-white text-xs py-2 px-3"
                                    title="Zerar Grade do Mês"
                                >
                                    <Trash2 size={15} />
                                    <span className="hidden sm:inline">Limpar</span>
                                </button>
                                <button
                                    type="button"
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

            {allowOfficeConflict && (
                <div className="px-4 py-2.5 rounded-xl bg-amber-500/12 border border-amber-500/35 flex items-center gap-2 text-xs font-medium text-amber-300">
                    <AlertTriangle size={14} className="shrink-0" />
                    <span>
                        Choque com Expediente autorizado em Configurações — operação manual e robô
                        liberados para compensação posterior.
                    </span>
                </div>
            )}

            {subView === 'day' && (
                <CentralDayView
                    currentMonth={currentMonth}
                    year={year}
                    month={month}
                    daysInMonth={daysInMonth}
                    selectedDay={selectedDay}
                    onSelectDay={setSelectedDay}
                    modalities={modalities}
                    dayHealthList={dayHealthList}
                    personnel={personnel}
                    volunteers={monthlyVolunteers}
                    vacations={vacations}
                    absences={absences}
                    schedules={schedules}
                    diariaSchedules={diariaSchedules.diarias}
                    shiftTypes={shiftTypes}
                    diariaTypes={diariaData.diariaTypes}
                    ordinaryOperationalDays={ordinaryOperationalDays}
                    ordinaryOfficeServices={ordinaryOfficeServices}
                    scheduleBlocks={scheduleBlocks}
                    groupIndex={groupIndex}
                    canEdit={canEdit}
                    allowOfficeConflict={allowOfficeConflict}
                    onAssign={handleAssign}
                    onUnassign={handleUnassign}
                    onToggleBlock={handleToggleBlock}
                />
            )}

            {subView === 'matrix' && (
                <CentralMatrixView
                    currentMonth={currentMonth}
                    year={year}
                    month={month}
                    daysInMonth={daysInMonth}
                    scope={scope}
                    modalities={modalities}
                    dayHealthList={dayHealthList}
                    personnel={personnel}
                    volunteers={monthlyVolunteers}
                    vacations={vacations}
                    absences={absences}
                    schedules={schedules}
                    diariaSchedules={diariaSchedules.diarias}
                    shiftTypes={shiftTypes}
                    diariaTypes={diariaData.diariaTypes}
                    ordinaryOperationalDays={ordinaryOperationalDays}
                    ordinaryOfficeServices={ordinaryOfficeServices}
                    scheduleBlocks={scheduleBlocks}
                    groupIndex={groupIndex}
                    canEdit={canEdit}
                    allowOfficeConflict={allowOfficeConflict}
                    onAssign={handleAssign}
                    onUnassign={handleUnassign}
                    onToggleBlock={handleToggleBlock}
                    onOpenDayView={(day) => {
                        setSelectedDay(day);
                        setSubView('day');
                    }}
                />
            )}

            {subView === 'person' && (
                <CentralPersonView
                    currentMonth={currentMonth}
                    year={year}
                    month={month}
                    daysInMonth={daysInMonth}
                    modalities={allModalities}
                    personnel={personnel}
                    volunteers={monthlyVolunteers}
                    vacations={vacations}
                    absences={absences}
                    schedules={schedules}
                    diariaSchedules={diariaSchedules.diarias}
                    shiftTypes={shiftTypes}
                    diariaTypes={diariaData.diariaTypes}
                    ordinaryOperationalDays={ordinaryOperationalDays}
                    ordinaryOfficeServices={ordinaryOfficeServices}
                    scheduleBlocks={scheduleBlocks}
                    groupIndex={groupIndex}
                    canEdit={canEdit}
                    onUnassign={handleUnassign}
                    onToggleBlock={handleToggleBlock}
                />
            )}

            <PjesGeneratorModal
                isOpen={showGenerator}
                onClose={() => setShowGenerator(false)}
                shiftTypes={shiftTypes}
                diariaTypes={diariaData.diariaTypes}
                currentMonth={currentMonth}
                generatorMode={scope === 'DIARIAS' ? 'DIARIAS' : 'PJES'}
                onGenerate={handleRunGenerator}
            />

            <ClearGradeModal
                isOpen={showClearModal}
                currentMonth={currentMonth}
                viewMode={scope}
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
