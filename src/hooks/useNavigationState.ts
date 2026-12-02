import { useState } from 'react';
import { format } from 'date-fns';

export const useNavigationState = () => {
    const [activeTab, setActiveTab] = useState("dashboard");
    const [peculioFilter, setPeculioFilter] = useState<'all' | 'volunteers'>('all');
    const [pjesSubTab, setPjesSubTab] = useState<string>('grade');
    const [p1SubTab, setP1SubTab] = useState<'dashboard' | 'peculio' | 'vacations' | 'absences' | 'scales'>('peculio');
    const [ssTransSubTab, setSSTransSubTab] = useState<string>('drivers');
    const [publicationsSubTab, setPublicationsSubTab] = useState<'scales' | 'bulletins' | 'settings'>('scales');
    const [reportsSubTab, setReportsSubTab] = useState<'general' | 'financial'>('general');
    const [scaleType, setScaleType] = useState<'OPERACIONAL' | 'EXPEDIENTE' | 'OFICIAIS'>('OPERACIONAL');
    const [currentMonth, setCurrentMonth] = useState(() => format(new Date(), 'yyyy-MM')); // YYYY-MM local

    const handleNavigate = (tab: string, subTab?: string) => {
        setActiveTab(tab);
        if (tab === 'personnel' && subTab) {
            if (subTab.startsWith('scales-')) {
                const type = subTab.split('-')[1].toUpperCase();
                setScaleType(type as any);
                setP1SubTab('scales');
            } else {
                setP1SubTab(subTab as any);
            }
        }
        if (tab === 'pjes' && subTab) {
            setPjesSubTab(subTab as any);
        }
        if (tab === 'ss-trans' && subTab) {
            setSSTransSubTab(subTab);
        }
        if (tab === 'publications' && subTab) {
            setPublicationsSubTab(subTab as any);
        }
        if (tab === 'reports' && subTab) {
            setReportsSubTab(subTab as any);
        }
    };

    return {
        activeTab,
        setActiveTab,
        peculioFilter,
        setPeculioFilter,
        pjesSubTab,
        setPjesSubTab,
        p1SubTab,
        setP1SubTab,
        ssTransSubTab,
        setSSTransSubTab,
        publicationsSubTab,
        setPublicationsSubTab,
        reportsSubTab,
        setReportsSubTab,
        scaleType,
        setScaleType,
        currentMonth,
        setCurrentMonth,
        handleNavigate
    };
};
