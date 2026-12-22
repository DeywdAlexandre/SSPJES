import { useState, useCallback, useEffect, useRef } from 'react';
import { rosterService } from '../services';
import { MonthlyRoster, ServiceBlock, RosterLine, RosterRole } from '../types';

export type RosterSaveStatus = 'idle' | 'saving' | 'saved' | 'error';

const AUTO_SAVE_DEBOUNCE_MS = 600;

export const useOrdinarySchedules = (currentMonthISO: string, enabled = true) => {
    const [activeRoster, setActiveRoster] = useState<MonthlyRoster | null>(null);
    const [loading, setLoading] = useState(false);
    const [isDirty, setIsDirty] = useState(false);
    const [saveStatus, setSaveStatus] = useState<RosterSaveStatus>('idle');
    const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);

    const currentMonthRef = useRef(currentMonthISO);
    currentMonthRef.current = currentMonthISO;

    const pendingRosterRef = useRef<MonthlyRoster | null>(null);
    const pendingVersionRef = useRef(0);
    const savedVersionRef = useRef(0);
    const debounceTimerRef = useRef<number | null>(null);
    const inFlightPromiseRef = useRef<Promise<boolean> | null>(null);

    const clearDebounceTimer = useCallback(() => {
        if (debounceTimerRef.current !== null) {
            window.clearTimeout(debounceTimerRef.current);
            debounceTimerRef.current = null;
        }
    }, []);

    const runSerializedSave = useCallback((): Promise<boolean> => {
        if (inFlightPromiseRef.current) {
            return inFlightPromiseRef.current;
        }

        const runner = (async () => {
            let lastSuccess = true;

            while (
                pendingRosterRef.current &&
                pendingVersionRef.current > savedVersionRef.current
            ) {
                const snapshot = pendingRosterRef.current;
                const versionToSave = pendingVersionRef.current;
                const isCurrentMonth = snapshot.id === currentMonthRef.current;

                if (isCurrentMonth) {
                    setSaveStatus('saving');
                }

                try {
                    await rosterService.saveRoster(snapshot.id, snapshot.services);
                    savedVersionRef.current = Math.max(savedVersionRef.current, versionToSave);
                    lastSuccess = true;

                    if (
                        pendingVersionRef.current === savedVersionRef.current &&
                        snapshot.id === currentMonthRef.current
                    ) {
                        pendingRosterRef.current = null;
                        setIsDirty(false);
                        setSaveStatus('saved');
                        setLastSavedAt(new Date());
                    } else if (pendingVersionRef.current === savedVersionRef.current) {
                        pendingRosterRef.current = null;
                    }
                } catch (err) {
                    console.error('Erro ao salvar escala:', err);
                    lastSuccess = false;
                    if (snapshot.id === currentMonthRef.current) {
                        setSaveStatus('error');
                    }
                    break;
                }
            }

            return lastSuccess;
        })().finally(() => {
            inFlightPromiseRef.current = null;
        });

        inFlightPromiseRef.current = runner;
        return runner;
    }, []);

    const loadRoster = useCallback(async (iso: string = currentMonthISO) => {
        const isCurrent = iso === currentMonthISO;

        if (!enabled) {
            if (isCurrent) {
                setActiveRoster(null);
                setLoading(false);
                setIsDirty(false);
                setSaveStatus('idle');
                setLastSavedAt(null);
            }
            return null;
        }

        if (isCurrent) {
            setLoading(true);
        }

        try {
            const blocks = await rosterService.getByMonth(iso);

            const roster: MonthlyRoster = {
                id: iso,
                services: []
            };

            for (const block of blocks) {
                const serviceBlock: ServiceBlock = {
                    id: block.id,
                    roster_id: block.roster_id,
                    type: block.type as any,
                    title: block.title,
                    shift_pattern: block.shift_pattern,
                    shift_time: block.shift_time,
                    sort_order: block.sort_order,
                    roster_lines: []
                };

                const lines = block.expand?.['p1_roster_lines_via_block'] || [];

                for (const line of lines) {
                    const rosterLine: RosterLine = {
                        id: line.id,
                        block_id: line.block,
                        days: line.days,
                        assignments: []
                    };

                    const assignments = line.expand?.['p1_roster_assignments_via_line'] || [];

                    rosterLine.assignments = assignments.map((a: any) => ({
                        id: a.id,
                        line_id: a.line,
                        personnel_id: a.personnel,
                        role: a.role as RosterRole,
                        sort_order: a.sort_order,
                        rank: a.expand?.personnel?.rank || '---',
                        matricula: a.expand?.personnel?.id_number || '---',
                        war_name: a.expand?.personnel?.war_name || '---'
                    }));

                    // Sort assignments by sort_order
                    rosterLine.assignments.sort((a, b) => a.sort_order - b.sort_order);

                    serviceBlock.roster_lines.push(rosterLine);
                }

                roster.services.push(serviceBlock);
            }

            if (isCurrent && iso === currentMonthRef.current) {
                setActiveRoster(roster.services.length > 0 ? roster : null);
                setIsDirty(false);
                setSaveStatus('idle');
                setLastSavedAt(null);
            }
            return roster;
        } catch (err) {
            console.error("❌ Erro ao carregar escala:", err);
            return null;
        } finally {
            if (isCurrent && iso === currentMonthRef.current) {
                setLoading(false);
            }
        }
    }, [currentMonthISO, enabled]);

    // Troca de mês segura: salva alterações pendentes do mês anterior antes de carregar o novo mês
    useEffect(() => {
        if (
            pendingRosterRef.current &&
            pendingVersionRef.current > savedVersionRef.current &&
            pendingRosterRef.current.id !== currentMonthISO
        ) {
            clearDebounceTimer();
            void runSerializedSave();
        }
        setSaveStatus('idle');
        setLastSavedAt(null);
        void loadRoster();
    }, [currentMonthISO, loadRoster, clearDebounceTimer, runSerializedSave]);

    // Auto-save com debounce de 600ms para alterações no mês atual
    useEffect(() => {
        if (!enabled || !isDirty || !activeRoster || activeRoster.id !== currentMonthISO) {
            return;
        }

        pendingRosterRef.current = activeRoster;
        pendingVersionRef.current += 1;

        clearDebounceTimer();
        debounceTimerRef.current = window.setTimeout(() => {
            debounceTimerRef.current = null;
            void runSerializedSave();
        }, AUTO_SAVE_DEBOUNCE_MS);
    }, [activeRoster, isDirty, currentMonthISO, enabled, clearDebounceTimer, runSerializedSave]);

    // Protege contra fechamento/recarregamento da aba enquanto houver alterações não salvas
    useEffect(() => {
        if (!isDirty && saveStatus !== 'saving') {
            return;
        }

        const handleBeforeUnload = (e: BeforeUnloadEvent) => {
            if (debounceTimerRef.current !== null) {
                clearDebounceTimer();
                void runSerializedSave();
            }
            e.preventDefault();
            e.returnValue = '';
        };

        window.addEventListener('beforeunload', handleBeforeUnload);
        return () => window.removeEventListener('beforeunload', handleBeforeUnload);
    }, [isDirty, saveStatus, clearDebounceTimer, runSerializedSave]);

    useEffect(() => {
        return () => {
            clearDebounceTimer();
        };
    }, [clearDebounceTimer]);

    const getPreviousMonthISO = (iso: string) => {
        const [year, month] = iso.split('-').map(Number);
        let prevMonth = month - 1;
        let prevYear = year;
        if (prevMonth === 0) {
            prevMonth = 12;
            prevYear -= 1;
        }
        return `${prevYear}-${prevMonth.toString().padStart(2, '0')}`;
    };

    const saveRoster = useCallback(async (roster: MonthlyRoster): Promise<boolean> => {
        clearDebounceTimer();
        pendingRosterRef.current = roster;
        const targetVersion = ++pendingVersionRef.current;

        if (inFlightPromiseRef.current) {
            await inFlightPromiseRef.current;
        }

        if (savedVersionRef.current < targetVersion) {
            return runSerializedSave();
        }

        return true;
    }, [clearDebounceTimer, runSerializedSave]);

    return {
        activeRoster,
        setActiveRoster,
        loading,
        isDirty,
        setIsDirty,
        saveStatus,
        lastSavedAt,
        saveRoster,
        loadRoster,
        getPreviousMonthISO
    };
};
