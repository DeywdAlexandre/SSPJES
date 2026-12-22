import React, { useRef, useEffect, useState } from 'react';
import { useTabs } from '../context/TabContext';
import {
    Calendar,
    Coins,
    Users,
    Map,
    BarChart3,
    DollarSign,
    FileText,
    Settings,
    Truck,
    X,
    ChevronLeft,
    ChevronRight,
    File,
    List,
    Car,
    Bell,
} from 'lucide-react';
import type { Tab, TabType } from '../types';
import { cn } from '../lib/utils';

const getIconForTabType = (type: TabType) => {
    switch (type) {
        case 'dashboard': return BarChart3;
        case 'system-alerts': return Bell;
        case 'pjes-grade': return Calendar;
        case 'pjes-volunteers': return Users;
        case 'pjes-modalities': return Settings;
        case 'pjes-rules': return Settings;
        case 'pjes-compliance': return BarChart3;
        case 'pjes-report': return FileText;
        case 'diaria-report': return Coins;
        case 'p1-dashboard': return BarChart3;
        case 'p1-peculio': return Users;
        case 'p1-vacations': return Calendar;
        case 'p1-absences': return Users;
        case 'p1-roster': return List;
        case 'p1-public-scales': return Calendar;
        case 'boletim': return FileText;
        case 'report-settings': return Settings;
        case 'drivers': return Truck;
        case 'fleet': return Car;
        case 'force-map': return Map;
        case 'general-reports': return FileText;
        case 'financial': return DollarSign;
        case 'settings': return Settings;
        default: return File;
    }
};

interface TabItemProps {
    tab: Tab;
    isActive: boolean;
    onClick: () => void;
    onClose: (e: React.MouseEvent) => void;
    isDirty: boolean;
}

const TabItem: React.FC<TabItemProps> = ({ tab, isActive, onClick, onClose, isDirty }) => {
    const Icon = tab.icon ? File : getIconForTabType(tab.type);

    return (
        <div
            onClick={onClick}
            className={cn(
                'group flex items-center gap-2 h-8 px-3 rounded-lg cursor-pointer select-none transition-all duration-150 shrink-0 border',
                isActive
                    ? 'bg-primary/12 border-primary/30 text-primary font-semibold shadow-2xs'
                    : 'bg-transparent border-transparent text-secondary hover:text-foreground hover:bg-surface-hover'
            )}
            title={tab.title}
        >
            <Icon size={13} />
            <span className="truncate text-xs max-w-[160px]">{tab.title}</span>
            <button
                onClick={onClose}
                className={cn(
                    'p-0.5 rounded-md transition-colors relative cursor-pointer',
                    isActive
                        ? 'hover:bg-primary/20 text-primary'
                        : 'opacity-0 group-hover:opacity-100 text-secondary hover:text-foreground hover:bg-surface'
                )}
                aria-label={`Fechar aba ${tab.title}`}
            >
                {isDirty && <span className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 bg-primary rounded-full" />}
                <X size={12} />
            </button>
        </div>
    );
};

const TabBar: React.FC = () => {
    const { tabs, activeTabId, setActiveTab, closeTab, closeAllTabs, isTabDirty } = useTabs();
    const scrollRef = useRef<HTMLDivElement>(null);
    const activeTabRef = useRef<HTMLDivElement>(null);
    const [canScrollLeft, setCanScrollLeft] = useState(false);
    const [canScrollRight, setCanScrollRight] = useState(false);

    const checkScroll = () => {
        if (scrollRef.current) {
            const { scrollLeft, scrollWidth, clientWidth } = scrollRef.current;
            setCanScrollLeft(scrollLeft > 0);
            setCanScrollRight(scrollLeft < scrollWidth - clientWidth - 1);
        }
    };

    useEffect(() => {
        if (activeTabRef.current) {
            activeTabRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
        }
    }, [activeTabId]);

    useEffect(() => {
        checkScroll();
        const handleResize = () => checkScroll();
        window.addEventListener('resize', handleResize);
        return () => window.removeEventListener('resize', handleResize);
    }, [tabs]);

    const handleWheel = (e: React.WheelEvent) => {
        if (scrollRef.current) {
            scrollRef.current.scrollLeft += e.deltaY;
            checkScroll();
        }
    };

    // Discreta: só exibe a barra quando há mais de uma aba aberta
    if (tabs.length <= 1) {
        return null;
    }

    return (
        <div className="h-10 bg-sidebar/70 border-b border-border shrink-0 relative flex items-center justify-between px-3 gap-2 no-print">
            <div className="relative flex-1 flex items-center overflow-hidden">
                {canScrollLeft && (
                    <button
                        onClick={() => scrollRef.current?.scrollBy({ left: -180, behavior: 'smooth' })}
                        className="p-1 rounded-md text-secondary hover:text-foreground hover:bg-surface-hover mr-1 shrink-0"
                        title="Rolar para esquerda"
                    >
                        <ChevronLeft size={14} />
                    </button>
                )}

                <div
                    ref={scrollRef}
                    className="flex items-center gap-1.5 overflow-x-auto scrollbar-hide py-1"
                    style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
                    onWheel={handleWheel}
                    onScroll={checkScroll}
                >
                    {tabs.map((tab) => (
                        <div key={tab.id} ref={tab.id === activeTabId ? activeTabRef : null}>
                            <TabItem
                                tab={tab}
                                isActive={tab.id === activeTabId}
                                onClick={() => setActiveTab(tab.id)}
                                onClose={(e) => {
                                    e.stopPropagation();
                                    closeTab(tab.id);
                                }}
                                isDirty={isTabDirty(tab.id)}
                            />
                        </div>
                    ))}
                </div>

                {canScrollRight && (
                    <button
                        onClick={() => scrollRef.current?.scrollBy({ left: 180, behavior: 'smooth' })}
                        className="p-1 rounded-md text-secondary hover:text-foreground hover:bg-surface-hover ml-1 shrink-0"
                        title="Rolar para direita"
                    >
                        <ChevronRight size={14} />
                    </button>
                )}
            </div>

            <button
                onClick={closeAllTabs}
                className="text-[11px] font-medium text-secondary hover:text-foreground px-2 py-1 rounded-md hover:bg-surface-hover shrink-0 transition-colors cursor-pointer"
                title="Fechar todas as abas"
            >
                Limpar abas
            </button>
        </div>
    );
};

export default TabBar;
