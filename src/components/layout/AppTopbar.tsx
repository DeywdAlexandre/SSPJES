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

    return (
        <header className="h-14 bg-sidebar/95 backdrop-blur-md border-b border-border px-4 md:px-6 flex items-center justify-between gap-4 shrink-0 no-print">
            {/* Left: Mobile button + Breadcrumb */}
            <div className="flex items-center gap-3 min-w-0">
                <button
                    onClick={onOpenMobileMenu}
                    className="lg:hidden p-2 rounded-lg text-secondary hover:text-foreground hover:bg-surface-hover transition-colors"
                    aria-label="Abrir menu"
                >
                    <Menu size={18} />
                </button>

                <div className="hidden sm:flex items-center gap-2 text-xs min-w-0">
                    <span className="text-secondary font-medium truncate">{breadcrumb.section}</span>
                    <span className="text-secondary/50">/</span>
                    <span className="font-semibold text-foreground truncate">{breadcrumb.title}</span>
                </div>
                <span className="sm:hidden font-semibold text-sm text-foreground truncate">
                    {breadcrumb.title}
                </span>
            </div>

            {/* Right: Month Switcher + Alerts + Theme Toggle */}
            <div className="flex items-center gap-2.5 shrink-0">
                <div className="flex items-center bg-elevated border border-border rounded-xl p-0.5 shadow-2xs">
                    <button
                        onClick={() => stepMonth(-1)}
                        className="p-1.5 rounded-lg text-secondary hover:text-foreground hover:bg-surface-hover transition-colors cursor-pointer"
                        title="Mês anterior"
                    >
                        <ChevronLeft size={15} />
                    </button>

                    <label
                        onClick={openMonthPicker}
                        className="relative flex items-center gap-2 px-2.5 py-1 cursor-pointer group"
                    >
                        <Calendar size={14} className="text-primary shrink-0" />
                        <span className="text-xs font-semibold text-foreground capitalize whitespace-nowrap">
                            {monthLabel}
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
                        onClick={() => stepMonth(1)}
                        className="p-1.5 rounded-lg text-secondary hover:text-foreground hover:bg-surface-hover transition-colors cursor-pointer"
                        title="Próximo mês"
                    >
                        <ChevronRight size={15} />
                    </button>
                </div>

                {!isCurrentMonth && (
                    <button
                        onClick={() => setCurrentMonth(todayMonth)}
                        className="hidden md:inline-flex px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-primary/10 text-primary hover:bg-primary/20 border border-primary/20 transition-colors cursor-pointer"
                        title="Voltar para o mês atual"
                    >
                        Hoje
                    </button>
                )}

                {canViewTabType('system-alerts') && (
                    <button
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
