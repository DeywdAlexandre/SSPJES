import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
    AlertTriangle,
    ArrowUpRight,
    Bell,
    CalendarRange,
    Car,
    Cloud,
    RefreshCw,
    Search,
    ShieldCheck,
    Truck,
    XCircle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTabs } from '../../context/TabContext';
import { useOfficeConflictConfig } from '../../hooks/useOfficeConflictConfig';
import { isFirebaseConfigured, isPrimaryMasterEmail } from '../../lib/firebase';
import { cn } from '../../lib/utils';
import {
    AlertCategory,
    AlertSeverity,
    SystemAlertItem,
    VolunteerMonthlyRecord,
    buildDriverAlerts,
    buildFleetAlerts,
    buildPjesAndDiariaAlerts,
    evaluateBackupHealth,
    sortSystemAlerts,
} from '../../logic/systemAlertsLogic';
import { maintenanceService, vehicleService, volunteerService } from '../../services';
import { CloudBackupManifest, cloudBackupService } from '../../services/cloudBackupService';
import { invalidateCachePrefix } from '../../services/memoryCache';
import type {
    DiariaType,
    P1Absence,
    P1Vacation,
    Person,
    ScheduleBlock,
    ScheduleMap,
    ShiftType,
} from '../../types';
import type { MaintenanceRecord, Vehicle } from '../../types/fleet';
import { PageHeader } from '../ui/PageHeader';
import { StatCard } from '../ui/StatCard';

interface SystemAlertsViewProps {
    personnel: Person[];
    pjesPersonnel: Person[];
    vacations: P1Vacation[];
    absences: P1Absence[];
    schedules: ScheduleMap;
    shiftTypes: ShiftType[];
    diariaData: { diariaTypes: DiariaType[] };
    diariaSchedules: { diarias: Record<string, string> };
    ordinaryOperationalDays: Record<string, number[]>;
    ordinaryOfficeServices: Record<string, Record<number, { start: number; end: number }>>;
    scheduleBlocks: Record<string, ScheduleBlock>;
    currentMonth: string;
}

const CATEGORY_META: Record<
    AlertCategory,
    { label: string; icon: React.ComponentType<{ size?: number; className?: string }> }
> = {
    drivers: { label: 'Motoristas', icon: Truck },
    fleet: { label: 'Frota', icon: Car },
    pjes: { label: 'PJES & Cotas', icon: CalendarRange },
    backup: { label: 'Backup R2', icon: Cloud },
};

export const SystemAlertsView: React.FC<SystemAlertsViewProps> = ({
    personnel,
    pjesPersonnel,
    vacations,
    absences,
    schedules,
    shiftTypes,
    diariaData,
    diariaSchedules,
    ordinaryOperationalDays,
    ordinaryOfficeServices,
    scheduleBlocks,
    currentMonth,
}) => {
    const { user, domainReads, canViewTab, canViewTabType } = useAuth();
    const { openTab } = useTabs();
    const { allowOfficeConflict } = useOfficeConflictConfig();

    const canCheckDrivers = canViewTab('drivers');
    const canCheckFleet = canViewTab('fleet');
    const canCheckPjes = domainReads.canReadSchedules || domainReads.canReadDiariaSchedules;
    const canReadVolunteers =
        canViewTab('pjes-volunteers') ||
        canViewTab('pjes-grade') ||
        canViewTab('pjes-compliance');
    const canCheckBackup = isFirebaseConfigured && isPrimaryMasterEmail(user?.email);

    const [vehicles, setVehicles] = useState<Vehicle[]>([]);
    const [maintenanceRecords, setMaintenanceRecords] = useState<MaintenanceRecord[]>([]);
    const [volunteers, setVolunteers] = useState<VolunteerMonthlyRecord[] | null>(null);
    const [backupManifest, setBackupManifest] = useState<CloudBackupManifest | null>(null);
    const [backupError, setBackupError] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);

    const [categoryFilter, setCategoryFilter] = useState<'ALL' | AlertCategory>('ALL');
    const [severityFilter, setSeverityFilter] = useState<'ALL' | AlertSeverity>('ALL');
    const [search, setSearch] = useState('');

    const loadDynamicSources = useCallback(
        async (forceRefresh = false) => {
            if (forceRefresh) {
                invalidateCachePrefix('vehicles');
                invalidateCachePrefix('maintenance_notes');
            }

            setLoading(true);
            try {
                const tasks: Promise<void>[] = [];

                if (canCheckFleet) {
                    tasks.push(
                        Promise.all([vehicleService.getAll(), maintenanceService.getAll()])
                            .then(([vehList, maintList]) => {
                                setVehicles(vehList);
                                setMaintenanceRecords(maintList);
                            })
                            .catch((err) => {
                                console.error('Erro ao carregar dados de frota para alertas:', err);
                            })
                    );
                } else {
                    setVehicles([]);
                    setMaintenanceRecords([]);
                }

                if (canReadVolunteers) {
                    tasks.push(
                        volunteerService
                            .getByMonth(currentMonth)
                            .then((list) => setVolunteers(list))
                            .catch((err) => {
                                console.error('Erro ao carregar voluntários para alertas:', err);
                                setVolunteers(null);
                            })
                    );
                } else {
                    setVolunteers(null);
                }

                if (canCheckBackup) {
                    tasks.push(
                        cloudBackupService
                            .listBackups()
                            .then((res) => {
                                setBackupManifest(res.manifest);
                                setBackupError(null);
                            })
                            .catch((err: any) => {
                                setBackupManifest(null);
                                setBackupError(err?.message || 'Erro ao consultar Worker Cloudflare R2.');
                            })
                    );
                } else {
                    setBackupManifest(null);
                    setBackupError(null);
                }

                await Promise.all(tasks);
            } finally {
                setLoading(false);
            }
        },
        [canCheckFleet, canReadVolunteers, canCheckBackup, currentMonth]
    );

    useEffect(() => {
        loadDynamicSources(false);
    }, [loadDynamicSources]);

    const backupEvaluation = useMemo(() => {
        if (!canCheckBackup) {
            return {
                summary: {
                    status: 'unavailable' as const,
                    label: isFirebaseConfigured ? 'Restrito ao Master Principal' : 'Modo Local',
                    detail: isFirebaseConfigured
                        ? 'O monitoramento automático do bucket Cloudflare R2 é visível apenas para o Administrador Master Principal.'
                        : 'Backup automático Cloudflare R2 ativo apenas no ambiente Firebase de produção.',
                },
                alerts: [] as SystemAlertItem[],
            };
        }
        return evaluateBackupHealth(backupManifest, backupError);
    }, [canCheckBackup, backupManifest, backupError]);

    const allAlerts = useMemo(() => {
        const list: SystemAlertItem[] = [];

        if (canCheckDrivers) {
            list.push(...buildDriverAlerts(personnel));
        }

        if (canCheckFleet) {
            list.push(...buildFleetAlerts(vehicles, maintenanceRecords));
        }

        if (canCheckPjes) {
            list.push(
                ...buildPjesAndDiariaAlerts({
                    personnel: pjesPersonnel,
                    schedules,
                    diarias: diariaSchedules.diarias || {},
                    shiftTypes,
                    diariaTypes: diariaData.diariaTypes || [],
                    volunteers,
                    ordinaryOperationalDays,
                    ordinaryOfficeServices,
                    scheduleBlocks,
                    vacations,
                    absences,
                    currentMonth,
                    allowOfficeConflict,
                })
            );
        }

        if (canCheckBackup) {
            list.push(...backupEvaluation.alerts);
        }

        return sortSystemAlerts(list);
    }, [
        canCheckDrivers,
        canCheckFleet,
        canCheckPjes,
        canCheckBackup,
        personnel,
        vehicles,
        maintenanceRecords,
        pjesPersonnel,
        schedules,
        diariaSchedules.diarias,
        shiftTypes,
        diariaData.diariaTypes,
        volunteers,
        ordinaryOperationalDays,
        ordinaryOfficeServices,
        scheduleBlocks,
        vacations,
        absences,
        currentMonth,
        allowOfficeConflict,
        backupEvaluation.alerts,
    ]);

    const counts = useMemo(() => {
        let critical = 0;
        let warning = 0;
        let drivers = 0;
        let fleet = 0;
        let pjes = 0;
        let backup = 0;

        for (const item of allAlerts) {
            if (item.severity === 'critical') critical++;
            else if (item.severity === 'warning') warning++;

            if (item.category === 'drivers') drivers++;
            else if (item.category === 'fleet') fleet++;
            else if (item.category === 'pjes') pjes++;
            else if (item.category === 'backup') backup++;
        }

        return {
            total: allAlerts.length,
            critical,
            warning,
            drivers,
            fleet,
            pjes,
            backup,
            sstrans: drivers + fleet,
        };
    }, [allAlerts]);

    const filteredAlerts = useMemo(() => {
        const q = search.trim().toLowerCase();
        return allAlerts.filter((item) => {
            if (categoryFilter !== 'ALL' && item.category !== categoryFilter) return false;
            if (severityFilter !== 'ALL' && item.severity !== severityFilter) return false;
            if (!q) return true;
            return (
                item.title.toLowerCase().includes(q) ||
                item.description.toLowerCase().includes(q) ||
                (item.badge || '').toLowerCase().includes(q) ||
                (item.meta || '').toLowerCase().includes(q)
            );
        });
    }, [allAlerts, categoryFilter, severityFilter, search]);

    const monthLabel = useMemo(() => {
        try {
            return format(parseISO(`${currentMonth}-01`), "MMMM 'de' yyyy", { locale: ptBR });
        } catch {
            return currentMonth;
        }
    }, [currentMonth]);

    const backupTone =
        backupEvaluation.summary.status === 'healthy'
            ? {
                  card: 'border-emerald-500/25',
                  icon: 'bg-emerald-500/12 text-emerald-500 border-emerald-500/20',
                  badge: 'bg-emerald-500/15 text-emerald-500 border-emerald-500/25',
              }
            : backupEvaluation.summary.status === 'warning'
              ? {
                    card: 'border-amber-500/30',
                    icon: 'bg-amber-500/12 text-amber-500 border-amber-500/20',
                    badge: 'bg-amber-500/15 text-amber-500 border-amber-500/25',
                }
              : backupEvaluation.summary.status === 'critical'
                ? {
                      card: 'border-rose-500/30',
                      icon: 'bg-rose-500/12 text-rose-500 border-rose-500/20',
                      badge: 'bg-rose-500/15 text-rose-500 border-rose-500/25',
                  }
                : {
                      card: 'border-border',
                      icon: 'bg-surface-hover text-secondary border-border',
                      badge: 'bg-surface-hover text-secondary border-border',
                  };

    return (
        <div className="space-y-6 max-w-7xl mx-auto pb-12 animate-fade-in">
            <PageHeader
                icon={<Bell size={22} />}
                title="Alertas do Sistema"
                badge={monthLabel}
                subtitle="Monitoramento consolidado de CNH/CCVE, manutenção e troca de óleo da frota, conflitos ou excesso de cotas no mês e saúde do backup na nuvem."
                actions={
                    <button
                        type="button"
                        onClick={() => loadDynamicSources(true)}
                        disabled={loading}
                        className="btn-secondary"
                    >
                        <RefreshCw size={15} className={cn(loading && 'animate-spin')} />
                        {loading ? 'Atualizando...' : 'Atualizar'}
                    </button>
                }
            />

            {/* Cards de Resumo (clicáveis para filtrar) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard
                    icon={<XCircle size={20} />}
                    label="Alertas Críticos"
                    value={counts.critical}
                    hint="Ação imediata recomendada"
                    tone={counts.critical > 0 ? 'rose' : 'emerald'}
                    onClick={() => {
                        setCategoryFilter('ALL');
                        setSeverityFilter((curr) => (curr === 'critical' ? 'ALL' : 'critical'));
                    }}
                />
                <StatCard
                    icon={<AlertTriangle size={20} />}
                    label="Avisos / Atenção"
                    value={counts.warning}
                    hint="Vencimentos próximos e metas"
                    tone={counts.warning > 0 ? 'amber' : 'emerald'}
                    onClick={() => {
                        setCategoryFilter('ALL');
                        setSeverityFilter((curr) => (curr === 'warning' ? 'ALL' : 'warning'));
                    }}
                />
                <StatCard
                    icon={<Car size={20} />}
                    label="Motoristas & Frota"
                    value={counts.sstrans}
                    hint={`${counts.drivers} habilitação • ${counts.fleet} frota`}
                    tone={counts.sstrans > 0 ? 'blue' : 'slate'}
                    onClick={() => {
                        setSeverityFilter('ALL');
                        setCategoryFilter((curr) =>
                            curr === 'fleet' ? 'drivers' : curr === 'drivers' ? 'ALL' : 'fleet'
                        );
                    }}
                />
                <StatCard
                    icon={<CalendarRange size={20} />}
                    label="PJES & Cotas"
                    value={counts.pjes}
                    hint={`Conflitos e excessos em ${monthLabel}`}
                    tone={counts.pjes > 0 ? 'purple' : 'slate'}
                    onClick={() => {
                        setSeverityFilter('ALL');
                        setCategoryFilter((curr) => (curr === 'pjes' ? 'ALL' : 'pjes'));
                    }}
                />
            </div>

            {/* Card de Saúde do Backup Automático Cloudflare R2 */}
            <div
                className={cn(
                    'card-panel p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border',
                    backupTone.card
                )}
            >
                <div className="flex items-start gap-3.5 min-w-0">
                    <div className={cn('p-2.5 rounded-xl border shrink-0', backupTone.icon)}>
                        <Cloud size={19} />
                    </div>
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                            <h2 className="text-sm font-bold text-foreground">
                                Backup Automático (Cloudflare R2)
                            </h2>
                            <span className={cn('badge-pill border', backupTone.badge)}>
                                {backupEvaluation.summary.label}
                            </span>
                        </div>
                        <p className="text-xs text-secondary mt-0.5 leading-relaxed">
                            {backupEvaluation.summary.detail}
                        </p>
                    </div>
                </div>
                {canViewTabType('settings') && (
                    <button
                        type="button"
                        onClick={() =>
                            openTab({ id: 'settings', type: 'settings', title: 'Configurações' })
                        }
                        className="btn-secondary text-xs shrink-0"
                    >
                        Abrir Configurações
                        <ArrowUpRight size={14} />
                    </button>
                )}
            </div>

            {/* Barra de Filtros e Busca */}
            <div className="card-panel p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                    {(
                        [
                            { id: 'ALL', label: `Todos (${counts.total})`, show: true },
                            { id: 'drivers', label: `Motoristas (${counts.drivers})`, show: canCheckDrivers },
                            { id: 'fleet', label: `Frota (${counts.fleet})`, show: canCheckFleet },
                            { id: 'pjes', label: `PJES & Cotas (${counts.pjes})`, show: canCheckPjes },
                            { id: 'backup', label: `Backup R2 (${counts.backup})`, show: canCheckBackup },
                        ] as const
                    )
                        .filter((c) => c.show)
                        .map((chip) => (
                            <button
                                key={chip.id}
                                type="button"
                                onClick={() => setCategoryFilter(chip.id)}
                                className={cn(
                                    'px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer border',
                                    categoryFilter === chip.id
                                        ? 'bg-primary text-white border-primary shadow-2xs'
                                        : 'bg-elevated text-secondary hover:text-foreground border-border'
                                )}
                            >
                                {chip.label}
                            </button>
                        ))}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    {(
                        [
                            { id: 'ALL', label: 'Todas severidades' },
                            { id: 'critical', label: 'Críticos' },
                            { id: 'warning', label: 'Atenção' },
                        ] as const
                    ).map((sev) => (
                        <button
                            key={sev.id}
                            type="button"
                            onClick={() => setSeverityFilter(sev.id)}
                            className={cn(
                                'px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer border',
                                severityFilter === sev.id
                                    ? 'bg-primary/15 text-primary border-primary/30'
                                    : 'bg-elevated text-secondary hover:text-foreground border-border'
                            )}
                        >
                            {sev.label}
                        </button>
                    ))}

                    <div className="relative flex-1 sm:w-60 sm:flex-initial">
                        <Search
                            size={14}
                            className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary pointer-events-none"
                        />
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Filtrar alertas..."
                            className="input-field w-full pl-8 py-1.5 text-xs"
                        />
                    </div>
                </div>
            </div>

            {/* Lista de Alertas */}
            {filteredAlerts.length === 0 ? (
                <div className="card-panel p-12 text-center space-y-3">
                    <div className="w-14 h-14 rounded-2xl bg-emerald-500/12 text-emerald-500 border border-emerald-500/25 flex items-center justify-center mx-auto">
                        <ShieldCheck size={28} />
                    </div>
                    <h3 className="text-lg font-bold text-foreground">
                        {counts.total === 0
                            ? 'Nenhum alerta pendente no momento'
                            : 'Nenhum alerta encontrado com estes filtros'}
                    </h3>
                    <p className="text-sm text-secondary max-w-md mx-auto">
                        {counts.total === 0
                            ? 'Todos os módulos monitorados para o seu perfil estão em conformidade.'
                            : 'Limpe os filtros ou ajuste a busca para visualizar os demais avisos.'}
                    </p>
                    {counts.total > 0 && (
                        <button
                            type="button"
                            onClick={() => {
                                setCategoryFilter('ALL');
                                setSeverityFilter('ALL');
                                setSearch('');
                            }}
                            className="btn-secondary text-xs mx-auto"
                        >
                            Limpar filtros
                        </button>
                    )}
                </div>
            ) : (
                <div className="space-y-2.5">
                    {filteredAlerts.map((item) => {
                        const catMeta = CATEGORY_META[item.category];
                        const CatIcon = catMeta.icon;
                        const isCrit = item.severity === 'critical';
                        const isWarn = item.severity === 'warning';

                        return (
                            <div
                                key={item.id}
                                className={cn(
                                    'card-panel p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-l-4 transition-colors hover:border-primary/40',
                                    isCrit
                                        ? 'border-l-rose-500'
                                        : isWarn
                                          ? 'border-l-amber-500'
                                          : 'border-l-blue-500'
                                )}
                            >
                                <div className="flex items-start gap-3.5 min-w-0">
                                    <div
                                        className={cn(
                                            'p-2.5 rounded-xl border shrink-0 mt-0.5',
                                            isCrit
                                                ? 'bg-rose-500/12 text-rose-500 border-rose-500/25'
                                                : isWarn
                                                  ? 'bg-amber-500/12 text-amber-500 border-amber-500/25'
                                                  : 'bg-blue-500/12 text-blue-500 border-blue-500/25'
                                        )}
                                    >
                                        <CatIcon size={18} />
                                    </div>
                                    <div className="min-w-0 space-y-1">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span
                                                className={cn(
                                                    'badge-pill border uppercase',
                                                    isCrit
                                                        ? 'bg-rose-500/15 text-rose-500 border-rose-500/25'
                                                        : isWarn
                                                          ? 'bg-amber-500/15 text-amber-500 border-amber-500/25'
                                                          : 'bg-blue-500/15 text-blue-500 border-blue-500/25'
                                                )}
                                            >
                                                {isCrit ? 'Crítico' : isWarn ? 'Atenção' : 'Info'}
                                            </span>
                                            <span className="text-[11px] font-semibold text-secondary uppercase tracking-wider">
                                                {catMeta.label}
                                            </span>
                                            {item.badge && (
                                                <span className="badge-pill bg-elevated text-text border border-border">
                                                    {item.badge}
                                                </span>
                                            )}
                                        </div>
                                        <h3 className="text-sm font-bold text-foreground leading-snug">
                                            {item.title}
                                        </h3>
                                        <p className="text-xs text-secondary leading-relaxed">
                                            {item.description}
                                        </p>
                                        {item.meta && (
                                            <div className="text-[11px] font-mono text-secondary/85">
                                                {item.meta}
                                            </div>
                                        )}
                                    </div>
                                </div>

                                {canViewTabType(item.targetTab) && (
                                    <button
                                        type="button"
                                        onClick={() =>
                                            openTab({
                                                id: item.targetTab,
                                                type: item.targetTab,
                                                title: item.targetTitle,
                                            })
                                        }
                                        className="btn-secondary text-xs shrink-0 self-start sm:self-center"
                                    >
                                        Abrir módulo
                                        <ArrowUpRight size={14} />
                                    </button>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
};
