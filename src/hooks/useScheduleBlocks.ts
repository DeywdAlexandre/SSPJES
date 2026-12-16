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
            const key = `${personnelId}-${day}`;
            let previousBlock: ScheduleBlock | undefined;

            const optimistic: ScheduleBlock = {
                id: `${personnelId}_${dateIso}`,
                personnel_id: personnelId,
                date_iso: dateIso,
                reason,
                source,
                note,
            };

            setBlocks((prev) => {
                previousBlock = prev[key];
                return {
                    ...prev,
                    [key]: optimistic,
                };
            });

            try {
                const saved = await scheduleBlockService.setBlock(personnelId, dateIso, reason, source, note);
                setBlocks((prev) => ({
                    ...prev,
                    [key]: saved,
                }));
            } catch (err) {
                setBlocks((prev) => {
                    const next = { ...prev };
                    if (previousBlock === undefined) delete next[key];
                    else next[key] = previousBlock;
                    return next;
                });
                throw err;
            }
        },
        [currentMonth]
    );

    const removeBlock = useCallback(
        async (personnelId: string, day: number) => {
            const dateIso = `${currentMonth}-${String(day).padStart(2, '0')}`;
            const key = `${personnelId}-${day}`;
            let previousBlock: ScheduleBlock | undefined;

            setBlocks((prev) => {
                previousBlock = prev[key];
                if (!previousBlock) return prev;
                const next = { ...prev };
                delete next[key];
                return next;
            });

            try {
                await scheduleBlockService.removeBlock(personnelId, dateIso);
            } catch (err) {
                setBlocks((prev) => {
                    if (previousBlock === undefined) return prev;
                    return { ...prev, [key]: previousBlock };
                });
                throw err;
            }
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
