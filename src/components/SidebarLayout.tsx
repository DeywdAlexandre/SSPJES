import React, { useState } from 'react';
import { AppSidebar } from './layout/AppSidebar';
import { AppTopbar } from './layout/AppTopbar';
import TabBar from './TabBar';
import { useTabs } from '../context/TabContext';

interface SidebarLayoutProps {
    children: React.ReactNode;
    activeTab: string;
    currentMonth: string;
    setCurrentMonth: (month: string) => void;
    shiftTypes?: any[];
    schedules?: Record<string, string>;
    diariaData?: { diariaTypes: any[] };
    diariaSchedules?: { diarias: Record<string, string> };
    [key: string]: any;
}

export const SidebarLayout: React.FC<SidebarLayoutProps> = ({
    children,
    activeTab,
    currentMonth,
    setCurrentMonth,
    shiftTypes = [],
    schedules = {},
    diariaData = { diariaTypes: [] },
    diariaSchedules = { diarias: {} },
}) => {
    const [collapsed, setCollapsed] = useState(false);
    const [mobileOpen, setMobileOpen] = useState(false);
    const { tabs, activeTabId } = useTabs();

    const activeTabObj = tabs.find((t) => t.id === activeTabId);
    const currentViewType = activeTabObj?.type || activeTab;

    return (
        <div className="flex h-screen w-screen overflow-hidden bg-background text-text print-reset">
            <AppSidebar
                collapsed={collapsed}
                onToggleCollapse={() => setCollapsed((prev) => !prev)}
                mobileOpen={mobileOpen}
                onCloseMobile={() => setMobileOpen(false)}
                currentViewType={currentViewType}
                shiftTypes={shiftTypes}
                schedules={schedules}
                diariaData={diariaData}
                diariaSchedules={diariaSchedules}
            />

            <div className="flex-1 flex flex-col min-w-0 overflow-hidden print-reset">
                <AppTopbar
                    currentMonth={currentMonth}
                    setCurrentMonth={setCurrentMonth}
                    activeTab={activeTab}
                    onOpenMobileMenu={() => setMobileOpen(true)}
                />
                <TabBar />
                <main className="flex-1 overflow-auto p-4 md:p-6 print:p-0 print-reset">
                    {children}
                </main>
            </div>
        </div>
    );
};
