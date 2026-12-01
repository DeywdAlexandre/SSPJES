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
    Car
} from 'lucide-react';
import type { Tab, TabType } from '../types';
import { cn } from '../lib/utils';

const getIconForTabType = (type: TabType) => {
    switch (type) {
        case 'dashboard': return BarChart3;
        case 'system-alerts': return BarChart3;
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
                "group flex items-center gap-2 h-full px-4 border-r border-border cursor-pointer select-none transition-colors duration-150 flex-shrink-0",
                isActive
                    ? "bg-background text-white"
                    : "bg-sidebar text-secondary hover:bg-surface"
            )}
            title={tab.title}
        >
            <Icon size={14} />
            <span className="truncate text-sm font-medium">{tab.title}</span>
            <button
                onClick={onClose}
                className={cn(
                    "p-1 rounded-md transition-colors ml-2 relative",
                    isActive
                        ? "hover:bg-surface"
                        : "opacity-0 group-hover:opacity-100 text-secondary hover:text-white hover:bg-surface/50"
                )}
            >
                {isDirty && <div className="absolute top-1 right-1 w-2 h-2 bg-primary rounded-full"></div>}
                <X size={14} />
            </button>
        </div>
    );
};

const TabBar: React.FC = () => {
    const { tabs, activeTabId, setActiveTab, closeTab, isTabDirty } = useTabs();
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

    const scrollLeft = () => {
        if (scrollRef.current) {
            scrollRef.current.scrollBy({ left: -200, behavior: 'smooth' });
            setTimeout(checkScroll, 300);
        }
    };

    const scrollRight = () => {
        if (scrollRef.current) {
            scrollRef.current.scrollBy({ left: 200, behavior: 'smooth' });
            setTimeout(checkScroll, 300);
        }
    };

    if (tabs.length === 0) {
        return <div className="h-10 border-b border-border flex-shrink-0"></div>;
    }

    return (
        <div className="h-[45px] bg-sidebar border-b border-border flex-shrink-0 relative flex items-center">
            {/* Left scroll button */}
            {canScrollLeft && (
                <button
                    onClick={scrollLeft}
                    className="absolute left-0 z-10 h-full px-2 bg-gradient-to-r from-sidebar/95 to-transparent hover:from-surface/95 transition-colors"
                    title="Scroll para esquerda"
                >
                    <ChevronLeft size={16} className="text-secondary" />
                </button>
            )}

            <div
                ref={scrollRef}
                className="flex h-full overflow-x-auto overflow-y-hidden scrollbar-hide"
                style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
                onWheel={handleWheel}
                onScroll={checkScroll}
            >
                {tabs.map(tab => (
                    <div key={tab.id} ref={tab.id === activeTabId ? activeTabRef : null}>
                        <TabItem
                            tab={tab}
                            isActive={tab.id === activeTabId}
                            onClick={() => setActiveTab(tab.id)}
                            onClose={(e) => { e.stopPropagation(); closeTab(tab.id); }}
                            isDirty={isTabDirty(tab.id)}
                        />
                    </div>
                ))}
            </div>

            {/* Right scroll button */}
            {canScrollRight && (
                <button
                    onClick={scrollRight}
                    className="absolute right-0 z-10 h-full px-2 bg-gradient-to-l from-sidebar/95 to-transparent hover:from-surface/95 transition-colors"
                    title="Scroll para direita"
                >
                    <ChevronRight size={16} className="text-secondary" />
                </button>
            )}
        </div>
    );
};

export default TabBar;
