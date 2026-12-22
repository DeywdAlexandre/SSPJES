import React, { useState } from 'react';
import {
    LayoutDashboard,
    LayoutGrid,
    Users,
    Calendar,
    FileText,
    Settings,
    List,
    Truck,
    Car,
    DollarSign,
    Map,
    Shield,
    Trash2,
    Activity,
    BarChart3,
    UserMinus,
    CalendarRange,
    UserCheck,
    ArrowLeftRight,
    Building2,
    Sliders,
    Bot,
    CheckCircle2,
    Printer,
    FileCog,
    FileBarChart,
    ChevronLeft,
    ChevronRight,
    ChevronDown,
    LogOut,
    X,
    Bell,
} from 'lucide-react';
import { cn } from '../../lib/utils';
import { NAV_GROUPS } from './navConfig';
import { useTabs } from '../../context/TabContext';
import { useAuth } from '../../context/AuthContext';

const ICON_MAP: Record<string, React.ComponentType<{ size?: number; className?: string }>> = {
    LayoutDashboard,
    LayoutGrid,
    Users,
    Calendar,
    FileText,
    Settings,
    List,
    Truck,
    Car,
    DollarSign,
    Map,
    Shield,
    Trash2,
    Activity,
    BarChart3,
    UserMinus,
    CalendarRange,
    UserCheck,
    ArrowLeftRight,
    Building2,
    Sliders,
    Bot,
    CheckCircle2,
    Printer,
    FileCog,
    FileBarChart,
    Bell,
};

interface AppSidebarProps {
    collapsed: boolean;
    onToggleCollapse: () => void;
    mobileOpen: boolean;
    onCloseMobile: () => void;
    currentViewType: string;
    shiftTypes?: any[];
    schedules?: Record<string, string>;
    diariaData?: { diariaTypes: any[] };
    diariaSchedules?: { diarias: Record<string, string> };
}

export const AppSidebar: React.FC<AppSidebarProps> = ({
    collapsed,
    onToggleCollapse,
    mobileOpen,
    onCloseMobile,
    currentViewType,
    shiftTypes = [],
    schedules = {},
    diariaData = { diariaTypes: [] },
    diariaSchedules = { diarias: {} },
}) => {
    const { openTab, activeTabId, tabs } = useTabs();
    const { user, roles, logout, canViewTab, canViewTabType } = useAuth();
    const [openReports, setOpenReports] = useState(false);

    const activeTabObj = tabs.find((t) => t.id === activeTabId);

    const activePjesReports = shiftTypes.filter((st: any) =>
        Object.values(schedules).some((v) => v === st.abbreviation)
    );
    const activeDiariaReports = diariaData.diariaTypes.filter((dt: any) =>
        Object.values(diariaSchedules.diarias || {}).some((v) => v === dt.id)
    );
    const hasDynamicReports =
        canViewTab('pjes-outputs') && (activePjesReports.length > 0 || activeDiariaReports.length > 0);

    const initials = (user?.name || 'AD')
        .split(' ')
        .filter(Boolean)
        .slice(0, 2)
        .map((n) => n[0]?.toUpperCase())
        .join('');

    const handleSelectItem = (item: (typeof NAV_GROUPS)[number]['items'][number]) => {
        openTab({
            id: item.id,
            type: item.tabType,
            title: item.title,
        });
        onCloseMobile();
    };

    const renderSidebar = (isMobileDrawer: boolean) => {
        const isCollapsed = isMobileDrawer ? false : collapsed;
        return (
        <aside
            className={cn(
                'h-full bg-sidebar border-r border-border flex flex-col transition-all duration-200 select-none',
                isCollapsed ? 'w-[72px]' : 'w-64'
            )}
        >
            {/* Brand Header */}
            <div
                className={cn(
                    'h-14 border-b border-border flex items-center px-3.5 shrink-0',
                    isCollapsed ? 'justify-center' : 'justify-between'
                )}
            >
                <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-primary to-blue-700 text-white flex items-center justify-center shadow-sm shrink-0 relative">
                        <Shield size={18} />
                        <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-accent border-2 border-sidebar" />
                    </div>
                    {!isCollapsed && (
                        <div className="min-w-0">
                            <div className="font-display font-extrabold text-sm text-foreground tracking-tight truncate">
                                ADM PMPE
                            </div>
                            <div className="text-[10px] font-semibold uppercase tracking-widest text-secondary truncate">
                                Escalas & Pessoal
                            </div>
                        </div>
                    )}
                </div>

                {/* Desktop collapse toggle */}
                {!isCollapsed && !isMobileDrawer && (
                    <button
                        onClick={onToggleCollapse}
                        className="hidden lg:inline-flex p-1.5 rounded-lg text-secondary hover:text-foreground hover:bg-surface-hover transition-colors cursor-pointer"
                        title="Recolher menu"
                    >
                        <ChevronLeft size={16} />
                    </button>
                )}

                {/* Mobile close button */}
                {isMobileDrawer && (
                    <button
                        onClick={onCloseMobile}
                        className="lg:hidden p-1.5 rounded-lg text-secondary hover:text-foreground hover:bg-surface-hover cursor-pointer"
                        aria-label="Fechar menu"
                    >
                        <X size={18} />
                    </button>
                )}
            </div>

            {isCollapsed && (
                <div className="hidden lg:flex justify-center py-2 border-b border-border/60">
                    <button
                        onClick={onToggleCollapse}
                        className="p-1.5 rounded-lg text-secondary hover:text-foreground hover:bg-surface-hover transition-colors cursor-pointer"
                        title="Expandir menu"
                    >
                        <ChevronRight size={16} />
                    </button>
                </div>
            )}

            {/* Navigation Groups */}
            <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-5">
                {NAV_GROUPS.filter((g) => !g.masterOnly || roles.is_master).map((group) => {
                    const visibleItems = group.items.filter(
                        (i) => (!i.masterOnly || roles.is_master) && canViewTabType(i.tabType)
                    );
                    const showDynamicPjesOutputs = group.id === 'pjes' && hasDynamicReports;
                    if (visibleItems.length === 0 && !showDynamicPjesOutputs) return null;

                    return (
                        <div key={group.id} className="space-y-1">
                            {!isCollapsed ? (
                                <div className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-[0.14em] text-secondary/75">
                                    {group.label}
                                </div>
                            ) : (
                                <div className="mx-2 my-1 border-t border-border/60" />
                            )}

                            {visibleItems.map((item) => {
                                const Icon = ICON_MAP[item.icon] || FileText;
                                const isActive =
                                    activeTabObj?.id === item.id ||
                                    (!activeTabObj && currentViewType === item.tabType) ||
                                    (activeTabObj?.type === item.tabType && !activeTabObj?.data);

                                return (
                                    <button
                                        key={item.id}
                                        onClick={() => handleSelectItem(item)}
                                        title={isCollapsed ? item.label : undefined}
                                        className={cn(
                                            'w-full flex items-center gap-3 rounded-lg text-sm transition-all cursor-pointer relative group',
                                            isCollapsed ? 'justify-center px-2 py-2.5' : 'px-3 py-2',
                                            isActive
                                                ? 'bg-primary/12 text-primary font-semibold'
                                                : 'text-text hover:text-foreground hover:bg-surface-hover font-medium'
                                        )}
                                    >
                                        {isActive && (
                                            <span className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full bg-primary" />
                                        )}
                                        <Icon
                                            size={18}
                                            className={cn(
                                                'shrink-0 transition-colors',
                                                isActive ? 'text-primary' : 'text-secondary group-hover:text-foreground'
                                            )}
                                        />
                                        {!isCollapsed && <span className="truncate">{item.label}</span>}
                                    </button>
                                );
                            })}

                            {/* Submenu dinâmico de Escalas Geradas logo abaixo do bloco PJES */}
                            {group.id === 'pjes' && hasDynamicReports && (
                                isCollapsed ? (
                                    <div className="pt-1 flex justify-center">
                                        <button
                                            onClick={() => {
                                                onToggleCollapse();
                                                setOpenReports(true);
                                            }}
                                            title="Saídas por Modalidade"
                                            className="relative p-2.5 rounded-lg text-secondary hover:text-foreground hover:bg-surface-hover transition-colors cursor-pointer"
                                        >
                                            <FileText size={18} />
                                            <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-primary" />
                                        </button>
                                    </div>
                                ) : (
                                    <div className="pt-1">
                                        <button
                                            onClick={() => setOpenReports((prev) => !prev)}
                                            className="w-full flex items-center justify-between px-3 py-1.5 text-xs font-medium text-secondary hover:text-foreground rounded-lg hover:bg-surface-hover transition-colors cursor-pointer"
                                        >
                                            <span className="flex items-center gap-2">
                                                <FileText size={14} />
                                                Saídas por Modalidade
                                            </span>
                                            <ChevronDown
                                                size={14}
                                                className={cn('transition-transform', openReports && 'rotate-180')}
                                            />
                                        </button>

                                        {openReports && (
                                            <div className="mt-1 ml-3 pl-3 border-l border-border space-y-0.5">
                                                {activePjesReports.map((st: any) => {
                                                    const repId = `pjes-report-${st.id}`;
                                                    const isRepActive = activeTabObj?.id === repId;
                                                    return (
                                                        <button
                                                            key={st.id}
                                                            onClick={() => {
                                                                openTab({
                                                                    id: repId,
                                                                    type: 'pjes-report',
                                                                    title: st.name,
                                                                    data: { shiftTypeId: st.id },
                                                                });
                                                                onCloseMobile();
                                                            }}
                                                            className={cn(
                                                                'w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-xs transition-colors cursor-pointer truncate',
                                                                isRepActive
                                                                    ? 'bg-primary/12 text-primary font-semibold'
                                                                    : 'text-secondary hover:text-foreground hover:bg-surface-hover'
                                                            )}
                                                        >
                                                            <span
                                                                className="w-2 h-2 rounded-full shrink-0"
                                                                style={{ backgroundColor: st.color || '#3b82f6' }}
                                                            />
                                                            <span className="truncate">{st.name}</span>
                                                        </button>
                                                    );
                                                })}
                                                {activeDiariaReports.map((dt: any) => {
                                                    const repId = `diaria-report-${dt.id}`;
                                                    const isRepActive = activeTabObj?.id === repId;
                                                    return (
                                                        <button
                                                            key={dt.id}
                                                            onClick={() => {
                                                                openTab({
                                                                    id: repId,
                                                                    type: 'diaria-report',
                                                                    title: dt.name,
                                                                    data: { diariaTypeId: dt.id },
                                                                });
                                                                onCloseMobile();
                                                            }}
                                                            className={cn(
                                                                'w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-xs transition-colors cursor-pointer truncate',
                                                                isRepActive
                                                                    ? 'bg-amber-500/15 text-amber-500 font-semibold'
                                                                    : 'text-secondary hover:text-foreground hover:bg-surface-hover'
                                                            )}
                                                        >
                                                            <span
                                                                className="w-2 h-2 rounded-full shrink-0"
                                                                style={{ backgroundColor: dt.color || '#f59e0b' }}
                                                            />
                                                            <span className="truncate">{dt.name}</span>
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        )}
                                    </div>
                                )
                            )}
                        </div>
                    );
                })}

                {!roles.is_master && (
                    <div className="space-y-1">
                        {isCollapsed && <div className="mx-2 my-1 border-t border-border/60" />}
                        <button
                            onClick={() => {
                                openTab({ id: 'settings', type: 'settings', title: 'Configurações' });
                                onCloseMobile();
                            }}
                            title={isCollapsed ? 'Configurações' : undefined}
                            className={cn(
                                'w-full flex items-center gap-3 rounded-lg text-sm transition-all cursor-pointer relative group',
                                isCollapsed ? 'justify-center px-2 py-2.5' : 'px-3 py-2',
                                currentViewType === 'settings'
                                    ? 'bg-primary/12 text-primary font-semibold'
                                    : 'text-text hover:text-foreground hover:bg-surface-hover font-medium'
                            )}
                        >
                            {currentViewType === 'settings' && (
                                <span className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full bg-primary" />
                            )}
                            <Settings
                                size={18}
                                className={cn(
                                    'shrink-0 transition-colors',
                                    currentViewType === 'settings' ? 'text-primary' : 'text-secondary group-hover:text-foreground'
                                )}
                            />
                            {!isCollapsed && <span>Configurações</span>}
                        </button>
                    </div>
                )}
            </nav>

            {/* User Footer */}
            <div className="border-t border-border p-3 shrink-0">
                <div className={cn('flex items-center gap-2.5', isCollapsed ? 'flex-col justify-center' : 'justify-between')}>
                    <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-lg bg-primary/15 text-primary font-bold text-xs flex items-center justify-center shrink-0 border border-primary/20">
                            {initials}
                        </div>
                        {!isCollapsed && (
                            <div className="min-w-0">
                                <div className="text-xs font-semibold text-foreground truncate">
                                    {user?.name || 'Operador'}
                                </div>
                                <div className="text-[10px] font-semibold uppercase tracking-wider text-secondary">
                                    {roles.is_master ? 'Admin Master' : 'Operador'}
                                </div>
                            </div>
                        )}
                    </div>
                    <button
                        onClick={logout}
                        className="p-1.5 rounded-lg text-secondary hover:text-danger hover:bg-danger/10 transition-colors cursor-pointer"
                        title="Sair"
                        aria-label="Sair"
                    >
                        <LogOut size={16} />
                    </button>
                </div>
            </div>
        </aside>
        );
    };

    return (
        <>
            {/* Desktop fixed rail */}
            <div className="hidden lg:block h-full shrink-0 no-print">{renderSidebar(false)}</div>

            {/* Mobile drawer */}
            {mobileOpen && (
                <div className="fixed inset-0 z-50 lg:hidden flex no-print">
                    <div
                        className="fixed inset-0 bg-black/50 backdrop-blur-xs"
                        onClick={onCloseMobile}
                    />
                    <div className="relative z-10 h-full">{renderSidebar(true)}</div>
                </div>
            )}
        </>
    );
};
