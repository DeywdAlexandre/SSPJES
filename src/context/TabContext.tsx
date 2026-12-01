import React, { createContext, useContext, useState, useCallback, ReactNode, useMemo } from 'react';
import type { Tab } from '../types';

interface TabContextType {
    tabs: Tab[];
    activeTabId: string | null;
    openTab: (tab: Omit<Tab, 'id'> & { id?: string }) => void;
    closeTab: (id: string) => void;
    closeOtherTabs: (id: string) => void;
    closeAllTabs: () => void;
    setActiveTab: (id: string | null) => void;
    updateTabTitle: (id: string, newTitle: string) => void;
    isTabDirty: (id: string) => boolean;
    setTabDirty: (id: string, isDirty: boolean) => void;
}

const TabContext = createContext<TabContextType | undefined>(undefined);

export const TabProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
    const [tabs, setTabs] = useState<Tab[]>([]);
    const [activeTabId, setActiveTabId] = useState<string | null>(null);
    const [dirtyTabs, setDirtyTabs] = useState<Set<string>>(new Set());

    const isTabDirty = useCallback((id: string) => dirtyTabs.has(id), [dirtyTabs]);

    const setTabDirty = useCallback((id: string, isDirty: boolean) => {
        setDirtyTabs(prev => {
            const newSet = new Set(prev);
            if (isDirty) {
                newSet.add(id);
            } else {
                newSet.delete(id);
            }
            // Se o estado não mudou, retorne o set anterior para evitar re-render desnecessário
            if (newSet.size === prev.size && Array.from(newSet).every(item => prev.has(item))) {
                return prev;
            }
            return newSet;
        });
    }, []);

    const openTab = useCallback((newTab: Omit<Tab, 'id'> & { id?: string }) => {
        const id = newTab.id || `${newTab.type}-${Date.now()}`;

        setTabs(prevTabs => {
            const existingTab = prevTabs.find(t => t.id === id);
            if (existingTab) {
                if (newTab.data && JSON.stringify(newTab.data) !== JSON.stringify(existingTab.data)) {
                    return prevTabs.map(t => t.id === id ? { ...t, ...newTab, id } : t);
                }
                return prevTabs;
            }
            return [...prevTabs, { ...newTab, id }];
        });

        setActiveTabId(id);
    }, []);

    const closeTab = useCallback((id: string) => {
        setTabs(prevTabs => {
            const newTabs = prevTabs.filter(t => t.id !== id);
            if (id === activeTabId) {
                if (newTabs.length > 0) {
                    const closedIndex = prevTabs.findIndex(t => t.id === id);
                    const newActiveIndex = Math.min(closedIndex, newTabs.length - 1);
                    setActiveTabId(newTabs[newActiveIndex].id);
                } else {
                    setActiveTabId(null);
                }
            }
            return newTabs;
        });
        // Limpa o estado 'dirty' da aba fechada
        setTabDirty(id, false);
    }, [activeTabId, setTabDirty]);

    const closeOtherTabs = useCallback((id: string) => {
        setTabs(prevTabs => {
            const newDirtyTabs = new Set<string>();
            if (dirtyTabs.has(id)) {
                newDirtyTabs.add(id);
            }
            setDirtyTabs(newDirtyTabs);
            return prevTabs.filter(t => t.id === id);
        });
        setActiveTabId(id);
    }, [dirtyTabs]);

    const closeAllTabs = useCallback(() => {
        setTabs([]);
        setActiveTabId(null);
        setDirtyTabs(new Set());
    }, []);

    const setActiveTab = useCallback((id: string | null) => {
        setActiveTabId(id);
    }, []);

    const updateTabTitle = useCallback((id: string, newTitle: string) => {
        setTabs(prev => prev.map(t => t.id === id ? { ...t, title: newTitle } : t));
    }, []);

    // Memoize o valor do contexto para evitar re-renders desnecessários nos consumidores
    const value = useMemo(() => ({
        tabs,
        activeTabId,
        openTab,
        closeTab,
        closeOtherTabs,
        closeAllTabs,
        setActiveTab,
        updateTabTitle,
        isTabDirty,
        setTabDirty,
    }), [tabs, activeTabId, openTab, closeTab, closeOtherTabs, closeAllTabs, setActiveTab, updateTabTitle, isTabDirty, setTabDirty]);

    return (
        <TabContext.Provider value={value}>
            {children}
        </TabContext.Provider>
    );
};

export const useTabs = () => {
    const context = useContext(TabContext);
    if (context === undefined) {
        throw new Error('useTabs must be used within a TabProvider');
    }
    return context;
};
