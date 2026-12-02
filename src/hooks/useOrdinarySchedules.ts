import { useState, useCallback, useEffect } from 'react';
import { rosterService } from '../services';
import { MonthlyRoster, ServiceBlock, RosterLine, RosterAssignment, RosterRole } from '../types';

export const useOrdinarySchedules = (currentMonthISO: string, enabled = true) => {
    const [activeRoster, setActiveRoster] = useState<MonthlyRoster | null>(null);
    const [loading, setLoading] = useState(false);
    const [isDirty, setIsDirty] = useState(false);

    const loadRoster = useCallback(async (iso: string = currentMonthISO) => {
        if (!enabled) {
            if (iso === currentMonthISO) setActiveRoster(null);
            setLoading(false);
            return null;
        }
        setLoading(true);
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

            if (iso === currentMonthISO) {
                setActiveRoster(roster.services.length > 0 ? roster : null);
            }
            return roster;
        } catch (err) {
            console.error("❌ Erro ao carregar escala:", err);
            return null;
        } finally {
            setLoading(false);
            setIsDirty(false);
        }
    }, [currentMonthISO, enabled]);

    useEffect(() => {
        loadRoster();
    }, [loadRoster]);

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

    const saveRoster = async (roster: MonthlyRoster) => {
        try {
            await rosterService.saveRoster(roster.id, roster.services);
            loadRoster();
            return true;
        } catch (err) {
            console.error("Erro ao salvar escala:", err);
            return false;
        }
    };

    return {
        activeRoster,
        setActiveRoster,
        loading,
        isDirty,
        setIsDirty,
        saveRoster,
        loadRoster,
        getPreviousMonthISO
    };
};
