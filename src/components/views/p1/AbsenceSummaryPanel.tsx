import { useMemo } from 'react';
import { P1Absence } from '../../../types';
import { parseISO, isValid, isBefore, isAfter, startOfDay } from 'date-fns';
import { cn } from '../../../lib/utils';

export type AbsenceStatus = 'Vigente' | 'Programado' | 'Concluído';

export const normalizeAbsenceType = (raw: string): string =>
    (raw || 'OUTROS').trim().toUpperCase();

/**
 * Determina a situação atual de um afastamento em relação à data de referência.
 */
export const getAbsenceStatus = (
    absence: P1Absence,
    referenceDate: Date = new Date()
): AbsenceStatus => {
    const now = startOfDay(referenceDate);
    const parsedStart = absence.start_date ? parseISO(absence.start_date) : null;
    if (!parsedStart || !isValid(parsedStart)) {
        return 'Vigente';
    }

    const start = startOfDay(parsedStart);
    if (isBefore(now, start)) {
        return 'Programado';
    }

    const parsedEnd = absence.end_date ? parseISO(absence.end_date) : null;
    if (parsedEnd && isValid(parsedEnd) && isAfter(now, startOfDay(parsedEnd))) {
        return 'Concluído';
    }

    return 'Vigente';
};

interface ReasonStat {
    type: string;
    total: number;
    active: number;
    scheduled: number;
    completed: number;
}

interface TypeStyle {
    dot: string;
    badge: string;
    value: string;
}

const TYPE_STYLE_MAP: Record<string, TypeStyle> = {
    LTS: {
        dot: 'bg-danger',
        badge: 'text-danger bg-danger/10 border-danger/20',
        value: 'text-danger',
    },
    RTS: {
        dot: 'bg-warning',
        badge: 'text-warning bg-warning/10 border-warning/20',
        value: 'text-warning',
    },
    'LICENÇA': {
        dot: 'bg-primary',
        badge: 'text-primary bg-primary/10 border-primary/20',
        value: 'text-primary',
    },
    'INDISPONÍVEL': {
        dot: 'bg-orange-500',
        badge: 'text-orange-500 bg-orange-500/10 border-orange-500/20',
        value: 'text-orange-500',
    },
    OUTROS: {
        dot: 'bg-secondary',
        badge: 'text-secondary bg-elevated border-border',
        value: 'text-foreground',
    },
};

const DEFAULT_TYPE_STYLE: TypeStyle = {
    dot: 'bg-primary/70',
    badge: 'text-secondary bg-elevated border-border',
    value: 'text-foreground',
};

interface AbsenceSummaryPanelProps {
    absences: P1Absence[];
    defaultTypes: readonly string[];
    selectedType: string;
    onSelectType: (type: string) => void;
    scope: 'all' | 'active';
    onScopeChange: (scope: 'all' | 'active') => void;
}

export const AbsenceSummaryPanel = ({
    absences,
    defaultTypes,
    selectedType,
    onSelectType,
    scope,
    onScopeChange,
}: AbsenceSummaryPanelProps) => {
    const { items, totals } = useMemo(() => {
        const statsMap = new Map<string, ReasonStat>();
        const normalizedDefaults = defaultTypes.map(normalizeAbsenceType);

        for (const defType of normalizedDefaults) {
            if (!statsMap.has(defType)) {
                statsMap.set(defType, {
                    type: defType,
                    total: 0,
                    active: 0,
                    scheduled: 0,
                    completed: 0,
                });
            }
        }

        const generalTotals = { total: 0, active: 0, scheduled: 0, completed: 0 };

        for (const absence of absences) {
            const key = normalizeAbsenceType(absence.type);
            let entry = statsMap.get(key);
            if (!entry) {
                entry = { type: key, total: 0, active: 0, scheduled: 0, completed: 0 };
                statsMap.set(key, entry);
            }

            const status = getAbsenceStatus(absence);
            entry.total += 1;
            generalTotals.total += 1;

            if (status === 'Vigente') {
                entry.active += 1;
                generalTotals.active += 1;
            } else if (status === 'Programado') {
                entry.scheduled += 1;
                generalTotals.scheduled += 1;
            } else {
                entry.completed += 1;
                generalTotals.completed += 1;
            }
        }

        const defaultSet = new Set(normalizedDefaults);
        const orderedDefaults = normalizedDefaults.map((t) => statsMap.get(t)!);
        const extras = Array.from(statsMap.values())
            .filter((item) => !defaultSet.has(item.type))
            .sort((a, b) => a.type.localeCompare(b.type, 'pt-BR'));

        return {
            items: [...orderedDefaults, ...extras],
            totals: generalTotals,
        };
    }, [absences, defaultTypes]);

    const scopeTotal = scope === 'active' ? totals.active : totals.total;

    return (
        <section className="card-panel p-4 space-y-3" aria-label="Resumo por motivo de afastamento">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                    <h2 className="text-xs font-bold uppercase tracking-wider text-foreground">
                        Resumo por Motivo
                    </h2>
                    <span className="text-xs text-secondary">
                        {totals.total} {totals.total === 1 ? 'registro' : 'registros'} ·{' '}
                        <span className="font-semibold text-foreground">{totals.active}</span>{' '}
                        {totals.active === 1 ? 'vigente hoje' : 'vigentes hoje'}
                    </span>
                </div>

                <div
                    className="inline-flex items-center rounded-lg border border-border bg-elevated/70 p-0.5 text-xs"
                    role="group"
                    aria-label="Escopo de contagem"
                >
                    <button
                        type="button"
                        onClick={() => onScopeChange('all')}
                        className={cn(
                            'px-2.5 py-1 rounded-md font-semibold transition-colors',
                            scope === 'all'
                                ? 'bg-primary text-white shadow-sm'
                                : 'text-secondary hover:text-foreground'
                        )}
                    >
                        Todos
                    </button>
                    <button
                        type="button"
                        onClick={() => onScopeChange('active')}
                        className={cn(
                            'px-2.5 py-1 rounded-md font-semibold transition-colors',
                            scope === 'active'
                                ? 'bg-primary text-white shadow-sm'
                                : 'text-secondary hover:text-foreground'
                        )}
                    >
                        Somente Vigentes
                    </button>
                </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                <button
                    type="button"
                    onClick={() => onSelectType('ALL')}
                    className={cn(
                        'text-left rounded-xl border p-3 transition-all cursor-pointer bg-elevated/40 hover:bg-surface-hover',
                        selectedType === 'ALL'
                            ? 'border-primary ring-2 ring-primary/20 bg-primary/5'
                            : 'border-border'
                    )}
                >
                    <div className="flex items-center justify-between gap-1.5">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-secondary truncate">
                            Todos os Motivos
                        </span>
                        <span className="w-2 h-2 rounded-full bg-primary shrink-0" />
                    </div>
                    <div className="mt-1.5 flex items-baseline justify-between gap-2">
                        <span className="text-2xl font-mono font-bold text-foreground leading-none">
                            {scopeTotal}
                        </span>
                        <span className="text-[11px] text-secondary truncate">
                            {scope === 'active'
                                ? 'em andamento'
                                : `${totals.active} ${totals.active === 1 ? 'vigente' : 'vigentes'}`}
                        </span>
                    </div>
                </button>

                {items.map((item) => {
                    const style = TYPE_STYLE_MAP[item.type] ?? DEFAULT_TYPE_STYLE;
                    const count = scope === 'active' ? item.active : item.total;
                    const isSelected = selectedType === item.type;
                    const pct = scopeTotal > 0 ? Math.round((count / scopeTotal) * 100) : 0;

                    return (
                        <button
                            key={item.type}
                            type="button"
                            onClick={() => onSelectType(isSelected ? 'ALL' : item.type)}
                            title={
                                isSelected
                                    ? `Limpar filtro de ${item.type}`
                                    : `Filtrar afastamentos por ${item.type}`
                            }
                            className={cn(
                                'text-left rounded-xl border p-3 transition-all cursor-pointer bg-elevated/40 hover:bg-surface-hover',
                                isSelected
                                    ? 'border-primary ring-2 ring-primary/20 bg-primary/5'
                                    : 'border-border'
                            )}
                        >
                            <div className="flex items-center justify-between gap-1.5">
                                <span
                                    className={cn(
                                        'px-1.5 py-0.5 rounded-full border text-[10px] font-bold uppercase tracking-wider truncate',
                                        style.badge
                                    )}
                                >
                                    {item.type}
                                </span>
                                <span className={cn('w-2 h-2 rounded-full shrink-0', style.dot)} />
                            </div>

                            <div className="mt-1.5 flex items-baseline justify-between gap-2">
                                <span
                                    className={cn(
                                        'text-2xl font-mono font-bold leading-none',
                                        count > 0 ? style.value : 'text-secondary/60'
                                    )}
                                >
                                    {count}
                                </span>
                                <span className="text-[11px] text-secondary truncate">
                                    {scope === 'active'
                                        ? `${pct}% hoje`
                                        : `${item.active} ${item.active === 1 ? 'vigente' : 'vigentes'}`}
                                </span>
                            </div>
                        </button>
                    );
                })}
            </div>
        </section>
    );
};
