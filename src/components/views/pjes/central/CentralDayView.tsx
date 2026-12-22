import { useMemo, useState } from 'react';
import {
    AlertTriangle,
    ArrowRight,
    CheckCircle2,
    Plus,
    Search,
    Shield,
    Sparkles,
    Truck,
    X,
} from 'lucide-react';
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

interface CentralDayViewProps {
    currentMonth: string;
    year: number;
    month: number;
    daysInMonth: number;
    selectedDay: number;
    onSelectDay: (day: number) => void;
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
}

type PoolFilter = 'compat' | 'all' | 'driver' | 'EXPEDIENTE' | 'OPERACIONAL';

const WEEKDAY_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

export const CentralDayView = ({
    currentMonth,
    year,
    month,
    daysInMonth,
    selectedDay,
    onSelectDay,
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
}: CentralDayViewProps) => {
    const [focusedModalityKey, setFocusedModalityKey] = useState<string | null>(null);
    const [poolFilter, setPoolFilter] = useState<PoolFilter>('compat');
    const [searchTerm, setSearchTerm] = useState('');

    const activeDayModalities = useMemo(
        () => modalities.filter((m) => isModalityActiveOnDay(m.raw, year, month, selectedDay)),
        [modalities, year, month, selectedDay]
    );

    const effectiveTargetModality = useMemo(() => {
        if (focusedModalityKey) {
            const match = activeDayModalities.find((m) => m.key === focusedModalityKey);
            if (match) return match;
        }
        // Seleciona automaticamente a primeira modalidade com vaga aberta ou a primeira do dia
        return (
            activeDayModalities.find(
                (m) =>
                    getAssignedPersonnelForModality(m, selectedDay, personnel, schedules, diariaSchedules)
                        .length < m.target
            ) ||
            activeDayModalities[0] ||
            null
        );
    }, [focusedModalityKey, activeDayModalities, selectedDay, personnel, schedules, diariaSchedules]);

    const currentDayHealth = dayHealthList[selectedDay - 1] || {
        day: selectedDay,
        filled: 0,
        needed: 0,
        deficit: false,
        missingDriver: false,
    };

    const handleJumpNextDeficit = () => {
        const ordered = [
            ...dayHealthList.filter((h) => h.day > selectedDay),
            ...dayHealthList.filter((h) => h.day <= selectedDay),
        ];
        const nextPending = ordered.find((h) => h.deficit || h.missingDriver);
        if (nextPending) {
            onSelectDay(nextPending.day);
        }
    };

    const poolRows = useMemo(() => {
        const query = searchTerm.trim().toLowerCase();
        const assignedInFocused = effectiveTargetModality
            ? getAssignedPersonnelForModality(
                  effectiveTargetModality,
                  selectedDay,
                  personnel,
                  schedules,
                  diariaSchedules
              )
            : [];

        return personnel
            .filter((p) => {
                const vol = volunteers[p.id];
                if (!vol) return false;
                if (effectiveTargetModality) {
                    if (effectiveTargetModality.kind === 'PJES' && !vol.is_volunteer) return false;
                    if (effectiveTargetModality.kind === 'DIARIA' && !vol.is_diaria_volunteer) {
                        return false;
                    }
                } else if (!vol.is_volunteer && !vol.is_diaria_volunteer) {
                    return false;
                }

                if (query) {
                    const hay = `${p.rank} ${p.war_name} ${p.full_name || ''} ${p.id_number}`.toLowerCase();
                    if (!hay.includes(query)) return false;
                }

                const groups = groupIndex.groupsByPerson.get(p.id);
                if (poolFilter === 'driver' && p.is_driver !== 1) return false;
                if (poolFilter === 'EXPEDIENTE' && !groups?.has('EXPEDIENTE')) return false;
                if (poolFilter === 'OPERACIONAL' && !groups?.has('OPERACIONAL')) return false;

                return true;
            })
            .map((p) => {
                const vol = volunteers[p.id];
                const counts = getPersonMonthlyCounts(p.id, schedules, diariaSchedules, shiftTypes);
                const isDiariaMod = effectiveTargetModality?.kind === 'DIARIA';
                const used = isDiariaMod ? counts.diariaUsed : counts.pjesUsed;
                const quota = isDiariaMod ? vol?.diaria_quota_limit || 0 : vol?.quota_limit || 0;
                const remaining = quota - used;
                const groups = Array.from(groupIndex.groupsByPerson.get(p.id) || []);
                const isOrd = Boolean(ordinaryOperationalDays[p.id]?.includes(selectedDay));
                const manualBlock = scheduleBlocks[`${p.id}-${selectedDay}`];
                const isBlocked = Boolean(manualBlock && manualBlock.reason !== 'PERMUTA_SAI');
                const readiness = resolvePersonReadiness(p, vacations, absences, currentMonth);

                const elig = effectiveTargetModality
                    ? evaluatePersonEligibility({
                          person: p,
                          modality: effectiveTargetModality,
                          day: selectedDay,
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
                          assignedInModality: assignedInFocused,
                          allowOfficeConflict,
                      })
                    : {
                          ok: !isOrd && !isBlocked && readiness.category === 'ATIVO',
                          reason: isOrd
                              ? 'Ordinária 24h'
                              : isBlocked
                                ? 'Bloqueio manual (X)'
                                : readiness.category !== 'ATIVO'
                                  ? readiness.type
                                  : '',
                          isPriorityMatch: false,
                          isFirstDayOff: false,
                      };

                return {
                    person: p,
                    used,
                    quota,
                    remaining,
                    groups,
                    isOrd,
                    isBlocked,
                    elig,
                };
            })
            .filter((row) => !(poolFilter === 'compat' && !row.elig.ok))
            .sort((a, b) => {
                if (a.elig.ok !== b.elig.ok) return a.elig.ok ? -1 : 1;
                if (a.elig.isPriorityMatch !== b.elig.isPriorityMatch) {
                    return a.elig.isPriorityMatch ? -1 : 1;
                }
                if (a.elig.isFirstDayOff !== b.elig.isFirstDayOff) {
                    return a.elig.isFirstDayOff ? -1 : 1;
                }
                if (b.remaining !== a.remaining) return b.remaining - a.remaining;
                const wDiff = getRankWeight(a.person.rank) - getRankWeight(b.person.rank);
                if (wDiff !== 0) return wDiff;
                return a.person.war_name.localeCompare(b.person.war_name, 'pt-BR');
            });
    }, [
        personnel,
        volunteers,
        effectiveTargetModality,
        selectedDay,
        currentMonth,
        schedules,
        diariaSchedules,
        shiftTypes,
        diariaTypes,
        vacations,
        absences,
        ordinaryOperationalDays,
        ordinaryOfficeServices,
        scheduleBlocks,
        groupIndex,
        poolFilter,
        searchTerm,
        allowOfficeConflict,
    ]);

    const dayDate = new Date(year, month - 1, selectedDay);
    const dayDow = WEEKDAY_SHORT[dayDate.getDay()];
    const isSelectedWeekend = dayDate.getDay() === 0 || dayDate.getDay() === 6;

    return (
        <div className="space-y-4">
            {/* Faixa Semáforo do Mês */}
            <div className="card-panel p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-3 text-xs">
                        <span className="font-bold uppercase tracking-wider text-foreground">
                            Saúde dos Dias (Clique para abrir o dia)
                        </span>
                        <span className="inline-flex items-center gap-1.5 text-secondary">
                            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Completo
                        </span>
                        <span className="inline-flex items-center gap-1.5 text-secondary">
                            <span className="w-2.5 h-2.5 rounded-full bg-rose-500" /> Déficit de vaga
                        </span>
                        <span className="inline-flex items-center gap-1.5 text-secondary">
                            <span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> Falta motorista
                        </span>
                    </div>

                    <button
                        type="button"
                        onClick={handleJumpNextDeficit}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-danger/35 bg-danger/10 text-danger hover:bg-danger/15 transition-colors cursor-pointer"
                    >
                        Próximo dia com pendência
                        <ArrowRight size={13} />
                    </button>
                </div>

                <div className="grid grid-cols-6 sm:grid-cols-11 lg:grid-cols-16 gap-1.5">
                    {dayHealthList.map((h) => {
                        const date = new Date(year, month - 1, h.day);
                        const dow = WEEKDAY_SHORT[date.getDay()];
                        const isWeekend = date.getDay() === 0 || date.getDay() === 6;
                        const isSelected = h.day === selectedDay;
                        const dotClass =
                            h.needed === 0
                                ? 'bg-secondary/40'
                                : h.deficit
                                  ? 'bg-rose-500'
                                  : h.missingDriver
                                    ? 'bg-amber-500'
                                    : 'bg-emerald-500';

                        return (
                            <button
                                key={h.day}
                                type="button"
                                onClick={() => onSelectDay(h.day)}
                                className={cn(
                                    'p-2 rounded-xl border text-left transition-all cursor-pointer',
                                    isSelected
                                        ? 'border-primary bg-primary/12 ring-2 ring-primary/25'
                                        : isWeekend
                                          ? 'border-border bg-warning/5 hover:border-primary/40'
                                          : 'border-border bg-elevated/50 hover:border-primary/40'
                                )}
                            >
                                <div className="flex items-center justify-between gap-1">
                                    <span className="font-mono font-bold text-xs text-foreground">
                                        {String(h.day).padStart(2, '0')}
                                    </span>
                                    <span className={cn('w-2 h-2 rounded-full shrink-0', dotClass)} />
                                </div>
                                <div className="text-[10px] text-secondary mt-0.5">{dow}</div>
                                <div
                                    className={cn(
                                        'text-[10px] font-mono font-bold mt-0.5',
                                        h.needed === 0
                                            ? 'text-secondary/60'
                                            : h.deficit
                                              ? 'text-danger'
                                              : 'text-success'
                                    )}
                                >
                                    {h.filled}/{h.needed}
                                </div>
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* Corpo Master-Detail */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                {/* Coluna Esquerda: Modalidades do Dia */}
                <div className="lg:col-span-7 space-y-3 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                        <div>
                            <h2 className="text-base font-bold text-foreground">
                                Dia {String(selectedDay).padStart(2, '0')} ({dayDow})
                                {isSelectedWeekend && (
                                    <span className="ml-2 text-xs font-semibold text-warning">
                                        · Fim de Semana
                                    </span>
                                )}
                            </h2>
                            <p className="text-xs text-secondary">
                                Clique em <strong>&ldquo;+ Escalar PM&rdquo;</strong> ou <strong>&ldquo;Focar&rdquo;</strong> para filtrar os voluntários compatíveis ao lado.
                            </p>
                        </div>
                        <span className="px-3 py-1 rounded-lg text-xs font-mono font-bold border border-border bg-elevated text-foreground">
                            Cobertura: {currentDayHealth.filled}/{currentDayHealth.needed}
                        </span>
                    </div>

                    {activeDayModalities.length === 0 ? (
                        <div className="card-panel p-10 text-center text-sm text-secondary">
                            Nenhuma modalidade configurada para operar neste dia do mês.
                        </div>
                    ) : (
                        activeDayModalities.map((mod) => {
                            const assigned = getAssignedPersonnelForModality(
                                mod,
                                selectedDay,
                                personnel,
                                schedules,
                                diariaSchedules
                            );
                            const missing = Math.max(0, mod.target - assigned.length);
                            const driversCount = assigned.filter((p) => p.is_driver === 1).length;
                            const missingDriver =
                                (mod.driverMode === 1 && driversCount === 0) ||
                                (mod.driverMode === 2 && assigned.some((p) => p.is_driver !== 1));
                            const isFocused = effectiveTargetModality?.key === mod.key;
                            const isDiaria = mod.kind === 'DIARIA';

                            const groupHintText =
                                mod.targetGroupMode === 'NONE'
                                    ? null
                                    : `${mod.targetGroupMode === 'EXCLUSIVE' ? 'Exclusivo' : 'Prioridade'}: ${mod.targetGroup}${
                                          mod.targetServiceTitles.length > 0
                                              ? ` (${mod.targetServiceTitles.join(', ')})`
                                              : ''
                                      }`;

                            return (
                                <div
                                    key={mod.key}
                                    className={cn(
                                        'card-panel p-4 space-y-3 transition-all',
                                        isFocused && 'border-primary ring-2 ring-primary/20'
                                    )}
                                >
                                    <div className="flex flex-wrap items-start justify-between gap-2">
                                        <div className="space-y-1 min-w-0">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span
                                                    className={cn(
                                                        'px-2 py-0.5 rounded-md font-mono font-bold text-xs border',
                                                        isDiaria
                                                            ? 'bg-amber-500/12 text-amber-500 border-amber-500/35'
                                                            : 'bg-primary/12 text-primary border-primary/35'
                                                    )}
                                                >
                                                    {mod.abbreviation}
                                                </span>
                                                <h3 className="text-sm font-bold text-foreground truncate">
                                                    {mod.name}
                                                </h3>
                                                <span className="text-[10px] uppercase font-bold px-1.5 py-0.5 rounded bg-elevated text-secondary border border-border">
                                                    {isDiaria ? 'Diária' : 'PJES'}
                                                </span>
                                                <span className="text-xs text-secondary font-mono">
                                                    {mod.start_time}–{mod.end_time}
                                                </span>
                                            </div>

                                            <div className="flex flex-wrap items-center gap-2 text-xs">
                                                {mod.driverMode > 0 && (
                                                    <span
                                                        className={cn(
                                                            'inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-semibold',
                                                            missingDriver
                                                                ? 'bg-warning/15 text-warning'
                                                                : 'bg-success/15 text-success'
                                                        )}
                                                    >
                                                        <Truck size={11} />
                                                        {mod.driverMode === 2
                                                            ? missingDriver
                                                                ? 'Exige todos motoristas'
                                                                : 'Todos Motoristas OK'
                                                            : missingDriver
                                                              ? 'Precisa 1 Motorista'
                                                              : 'Motorista OK'}
                                                    </span>
                                                )}

                                                {groupHintText && (
                                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-elevated border border-border text-secondary font-medium">
                                                        <Shield size={11} className="text-primary" />
                                                        {groupHintText}
                                                    </span>
                                                )}
                                            </div>
                                        </div>

                                        <div className="flex items-center gap-2 shrink-0">
                                            <span
                                                className={cn(
                                                    'px-2.5 py-1 rounded-lg font-mono font-bold text-xs',
                                                    missing > 0
                                                        ? 'bg-danger/15 text-danger'
                                                        : 'bg-success/15 text-success'
                                                )}
                                            >
                                                {assigned.length}/{mod.target} PMs
                                            </span>
                                            <button
                                                type="button"
                                                onClick={() => setFocusedModalityKey(mod.key)}
                                                className={cn(
                                                    'px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors cursor-pointer',
                                                    isFocused
                                                        ? 'bg-primary text-white border-primary'
                                                        : 'border-border text-secondary hover:text-foreground hover:bg-surface-hover'
                                                )}
                                            >
                                                {isFocused ? 'Selecionada' : 'Focar'}
                                            </button>
                                        </div>
                                    </div>

                                    <div className="flex flex-wrap gap-2 pt-1">
                                        {assigned.map((p) => (
                                            <div
                                                key={p.id}
                                                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-border bg-elevated/60 text-xs"
                                            >
                                                <span className="font-bold text-foreground">
                                                    {p.rank} {p.war_name}
                                                </span>
                                                {p.is_external && p.origin_ome && (
                                                    <span className="px-1.5 py-0.5 rounded bg-violet-500/15 text-violet-300 border border-violet-500/30 font-bold text-[10px] uppercase">
                                                        {p.origin_ome}
                                                    </span>
                                                )}
                                                {p.is_driver === 1 && (
                                                    <span className="px-1.5 py-0.5 rounded bg-primary/15 text-primary font-bold text-[10px]">
                                                        {p.cnh_category?.toUpperCase() || 'CNH'}
                                                    </span>
                                                )}
                                                {canEdit && (
                                                    <button
                                                        type="button"
                                                        onClick={() => onUnassign(p.id, mod, selectedDay)}
                                                        className="text-secondary hover:text-danger font-bold cursor-pointer"
                                                        title="Remover desta vaga"
                                                    >
                                                        <X size={13} />
                                                    </button>
                                                )}
                                            </div>
                                        ))}

                                        {Array.from({ length: missing }, (_, idx) => (
                                            <button
                                                key={`open-${idx}`}
                                                type="button"
                                                onClick={() => setFocusedModalityKey(mod.key)}
                                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-dashed border-danger/60 bg-danger/8 text-danger text-xs font-semibold hover:bg-danger/15 transition-colors cursor-pointer"
                                            >
                                                <Plus size={13} />
                                                Escalar PM
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            );
                        })
                    )}
                </div>

                {/* Coluna Direita: Pool Inteligente de Voluntários */}
                <aside className="lg:col-span-5 card-panel overflow-hidden min-w-0">
                    <div className="p-4 border-b border-border bg-elevated/50 space-y-3">
                        <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                                <h3 className="text-sm font-bold text-foreground truncate">
                                    {effectiveTargetModality
                                        ? `Escalar em: ${effectiveTargetModality.name}`
                                        : `Voluntários no Dia ${String(selectedDay).padStart(2, '0')}`}
                                </h3>
                                <p className="text-xs text-secondary">
                                    Ordenado por prioridade de grupo, 1ª folga e maior saldo de cotas.
                                </p>
                            </div>
                        </div>

                        <div className="relative">
                            <Search
                                className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary"
                                size={14}
                            />
                            <input
                                type="text"
                                placeholder="Buscar policial..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="input-field w-full pl-9 py-1.5 text-xs"
                            />
                        </div>

                        <div className="flex flex-wrap gap-1.5 text-xs">
                            {(
                                [
                                    ['compat', 'Só Compatíveis'],
                                    ['all', 'Todos'],
                                    ['driver', 'Só CNH'],
                                    ['EXPEDIENTE', 'Expediente'],
                                    ['OPERACIONAL', 'Operacional'],
                                ] as Array<[PoolFilter, string]>
                            ).map(([id, label]) => (
                                <button
                                    key={id}
                                    type="button"
                                    onClick={() => setPoolFilter(id)}
                                    className={cn(
                                        'px-2.5 py-1 rounded-lg border font-semibold transition-colors cursor-pointer',
                                        poolFilter === id
                                            ? 'bg-primary text-white border-primary'
                                            : 'border-border bg-surface text-secondary hover:text-foreground'
                                    )}
                                >
                                    {label}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="divide-y divide-border/60 max-h-[560px] overflow-y-auto">
                        {poolRows.length === 0 ? (
                            <div className="p-8 text-center text-xs text-secondary space-y-2">
                                <AlertTriangle className="mx-auto opacity-40" size={24} />
                                <p>Nenhum voluntário compatível encontrado para os filtros atuais.</p>
                                {poolFilter === 'compat' && (
                                    <button
                                        type="button"
                                        onClick={() => setPoolFilter('all')}
                                        className="text-primary font-semibold hover:underline cursor-pointer"
                                    >
                                        Ver todos e consultar motivos de bloqueio
                                    </button>
                                )}
                            </div>
                        ) : (
                            poolRows.map(({ person, used, quota, remaining, groups, isOrd, isBlocked, elig }) => {
                                const pct = quota > 0 ? Math.min(100, Math.round((used / quota) * 100)) : 0;

                                return (
                                    <div
                                        key={person.id}
                                        className={cn(
                                            'p-3.5 flex items-center justify-between gap-3 transition-colors hover:bg-surface-hover/50',
                                            !elig.ok && 'opacity-65'
                                        )}
                                    >
                                        <div className="min-w-0 flex-1 space-y-1">
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                <span className="font-bold text-xs text-foreground">
                                                    {person.rank} {person.war_name}
                                                </span>
                                                {person.is_external && person.origin_ome && (
                                                    <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-violet-500/15 text-violet-300 border border-violet-500/30 uppercase">
                                                        {person.origin_ome}
                                                    </span>
                                                )}
                                                {person.is_driver === 1 && (
                                                    <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-primary/15 text-primary">
                                                        {person.cnh_category?.toUpperCase() || 'CNH'}
                                                    </span>
                                                )}
                                                {groups.map((g) => (
                                                    <span
                                                        key={g}
                                                        className="px-1.5 py-0.5 rounded text-[10px] border border-border bg-elevated text-secondary"
                                                    >
                                                        {g === 'EXPEDIENTE' ? 'EXP' : g === 'OPERACIONAL' ? 'OPER' : 'OFIC'}
                                                    </span>
                                                ))}
                                                {elig.isPriorityMatch && (
                                                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-success/15 text-success">
                                                        <Sparkles size={10} /> Prioridade
                                                    </span>
                                                )}
                                                {elig.isFirstDayOff && (
                                                    <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-blue-500/15 text-blue-500">
                                                        1ª Folga
                                                    </span>
                                                )}
                                            </div>

                                            <div className="flex items-center gap-2 text-[11px] text-secondary">
                                                <div className="w-24 h-1.5 rounded-full bg-elevated overflow-hidden border border-border">
                                                    <div
                                                        className={cn(
                                                            'h-full transition-all',
                                                            remaining <= 0 ? 'bg-success' : 'bg-primary'
                                                        )}
                                                        style={{ width: `${pct}%` }}
                                                    />
                                                </div>
                                                <span className="font-mono tabular-nums">
                                                    {used}/{quota} (saldo {remaining})
                                                </span>
                                            </div>

                                            {!elig.ok && elig.reason && (
                                                <div className="text-[11px] text-danger font-medium">
                                                    {elig.reason}
                                                </div>
                                            )}
                                        </div>

                                        <div className="flex items-center gap-1.5 shrink-0">
                                            {canEdit && !isOrd && (
                                                <button
                                                    type="button"
                                                    onClick={() => onToggleBlock(person.id, selectedDay, !isBlocked)}
                                                    className={cn(
                                                        'px-2 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer',
                                                        isBlocked
                                                            ? 'bg-rose-500/15 border-rose-500 text-rose-500'
                                                            : 'border-border text-secondary hover:text-danger'
                                                    )}
                                                    title={
                                                        isBlocked
                                                            ? 'Remover bloqueio X deste dia'
                                                            : 'Marcar bloqueio X (não escalar)'
                                                    }
                                                >
                                                    X
                                                </button>
                                            )}
                                            {canEdit && effectiveTargetModality && elig.ok && (
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        onAssign(person.id, effectiveTargetModality, selectedDay)
                                                    }
                                                    className="btn-primary text-xs py-1.5 px-3"
                                                >
                                                    <CheckCircle2 size={13} />
                                                    Escalar
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                );
                            })
                        )}
                    </div>
                </aside>
            </div>
        </div>
    );
};
