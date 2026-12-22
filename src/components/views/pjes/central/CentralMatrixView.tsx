import { useMemo, useState } from 'react';
import { Eraser, Paintbrush, Search, XCircle } from 'lucide-react';
import { cn } from '../../../../lib/utils';
import {
    DiariaType,
    P1Absence,
    P1Vacation,
    Person,
    ScheduleBlock,
    ScheduleMap,
    ShiftType,
    getRankWeight,
} from '../../../../types';
import {
    CentralModalityItem,
    DayHealth,
    MonthlyVolunteerRecord,
    RosterGroupIndex,
    evaluatePersonEligibility,
    getAssignedPersonnelForModality,
    getPersonMonthlyCounts,
    isModalityActiveOnDay,
} from '../../../../logic/pjesCentralLogic';
import { resolvePersonReadiness } from '../../../../logic/personnelStatus';

interface CentralMatrixViewProps {
    currentMonth: string;
    year: number;
    month: number;
    daysInMonth: number;
    scope: 'AMBOS' | 'PJES' | 'DIARIAS';
    modalities: CentralModalityItem[];
    dayHealthList: DayHealth[];
    personnel: Person[];
    volunteers: Record<string, MonthlyVolunteerRecord>;
    vacations: P1Vacation[];
    absences: P1Absence[];
    schedules: ScheduleMap;
    diariaSchedules: Record<string, string>;
    shiftTypes: ShiftType[];
    diariaTypes: DiariaType[];
    ordinaryOperationalDays: Record<string, number[]>;
    ordinaryOfficeServices: Record<string, Record<number, { start: number; end: number }>>;
    scheduleBlocks: Record<string, ScheduleBlock>;
    groupIndex: RosterGroupIndex;
    canEdit: boolean;
    allowOfficeConflict?: boolean;
    onAssign: (personId: string, modality: CentralModalityItem, day: number) => Promise<void>;
    onUnassign: (personId: string, modality: CentralModalityItem, day: number) => Promise<void>;
    onToggleBlock: (personId: string, day: number, shouldBlock: boolean) => Promise<void>;
    onOpenDayView: (day: number) => void;
}

type MatrixFilter = 'ALL' | 'EXPEDIENTE' | 'OPERACIONAL' | 'WITH_BALANCE';

const WEEKDAY_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

export const CentralMatrixView = ({
    currentMonth,
    year,
    month,
    daysInMonth,
    scope,
    modalities,
    dayHealthList,
    personnel,
    volunteers,
    vacations,
    absences,
    schedules,
    diariaSchedules,
    shiftTypes,
    diariaTypes,
    ordinaryOperationalDays,
    ordinaryOfficeServices,
    scheduleBlocks,
    groupIndex,
    canEdit,
    allowOfficeConflict = false,
    onAssign,
    onUnassign,
    onToggleBlock,
    onOpenDayView,
}: CentralMatrixViewProps) => {
    const [selectedBrush, setSelectedBrush] = useState<string>(
        () => modalities[0]?.key || 'BLOCK'
    );
    const [searchTerm, setSearchTerm] = useState('');
    const [matrixFilter, setMatrixFilter] = useState<MatrixFilter>('ALL');
    const [feedback, setFeedback] = useState<{ type: 'ok' | 'err' | 'info'; text: string } | null>(
        null
    );

    const activeBrushModality = useMemo(
        () => modalities.find((m) => m.key === selectedBrush) || null,
        [modalities, selectedBrush]
    );

    const diariaById = useMemo(
        () => new Map(diariaTypes.map((dt) => [dt.id, dt])),
        [diariaTypes]
    );

    const filteredPersonnel = useMemo(() => {
        const query = searchTerm.trim().toLowerCase();

        return personnel
            .filter((p) => {
                const vol = volunteers[p.id];
                if (!vol) return false;
                if (scope === 'PJES' && !vol.is_volunteer) return false;
                if (scope === 'DIARIAS' && !vol.is_diaria_volunteer) return false;
                if (scope === 'AMBOS' && !vol.is_volunteer && !vol.is_diaria_volunteer) return false;

                if (query) {
                    const hay = `${p.rank} ${p.war_name} ${p.full_name || ''} ${p.id_number}`.toLowerCase();
                    if (!hay.includes(query)) return false;
                }

                const groups = groupIndex.groupsByPerson.get(p.id);
                if (matrixFilter === 'EXPEDIENTE' && !groups?.has('EXPEDIENTE')) return false;
                if (matrixFilter === 'OPERACIONAL' && !groups?.has('OPERACIONAL')) return false;
                if (matrixFilter === 'WITH_BALANCE') {
                    const c = getPersonMonthlyCounts(p.id, schedules, diariaSchedules, shiftTypes);
                    const hasPjesBal = Boolean(vol.is_volunteer) && (vol.quota_limit || 0) - c.pjesUsed > 0;
                    const hasDiariaBal =
                        Boolean(vol.is_diaria_volunteer) &&
                        (vol.diaria_quota_limit || 0) - c.diariaUsed > 0;
                    if (scope === 'PJES' && !hasPjesBal) return false;
                    if (scope === 'DIARIAS' && !hasDiariaBal) return false;
                    if (scope === 'AMBOS' && !hasPjesBal && !hasDiariaBal) return false;
                }
                return true;
            })
            .sort((a, b) => {
                const getGroupRank = (pid: string) => {
                    const g = groupIndex.groupsByPerson.get(pid);
                    if (g?.has('EXPEDIENTE')) return 0;
                    if (g?.has('OPERACIONAL')) return 1;
                    return 2;
                };
                const ga = getGroupRank(a.id);
                const gb = getGroupRank(b.id);
                if (ga !== gb) return ga - gb;
                const wDiff = getRankWeight(a.rank) - getRankWeight(b.rank);
                if (wDiff !== 0) return wDiff;
                return (a.war_name || '').localeCompare(b.war_name || '', 'pt-BR');
            });
    }, [
        personnel,
        volunteers,
        scope,
        searchTerm,
        matrixFilter,
        groupIndex,
        schedules,
        diariaSchedules,
        shiftTypes,
    ]);

    const handleCellClick = async (person: Person, day: number) => {
        if (!canEdit) return;
        const isOrd = Boolean(ordinaryOperationalDays[person.id]?.includes(day));
        if (isOrd) {
            setFeedback({
                type: 'err',
                text: `Dia ${day}: ${person.rank} ${person.war_name} está em Escala Ordinária (24h).`,
            });
            return;
        }

        const key = `${person.id}-${day}`;
        const existingBlock = scheduleBlocks[key];
        const isBlocked = Boolean(existingBlock && existingBlock.reason !== 'PERMUTA_SAI');

        if (selectedBrush === 'BLOCK') {
            await onToggleBlock(person.id, day, !isBlocked);
            setFeedback({
                type: 'info',
                text: isBlocked
                    ? `Bloqueio X removido de ${person.rank} ${person.war_name} no dia ${day}.`
                    : `Bloqueio X marcado para ${person.rank} ${person.war_name} no dia ${day}.`,
            });
            return;
        }

        if (selectedBrush === 'CLEAR') {
            if (isBlocked) {
                await onToggleBlock(person.id, day, false);
            }
            const pjesVal = schedules[key];
            if (pjesVal) {
                const stMod = modalities.find(
                    (m) => m.kind === 'PJES' && m.abbreviation === pjesVal
                );
                if (stMod) await onUnassign(person.id, stMod, day);
            }
            const diariaVal = diariaSchedules[key];
            if (diariaVal) {
                const dtMod = modalities.find((m) => m.kind === 'DIARIA' && m.id === diariaVal);
                if (dtMod) await onUnassign(person.id, dtMod, day);
            }
            setFeedback({
                type: 'info',
                text: `Célula limpa: ${person.rank} ${person.war_name} (dia ${day}).`,
            });
            return;
        }

        const mod = activeBrushModality;
        if (!mod) return;

        if (!isModalityActiveOnDay(mod.raw, year, month, day)) {
            setFeedback({
                type: 'err',
                text: `${mod.name} não opera no dia ${day}.`,
            });
            return;
        }

        const alreadySame =
            (mod.kind === 'PJES' && schedules[key] === mod.abbreviation) ||
            (mod.kind === 'DIARIA' && diariaSchedules[key] === mod.id);

        if (alreadySame) {
            await onUnassign(person.id, mod, day);
            setFeedback({
                type: 'info',
                text: `${person.rank} ${person.war_name} removido de ${mod.abbreviation} no dia ${day}.`,
            });
            return;
        }

        const assignedInMod = getAssignedPersonnelForModality(
            mod,
            day,
            personnel,
            schedules,
            diariaSchedules
        );

        const elig = evaluatePersonEligibility({
            person,
            modality: mod,
            day,
            currentMonth,
            volunteers,
            vacations,
            absences,
            schedules,
            diariaSchedules,
            shiftTypes,
            diariaTypes,
            ordinaryOperationalDays,
            ordinaryOfficeServices,
            scheduleBlocks,
            groupIndex,
            assignedInModality: assignedInMod,
            allowOfficeConflict,
        });

        if (!elig.ok) {
            setFeedback({
                type: 'err',
                text: `Impedido (${person.rank} ${person.war_name}, dia ${day}): ${elig.reason}.`,
            });
            return;
        }

        await onAssign(person.id, mod, day);
        setFeedback({
            type: 'ok',
            text: `${person.rank} ${person.war_name} escalado em ${mod.abbreviation} no dia ${day}.`,
        });
    };

    return (
        <div className="space-y-4">
            {/* Barra do Modo Pincel + Filtros */}
            <div className="card-panel p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                        <Paintbrush size={16} className="text-primary shrink-0" />
                        <div>
                            <h2 className="text-sm font-bold text-foreground">
                                Modo Pincel (1 clique por célula)
                            </h2>
                            <p className="text-xs text-secondary">
                                {canEdit
                                    ? 'Selecione um carimbo e clique nos dias da tabela para escalar, remover ou marcar X sem digitar siglas.'
                                    : 'Modo somente leitura.'}
                            </p>
                        </div>
                    </div>

                    {feedback && (
                        <span
                            className={cn(
                                'px-3 py-1 rounded-lg text-xs font-semibold border',
                                feedback.type === 'ok'
                                    ? 'bg-emerald-500/12 text-emerald-500 border-emerald-500/30'
                                    : feedback.type === 'err'
                                      ? 'bg-rose-500/12 text-rose-500 border-rose-500/30'
                                      : 'bg-primary/12 text-primary border-primary/30'
                            )}
                        >
                            {feedback.text}
                        </span>
                    )}
                </div>

                {canEdit && (
                    <div className="flex flex-wrap gap-2">
                        {modalities.map((mod) => {
                            const active = selectedBrush === mod.key;
                            const isDiaria = mod.kind === 'DIARIA';
                            return (
                                <button
                                    key={mod.key}
                                    type="button"
                                    onClick={() => {
                                        setSelectedBrush(mod.key);
                                        setFeedback(null);
                                    }}
                                    className={cn(
                                        'px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all cursor-pointer',
                                        active
                                            ? isDiaria
                                                ? 'bg-amber-500 text-white border-amber-500 shadow-xs'
                                                : 'bg-primary text-white border-primary shadow-xs'
                                            : 'bg-elevated/60 border-border text-foreground hover:border-primary/50'
                                    )}
                                >
                                    <span className="font-mono font-bold mr-1">{mod.abbreviation}</span>
                                    · {mod.name}
                                </button>
                            );
                        })}

                        <button
                            type="button"
                            onClick={() => {
                                setSelectedBrush('BLOCK');
                                setFeedback(null);
                            }}
                            className={cn(
                                'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all cursor-pointer',
                                selectedBrush === 'BLOCK'
                                    ? 'bg-rose-600 text-white border-rose-600 shadow-xs'
                                    : 'bg-elevated/60 border-border text-rose-500 hover:border-rose-500/50'
                            )}
                        >
                            <XCircle size={13} />
                            X · Bloquear / Permuta
                        </button>

                        <button
                            type="button"
                            onClick={() => {
                                setSelectedBrush('CLEAR');
                                setFeedback(null);
                            }}
                            className={cn(
                                'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all cursor-pointer',
                                selectedBrush === 'CLEAR'
                                    ? 'bg-slate-700 text-white border-slate-700 shadow-xs'
                                    : 'bg-elevated/60 border-border text-secondary hover:text-foreground'
                            )}
                        >
                            <Eraser size={13} />
                            Borracha (Limpar)
                        </button>
                    </div>
                )}

                <div className="pt-2 border-t border-border/60 flex flex-wrap items-center justify-between gap-3">
                    <div className="relative flex-1 min-w-[200px] max-w-xs">
                        <Search
                            className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary"
                            size={14}
                        />
                        <input
                            type="text"
                            placeholder="Filtrar policial..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="input-field w-full pl-9 py-1.5 text-xs"
                        />
                    </div>

                    <div className="flex flex-wrap gap-1.5 text-xs">
                        {(
                            [
                                ['ALL', `Todos (${filteredPersonnel.length})`],
                                ['EXPEDIENTE', 'Expediente'],
                                ['OPERACIONAL', 'Operacional'],
                                ['WITH_BALANCE', 'Com Saldo'],
                            ] as Array<[MatrixFilter, string]>
                        ).map(([id, label]) => (
                            <button
                                key={id}
                                type="button"
                                onClick={() => setMatrixFilter(id)}
                                className={cn(
                                    'px-2.5 py-1 rounded-lg border font-semibold transition-colors cursor-pointer',
                                    matrixFilter === id
                                        ? 'bg-primary text-white border-primary'
                                        : 'bg-surface border-border text-secondary hover:text-foreground'
                                )}
                            >
                                {label}
                            </button>
                        ))}
                    </div>
                </div>
            </div>

            {/* Matriz Mensal com Rodapé Sincronizado */}
            <div className="card-panel overflow-hidden">
                <div className="overflow-auto max-h-[64vh] relative">
                    <table
                        className="min-w-full text-[11px] border-collapse table-fixed"
                        style={{ width: `${240 + daysInMonth * 46}px` }}
                    >
                        <thead className="sticky top-0 z-30 bg-elevated border-b border-border">
                            <tr>
                                <th className="px-3 py-2.5 text-left font-bold uppercase text-secondary w-60 sticky left-0 bg-elevated z-40 border-r border-border">
                                    Policial / Saldo
                                </th>
                                {Array.from({ length: daysInMonth }, (_, i) => {
                                    const day = i + 1;
                                    const date = new Date(year, month - 1, day);
                                    const dow = WEEKDAY_SHORT[date.getDay()];
                                    const isWeekend = date.getDay() === 0 || date.getDay() === 6;
                                    return (
                                        <th
                                            key={day}
                                            onClick={() => onOpenDayView(day)}
                                            title={`Abrir dia ${day} na visão Por Dia & Modalidade`}
                                            className={cn(
                                                'py-2 text-center font-bold border-r border-border w-[46px] cursor-pointer hover:bg-primary/10 transition-colors',
                                                isWeekend && 'bg-warning/10'
                                            )}
                                        >
                                            <div className="font-mono text-foreground">{String(day).padStart(2, '0')}</div>
                                            <div className="text-[9px] font-normal text-secondary">{dow}</div>
                                        </th>
                                    );
                                })}
                            </tr>
                        </thead>

                        <tbody className="divide-y divide-border/50">
                            {filteredPersonnel.length === 0 ? (
                                <tr>
                                    <td
                                        colSpan={daysInMonth + 1}
                                        className="p-10 text-center text-secondary text-xs"
                                    >
                                        Nenhum voluntário encontrado para os filtros selecionados.
                                    </td>
                                </tr>
                            ) : (
                                filteredPersonnel.map((p) => {
                                    const vol = volunteers[p.id];
                                    const counts = getPersonMonthlyCounts(
                                        p.id,
                                        schedules,
                                        diariaSchedules,
                                        shiftTypes
                                    );
                                    const readiness = resolvePersonReadiness(
                                        p,
                                        vacations,
                                        absences,
                                        currentMonth
                                    );

                                    const primaryUsed =
                                        scope === 'DIARIAS' ? counts.diariaUsed : counts.pjesUsed;
                                    const primaryLimit =
                                        scope === 'DIARIAS'
                                            ? vol?.diaria_quota_limit || 0
                                            : vol?.quota_limit || 0;

                                    return (
                                        <tr key={p.id} className="hover:bg-surface-hover/50 group">
                                            <td className="px-3 py-2 sticky left-0 bg-sidebar group-hover:bg-surface-hover z-20 border-r border-border">
                                                <div className="flex items-center justify-between gap-2 min-w-0">
                                                    <div className="min-w-0">
                                                        <div className="flex items-center gap-1.5 min-w-0">
                                                            <span className="font-bold text-primary text-[10px] shrink-0">
                                                                {p.rank}
                                                            </span>
                                                            <span className="font-bold text-foreground truncate">
                                                                {p.war_name}
                                                            </span>
                                                            {p.is_external && p.origin_ome && (
                                                                <span className="px-1 rounded bg-violet-500/15 text-violet-300 border border-violet-500/30 text-[9px] font-bold shrink-0 uppercase">
                                                                    {p.origin_ome}
                                                                </span>
                                                            )}
                                                            {p.is_driver === 1 && (
                                                                <span className="px-1 rounded bg-primary/15 text-primary text-[9px] font-bold shrink-0">
                                                                    CNH
                                                                </span>
                                                            )}
                                                        </div>
                                                        {readiness.category !== 'ATIVO' && (
                                                            <span
                                                                className={cn(
                                                                    'inline-block mt-0.5 px-1.5 rounded-full border text-[9px] font-bold uppercase',
                                                                    readiness.badgeClass
                                                                )}
                                                            >
                                                                {readiness.type}
                                                            </span>
                                                        )}
                                                    </div>

                                                    <div className="text-right font-mono tabular-nums shrink-0">
                                                        <div
                                                            className={cn(
                                                                'font-bold text-[11px]',
                                                                primaryUsed >= primaryLimit
                                                                    ? 'text-success'
                                                                    : 'text-foreground'
                                                            )}
                                                        >
                                                            {primaryUsed}/{primaryLimit}
                                                        </div>
                                                        {scope === 'AMBOS' && vol?.is_diaria_volunteer && (
                                                            <div className="text-[9px] text-amber-500 font-bold">
                                                                D: {counts.diariaUsed}/{vol.diaria_quota_limit || 0}
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            </td>

                                            {Array.from({ length: daysInMonth }, (_, i) => {
                                                const day = i + 1;
                                                const date = new Date(year, month - 1, day);
                                                const isWeekend =
                                                    date.getDay() === 0 || date.getDay() === 6;
                                                const key = `${p.id}-${day}`;
                                                const isOrd = Boolean(
                                                    ordinaryOperationalDays[p.id]?.includes(day)
                                                );
                                                const isExp = Boolean(ordinaryOfficeServices[p.id]?.[day]);
                                                const manualBlock = scheduleBlocks[key];
                                                const isBlocked = Boolean(
                                                    manualBlock && manualBlock.reason !== 'PERMUTA_SAI'
                                                );
                                                const pjesCode = schedules[key];
                                                const diariaId = diariaSchedules[key];
                                                const diariaType = diariaId
                                                    ? diariaById.get(diariaId)
                                                    : null;

                                                if (isOrd) {
                                                    return (
                                                        <td
                                                            key={day}
                                                            title="Escala Ordinária (24h)"
                                                            className={cn(
                                                                'p-1 text-center border-r border-border/40 bg-surface-hover/60 text-secondary/60 font-bold select-none',
                                                                isWeekend && 'bg-warning/10'
                                                            )}
                                                        >
                                                            ORD
                                                        </td>
                                                    );
                                                }

                                                if (isBlocked) {
                                                    return (
                                                        <td
                                                            key={day}
                                                            onClick={() => handleCellClick(p, day)}
                                                            title={manualBlock?.note || 'Bloqueado (X)'}
                                                            className={cn(
                                                                'p-1 text-center border-r border-border/40 bg-rose-500/15 text-rose-500 font-extrabold select-none',
                                                                canEdit && 'cursor-pointer hover:bg-rose-500/25'
                                                            )}
                                                        >
                                                            X
                                                        </td>
                                                    );
                                                }

                                                return (
                                                    <td
                                                        key={day}
                                                        onClick={() => handleCellClick(p, day)}
                                                        className={cn(
                                                            'p-1 text-center border-r border-border/40 transition-colors select-none',
                                                            isWeekend && 'bg-warning/5',
                                                            isExp && 'bg-primary/4',
                                                            canEdit && 'cursor-pointer hover:bg-primary/12'
                                                        )}
                                                    >
                                                        <div className="flex flex-col items-center justify-center gap-0.5 min-h-[28px]">
                                                            {scope !== 'DIARIAS' && pjesCode && (
                                                                <span className="px-1.5 py-0.5 rounded bg-primary/15 text-primary font-mono font-bold text-[10px] leading-none">
                                                                    {pjesCode}
                                                                </span>
                                                            )}
                                                            {scope !== 'PJES' && diariaType && (
                                                                <span className="px-1.5 py-0.5 rounded bg-amber-500/18 text-amber-500 font-mono font-bold text-[10px] leading-none">
                                                                    {diariaType.abbreviation}
                                                                </span>
                                                            )}
                                                            {(!pjesCode || scope === 'DIARIAS') &&
                                                                (!diariaType || scope === 'PJES') && (
                                                                    <span className="text-[9px] text-secondary/45 font-bold">
                                                                        {isExp ? 'EXP' : '·'}
                                                                    </span>
                                                                )}
                                                        </div>
                                                    </td>
                                                );
                                            })}
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>

                        <tfoot className="sticky bottom-0 z-30 bg-elevated border-t-2 border-border">
                            <tr>
                                <td className="px-3 py-2.5 sticky left-0 bg-elevated z-40 border-r border-border font-bold uppercase text-foreground text-[10px]">
                                    Cobertura do Dia (clique p/ abrir)
                                </td>
                                {dayHealthList.map((h) => {
                                    const cls =
                                        h.needed === 0
                                            ? 'text-secondary/50'
                                            : h.deficit
                                              ? 'bg-rose-500/15 text-rose-500'
                                              : h.missingDriver
                                                ? 'bg-amber-500/15 text-amber-500'
                                                : 'bg-emerald-500/15 text-emerald-500';
                                    return (
                                        <td
                                            key={h.day}
                                            onClick={() => onOpenDayView(h.day)}
                                            className={cn(
                                                'p-1.5 text-center font-mono font-bold border-r border-border/40 cursor-pointer hover:opacity-80',
                                                cls
                                            )}
                                            title={`Dia ${h.day}: ${h.filled} de ${h.needed} vaga(s)`}
                                        >
                                            {h.filled}/{h.needed}
                                        </td>
                                    );
                                })}
                            </tr>
                        </tfoot>
                    </table>
                </div>
            </div>
        </div>
    );
};
