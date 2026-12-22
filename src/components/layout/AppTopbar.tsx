import React, { useRef } from 'react';
import { Menu, ChevronLeft, ChevronRight, Calendar, Sun, Moon, Bell } from 'lucide-react';
import { format, parseISO, addMonths, subMonths } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { useTheme } from '../../context/ThemeContext';
import { useTabs } from '../../context/TabContext';
import { useAuth } from '../../context/AuthContext';
import { resolveScreenBreadcrumb } from './navConfig';

interface AppTopbarProps {
    currentMonth: string;
    setCurrentMonth: (month: string) => void;
    activeTab: string;
    onOpenMobileMenu: () => void;
}

export const AppTopbar: React.FC<AppTopbarProps> = ({
    currentMonth,
    setCurrentMonth,
    activeTab,
    onOpenMobileMenu,
}) => {
    const { theme, toggleTheme } = useTheme();
    const { tabs, activeTabId, openTab } = useTabs();
    const { canViewTabType } = useAuth();
    const monthInputRef = useRef<HTMLInputElement>(null);

    const activeTabObj = tabs.find((t) => t.id === activeTabId);
    const currentViewType = activeTabObj?.type || activeTab;
    const breadcrumb = resolveScreenBreadcrumb(currentViewType, activeTabObj?.title);

    const todayMonth = format(new Date(), 'yyyy-MM');
    const isCurrentMonth = currentMonth === todayMonth;

    const parsedDate = parseISO(`${currentMonth}-01`);
    const monthLabel = format(parsedDate, "MMMM 'de' yyyy", { locale: ptBR });
    const shortMonthLabel = format(parsedDate, 'MMM/yyyy', { locale: ptBR });

    const stepMonth = (delta: number) => {
        const next = delta > 0 ? addMonths(parsedDate, 1) : subMonths(parsedDate, 1);
        setCurrentMonth(format(next, 'yyyy-MM'));
    };

    const openMonthPicker = () => {
        const input = monthInputRef.current;
        if (!input) return;
        try {
            if (typeof input.showPicker === 'function') {
                input.showPicker();
            } else {
                input.focus();
            }
        } catch {
            input.focus();
        }
    };

    const switcherContainerClass = isCurrentMonth
        ? 'flex items-center gap-1 rounded-2xl p-1 border-2 transition-all bg-primary/20 border-primary/75 shadow-[0_0_20px_-4px_rgba(59,130,246,0.5)] hover:border-primary'
        : 'flex items-center gap-1 rounded-2xl p-1 border-2 transition-all bg-amber-500/20 border-amber-400/85 shadow-[0_0_22px_-4px_rgba(245,158,11,0.55)] hover:border-amber-400';

    const switcherArrowClass = isCurrentMonth
        ? 'p-1.5 sm:p-2 rounded-xl text-foreground hover:bg-primary/25 active:scale-95 transition-all cursor-pointer'
        : 'p-1.5 sm:p-2 rounded-xl text-amber-300 hover:bg-amber-500/25 active:scale-95 transition-all cursor-pointer';

    const calendarBadgeClass = isCurrentMonth
        ? 'flex items-center justify-center w-7 h-7 rounded-lg bg-primary text-white shadow-sm shrink-0'
        : 'flex items-center justify-center w-7 h-7 rounded-lg bg-amber-400 text-slate-950 shadow-sm shrink-0';

    const monthTextClass = isCurrentMonth
        ? 'text-xs sm:text-sm font-extrabold tracking-wide text-foreground capitalize whitespace-nowrap'
        : 'text-xs sm:text-sm font-extrabold tracking-wide text-amber-300 capitalize whitespace-nowrap';

    return (
        <header className="h-16 bg-sidebar/95 backdrop-blur-md border-b border-border px-3 sm:px-4 md:px-6 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 md:gap-4 shrink-0 no-print">
            {/* Left: Mobile button + Breadcrumb */}
            <div className="flex items-center gap-2.5 min-w-0">
                <button
                    type="button"
                    onClick={onOpenMobileMenu}
                    className="lg:hidden p-2 rounded-lg text-secondary hover:text-foreground hover:bg-surface-hover transition-colors"
                    aria-label="Abrir menu"
                >
                    <Menu size={18} />
                </button>

                <div className="hidden md:flex items-center gap-2 text-xs min-w-0">
                    <span className="text-secondary font-medium truncate">{breadcrumb.section}</span>
                    <span className="text-secondary/50">/</span>
                    <span className="font-semibold text-foreground truncate">{breadcrumb.title}</span>
                </div>
                <span className="hidden sm:flex md:hidden font-semibold text-xs text-foreground truncate">
                    {breadcrumb.title}
                </span>
            </div>

            {/* Center: Highlighted Month Switcher */}
            <div className="justify-self-center flex items-center">
                <div className={switcherContainerClass}>
                    <button
                        type="button"
                        onClick={() => stepMonth(-1)}
                        className={switcherArrowClass}
                        title="Mês anterior"
                        aria-label="Mês anterior"
                    >
                        <ChevronLeft size={17} />
                    </button>

                    <label
                        onClick={openMonthPicker}
                        className="relative flex items-center gap-2 px-2 sm:px-3 py-0.5 cursor-pointer group"
                        title="Clique para escolher o mês de competência"
                    >
                        <span className={calendarBadgeClass}>
                            <Calendar size={15} />
                        </span>
                        <span className={monthTextClass}>
                            <span className="hidden sm:inline">{monthLabel}</span>
                            <span className="sm:hidden">{shortMonthLabel}</span>
                        </span>
                        <input
                            ref={monthInputRef}
                            type="month"
                            value={currentMonth}
                            onChange={(e) => e.target.value && setCurrentMonth(e.target.value)}
                            className="absolute inset-0 opacity-0 cursor-pointer"
                            aria-label="Selecionar mês de competência"
                        />
                    </label>

                    <button
                        type="button"
                        onClick={() => stepMonth(1)}
                        className={switcherArrowClass}
                        title="Próximo mês"
                        aria-label="Próximo mês"
                    >
                        <ChevronRight size={17} />
                    </button>
                </div>
            </div>

            {/* Right: Today shortcut + Alerts + Theme Toggle */}
            <div className="justify-self-end flex items-center gap-2 shrink-0">
                {!isCurrentMonth && (
                    <button
                        type="button"
                        onClick={() => setCurrentMonth(todayMonth)}
                        className="hidden md:inline-flex px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-primary/10 text-primary hover:bg-primary/20 border border-primary/20 transition-colors cursor-pointer"
                        title="Voltar para o mês atual"
                    >
                        Hoje
                    </button>
                )}

                {canViewTabType('system-alerts') && (
                    <button
                        type="button"
                        onClick={() =>
                            openTab({
                                id: 'system-alerts',
                                type: 'system-alerts',
                                title: 'Alertas do Sistema',
                            })
                        }
                        className={
                            currentViewType === 'system-alerts'
                                ? 'p-2 rounded-xl bg-primary/12 border border-primary/35 text-primary transition-all cursor-pointer'
                                : 'p-2 rounded-xl bg-elevated border border-border text-secondary hover:text-foreground hover:bg-surface-hover transition-all cursor-pointer'
                        }
                        title="Alertas do Sistema"
                        aria-label="Abrir Alertas do Sistema"
                    >
                        <Bell size={16} />
                    </button>
                )}

                <button
                    type="button"
                    onClick={toggleTheme}
                    className="p-2 rounded-xl bg-elevated border border-border text-secondary hover:text-foreground hover:bg-surface-hover transition-all cursor-pointer"
                    title={theme === 'dark' ? 'Mudar para Tema Claro' : 'Mudar para Tema Escuro'}
                    aria-label="Alternar tema"
                >
                    {theme === 'dark' ? <Sun size={16} className="text-amber-400" /> : <Moon size={16} className="text-primary" />}
                </button>
            </div>
        </header>
    );
};
