import { useState, useEffect, useCallback, useMemo } from 'react';
import { scheduleBlockService } from '../services';
import { ScheduleBlock, ScheduleBlockReason, ScheduleBlockSource } from '../types';

export const useScheduleBlocks = (currentMonth: string, enabled = true) => {
    const [blocks, setBlocks] = useState<Record<string, ScheduleBlock>>({});
    const [loading, setLoading] = useState(enabled);

    const loadBlocks = useCallback(async () => {
        if (!enabled) {
            setBlocks({});
            setLoading(false);
            return;
        }
        setLoading(true);
        try {
            const list = await scheduleBlockService.getByMonth(currentMonth);
            const map: Record<string, ScheduleBlock> = {};
            for (const b of list) {
                const day = parseInt(b.date_iso.split('-')[2], 10);
                if (!isNaN(day) && b.personnel_id) {
                    map[`${b.personnel_id}-${day}`] = b;
                }
            }
            setBlocks(map);
        } catch (err) {
            console.error('Erro ao carregar bloqueios da grade:', err);
        } finally {
            setLoading(false);
        }
    }, [currentMonth, enabled]);

    useEffect(() => {
        loadBlocks();
    }, [loadBlocks]);

    const setBlock = useCallback(
        async (
            personnelId: string,
            day: number,
            reason: ScheduleBlockReason = 'BLOQUEIO_MANUAL',
            note: string | null = null,
            source: ScheduleBlockSource = 'ADMIN'
        ) => {
            const dateIso = `${currentMonth}-${String(day).padStart(2, '0')}`;
            const saved = await scheduleBlockService.setBlock(personnelId, dateIso, reason, source, note);
            setBlocks((prev) => ({
                ...prev,
                [`${personnelId}-${day}`]: saved,
            }));
        },
        [currentMonth]
    );

    const removeBlock = useCallback(
        async (personnelId: string, day: number) => {
            const dateIso = `${currentMonth}-${String(day).padStart(2, '0')}`;
            await scheduleBlockService.removeBlock(personnelId, dateIso);
            setBlocks((prev) => {
                const next = { ...prev };
                delete next[`${personnelId}-${day}`];
                return next;
            });
        },
        [currentMonth]
    );

    const clearMonthBlocks = useCallback(async () => {
        await scheduleBlockService.clearMonth(currentMonth);
        setBlocks({});
    }, [currentMonth]);

    const blocksCount = useMemo(
        () => Object.values(blocks).filter((b) => b.reason !== 'PERMUTA_SAI').length,
        [blocks]
    );

    return {
        blocks,
        loading,
        blocksCount,
        loadBlocks,
        setBlock,
        removeBlock,
        clearMonthBlocks,
    };
};
