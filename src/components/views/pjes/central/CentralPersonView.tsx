import { useMemo, useState } from 'react';
import { Search, User, X } from 'lucide-react';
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
    MonthlyVolunteerRecord,
    RosterGroupIndex,
    getPersonMonthlyCounts,
} from '../../../../logic/pjesCentralLogic';
import { resolvePersonReadiness } from '../../../../logic/personnelStatus';

interface CentralPersonViewProps {
    currentMonth: string;
    year: number;
    month: number;
    daysInMonth: number;
    modalities: CentralModalityItem[];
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
    onUnassign: (personId: string, modality: CentralModalityItem, day: number) => Promise<void>;
    onToggleBlock: (personId: string, day: number, shouldBlock: boolean) => Promise<void>;
}

const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

export const CentralPersonView = ({
    currentMonth,
    year,
    month,
    daysInMonth,
    modalities,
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
    onUnassign,
    onToggleBlock,
}: CentralPersonViewProps) => {
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedPersonId, setSelectedPersonId] = useState<string | null>(null);

    const activeVolunteers = useMemo(() => {
        const query = searchTerm.trim().toLowerCase();
        return personnel
            .filter((p) => {
                const vol = volunteers[p.id];
                if (!vol || (!vol.is_volunteer && !vol.is_diaria_volunteer)) return false;
                if (!query) return true;
                return `${p.rank} ${p.war_name} ${p.full_name || ''} ${p.id_number}`
                    .toLowerCase()
                    .includes(query);
            })
            .sort((a, b) => {
                const wDiff = getRankWeight(a.rank) - getRankWeight(b.rank);
                if (wDiff !== 0) return wDiff;
                return (a.war_name || '').localeCompare(b.war_name || '', 'pt-BR');
            });
    }, [personnel, volunteers, searchTerm]);

    const selectedPerson = useMemo(() => {
        if (selectedPersonId) {
            const match = activeVolunteers.find((p) => p.id === selectedPersonId);
            if (match) return match;
        }
        return activeVolunteers[0] || null;
    }, [selectedPersonId, activeVolunteers]);

    const diariaById = useMemo(
        () => new Map(diariaTypes.map((dt) => [dt.id, dt])),
        [diariaTypes]
    );

    const firstWeekday = new Date(year, month - 1, 1).getDay();

    return (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Lista de Policiais */}
            <aside className="lg:col-span-4 card-panel overflow-hidden">
                <div className="p-3.5 border-b border-border bg-elevated/50 space-y-2.5">
                    <div className="text-xs font-bold uppercase tracking-wider text-secondary">
                        Voluntários ({activeVolunteers.length})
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
                </div>

                <div className="divide-y divide-border/60 max-h-[600px] overflow-y-auto">
                    {activeVolunteers.length === 0 ? (
                        <div className="p-8 text-center text-xs text-secondary">
                            Nenhum voluntário habilitado neste mês.
                        </div>
                    ) : (
                        activeVolunteers.map((p) => {
                            const active = selectedPerson?.id === p.id;
                            const vol = volunteers[p.id];
                            const counts = getPersonMonthlyCounts(
                                p.id,
                                schedules,
                                diariaSchedules,
                                shiftTypes
                            );
                            const groups = Array.from(groupIndex.groupsByPerson.get(p.id) || []);

                            return (
                                <button
                                    key={p.id}
                                    type="button"
                                    onClick={() => setSelectedPersonId(p.id)}
                                    className={cn(
                                        'w-full px-4 py-3 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer',
                                        active
                                            ? 'bg-primary/12 text-foreground'
                                            : 'hover:bg-surface-hover'
                                    )}
                                >
                                    <div className="min-w-0">
                                        <div className="flex items-center gap-1.5">
                                            <span className="text-xs font-bold text-primary">
                                                {p.rank}
                                            </span>
                                            <span className="text-xs font-bold text-foreground truncate">
                                                {p.war_name}
                                            </span>
                                            {p.is_external && p.origin_ome && (
                                                <span className="px-1 rounded bg-violet-500/15 text-violet-300 border border-violet-500/30 text-[9px] font-bold uppercase shrink-0">
                                                    {p.origin_ome}
                                                </span>
                                            )}
                                            {p.is_driver === 1 && (
                                                <span className="px-1 rounded bg-primary/15 text-primary text-[9px] font-bold">
                                                    CNH
                                                </span>
                                            )}
                                        </div>
                                        <div className="text-[11px] text-secondary mt-0.5">
                                            {groups.join(', ') || 'Sem escala ordinária'}
                                        </div>
                                    </div>

                                    <div className="text-right font-mono text-xs shrink-0">
                                        {vol?.is_volunteer && (
                                            <div className="font-bold text-foreground">
                                                {counts.pjesUsed}/{vol.quota_limit || 0}
                                            </div>
                                        )}
                                        {vol?.is_diaria_volunteer && (
                                            <div className="text-[10px] font-bold text-amber-500">
                                                D: {counts.diariaUsed}/{vol.diaria_quota_limit || 0}
                                            </div>
                                        )}
                                    </div>
                                </button>
                            );
                        })
                    )}
                </div>
            </aside>

            {/* Calendário Individual */}
            <div className="lg:col-span-8 card-panel p-5 space-y-4">
                {!selectedPerson ? (
                    <div className="p-12 text-center text-secondary text-sm">
                        <User className="mx-auto mb-2 opacity-30" size={32} />
                        Selecione um policial ao lado para visualizar sua agenda do mês.
                    </div>
                ) : (
                    (() => {
                        const vol = volunteers[selectedPerson.id];
                        const counts = getPersonMonthlyCounts(
                            selectedPerson.id,
                            schedules,
                            diariaSchedules,
                            shiftTypes
                        );
                        const readiness = resolvePersonReadiness(
                            selectedPerson,
                            vacations,
                            absences,
                            currentMonth
                        );
                        const groups = Array.from(
                            groupIndex.groupsByPerson.get(selectedPerson.id) || []
                        );

                        return (
                            <>
                                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-border">
                                    <div>
                                        <div className="flex flex-wrap items-center gap-2">
                                            <h3 className="text-base font-bold text-foreground">
                                                {selectedPerson.rank} {selectedPerson.war_name}
                                            </h3>
                                            {selectedPerson.is_external && selectedPerson.origin_ome && (
                                                <span className="badge-pill border border-violet-500/30 bg-violet-500/15 text-violet-300 text-[10px] font-bold uppercase">
                                                    {selectedPerson.origin_ome}
                                                </span>
                                            )}
                                            {readiness.category !== 'ATIVO' && (
                                                <span
                                                    className={cn(
                                                        'badge-pill border text-[10px]',
                                                        readiness.badgeClass
                                                    )}
                                                >
                                                    {readiness.type}
                                                </span>
                                            )}
                                        </div>
                                        <p className="text-xs text-secondary mt-0.5">
                                            Mat. {selectedPerson.id_number} ·{' '}
                                            {groups.join(', ') || 'Sem escala ordinária'} ·{' '}
                                            {selectedPerson.is_driver === 1
                                                ? `Motorista (${selectedPerson.cnh_category?.toUpperCase() || 'CNH'})`
                                                : 'Patrulheiro'}
                                        </p>
                                    </div>

                                    <div className="flex flex-wrap gap-2 text-xs">
                                        {vol?.is_volunteer && (
                                            <span className="px-3 py-1 rounded-lg border border-border bg-elevated font-mono font-bold text-foreground">
                                                PJES: {counts.pjesUsed}/{vol.quota_limit || 0} (saldo{' '}
                                                {(vol.quota_limit || 0) - counts.pjesUsed})
                                            </span>
                                        )}
                                        {vol?.is_diaria_volunteer && (
                                            <span className="px-3 py-1 rounded-lg border border-amber-500/30 bg-amber-500/12 font-mono font-bold text-amber-500">
                                                Diárias: {counts.diariaUsed}/{vol.diaria_quota_limit || 0} (saldo{' '}
                                                {(vol.diaria_quota_limit || 0) - counts.diariaUsed})
                                            </span>
                                        )}
                                    </div>
                                </div>

                                <div className="space-y-2">
                                    <div className="grid grid-cols-7 gap-2 text-center text-[10px] font-bold uppercase text-secondary">
                                        {WEEKDAYS.map((w) => (
                                            <div key={w}>{w}</div>
                                        ))}
                                    </div>

                                    <div className="grid grid-cols-7 gap-2">
                                        {Array.from({ length: firstWeekday }, (_, idx) => (
                                            <div key={`empty-${idx}`} className="min-h-[82px]" />
                                        ))}

                                        {Array.from({ length: daysInMonth }, (_, i) => {
                                            const day = i + 1;
                                            const date = new Date(year, month - 1, day);
                                            const isWeekend =
                                                date.getDay() === 0 || date.getDay() === 6;
                                            const key = `${selectedPerson.id}-${day}`;
                                            const isOrd = Boolean(
                                                ordinaryOperationalDays[selectedPerson.id]?.includes(
                                                    day
                                                )
                                            );
                                            const isExp = Boolean(
                                                ordinaryOfficeServices[selectedPerson.id]?.[day]
                                            );
                                            const manualBlock = scheduleBlocks[key];
                                            const isBlocked = Boolean(
                                                manualBlock && manualBlock.reason !== 'PERMUTA_SAI'
                                            );
                                            const pjesAbbrev = schedules[key];
                                            const pjesMod = pjesAbbrev
                                                ? modalities.find(
                                                      (m) =>
                                                          m.kind === 'PJES' &&
                                                          m.abbreviation === pjesAbbrev
                                                  )
                                                : null;
                                            const diariaId = diariaSchedules[key];
                                            const diariaType = diariaId
                                                ? diariaById.get(diariaId)
                                                : null;
                                            const diariaMod = diariaId
                                                ? modalities.find(
                                                      (m) =>
                                                          m.kind === 'DIARIA' && m.id === diariaId
                                                  )
                                                : null;

                                            return (
                                                <div
                                                    key={day}
                                                    className={cn(
                                                        'min-h-[82px] p-2 rounded-xl border flex flex-col justify-between gap-1.5',
                                                        isOrd
                                                            ? 'bg-surface-hover/70 border-border'
                                                            : isBlocked
                                                              ? 'bg-rose-500/10 border-rose-500/40'
                                                              : isWeekend
                                                                ? 'bg-warning/5 border-border'
                                                                : 'bg-elevated/40 border-border'
                                                    )}
                                                >
                                                    <div className="flex items-center justify-between gap-1">
                                                        <span className="font-mono font-bold text-xs text-foreground">
                                                            {String(day).padStart(2, '0')}
                                                        </span>
                                                        {canEdit && !isOrd && (
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    onToggleBlock(
                                                                        selectedPerson.id,
                                                                        day,
                                                                        !isBlocked
                                                                    )
                                                                }
                                                                className={cn(
                                                                    'px-1.5 py-0.5 rounded text-[10px] font-bold border transition-colors cursor-pointer',
                                                                    isBlocked
                                                                        ? 'bg-rose-500/20 border-rose-500 text-rose-500'
                                                                        : 'border-border text-secondary hover:text-danger'
                                                                )}
                                                                title={
                                                                    isBlocked
                                                                        ? 'Liberar dia'
                                                                        : 'Marcar bloqueio X'
                                                                }
                                                            >
                                                                X
                                                            </button>
                                                        )}
                                                    </div>

                                                    <div className="flex flex-col gap-1">
                                                        {isOrd && (
                                                            <span className="px-1.5 py-0.5 rounded bg-elevated border border-border text-[10px] font-bold text-secondary text-center">
                                                                ORD 24h
                                                            </span>
                                                        )}
                                                        {isExp && !isOrd && (
                                                            <span className="px-1.5 py-0.5 rounded bg-primary/8 border border-primary/20 text-[10px] font-semibold text-primary text-center">
                                                                EXP
                                                            </span>
                                                        )}
                                                        {isBlocked && (
                                                            <span className="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-500 text-[10px] font-bold text-center">
                                                                {manualBlock?.reason ===
                                                                'PERMUTA_ENTRA'
                                                                    ? 'Permuta (X)'
                                                                    : 'Bloq. (X)'}
                                                            </span>
                                                        )}
                                                        {pjesAbbrev && (
                                                            <div className="inline-flex items-center justify-between gap-1 px-1.5 py-0.5 rounded bg-primary/15 text-primary text-[10px] font-mono font-bold">
                                                                <span>{pjesAbbrev}</span>
                                                                {canEdit && pjesMod && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() =>
                                                                            onUnassign(
                                                                                selectedPerson.id,
                                                                                pjesMod,
                                                                                day
                                                                            )
                                                                        }
                                                                        className="hover:text-danger cursor-pointer"
                                                                        title="Remover PJES"
                                                                    >
                                                                        <X size={10} />
                                                                    </button>
                                                                )}
                                                            </div>
                                                        )}
                                                        {diariaType && (
                                                            <div className="inline-flex items-center justify-between gap-1 px-1.5 py-0.5 rounded bg-amber-500/18 text-amber-500 text-[10px] font-mono font-bold">
                                                                <span>{diariaType.abbreviation}</span>
                                                                {canEdit && diariaMod && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() =>
                                                                            onUnassign(
                                                                                selectedPerson.id,
                                                                                diariaMod,
                                                                                day
                                                                            )
                                                                        }
                                                                        className="hover:text-danger cursor-pointer"
                                                                        title="Remover Diária"
                                                                    >
                                                                        <X size={10} />
                                                                    </button>
                                                                )}
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            </>
                        );
                    })()
                )}
            </div>
        </div>
    );
};
