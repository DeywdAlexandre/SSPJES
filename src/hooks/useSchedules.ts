import { useState, useEffect, useRef } from 'react';
import { scheduleService } from '../services';
import { ScheduleMap } from '../types';

export const useSchedules = (activeTab: string, currentMonth: string, enabled = true) => {
    const [schedules, setSchedules] = useState<ScheduleMap>({});
    const isMounted = useRef(true);

    useEffect(() => {
        isMounted.current = true;
        return () => { isMounted.current = false; };
    }, []);

    const loadSchedules = async (retries = 5) => {
        if (!enabled) {
            setSchedules({});
            return;
        }
        try {
            const result = await scheduleService.getByMonth(currentMonth);
            const scheduleMap: ScheduleMap = {};
            result.forEach((s) => {
                const dateOnly = s.date_iso.split(' ')[0];
                const day = parseInt(dateOnly.split('-')[2]);
                const key = `${s.personnel}-${day}`;
                scheduleMap[key] = s.shift_code;
            });
            setSchedules(scheduleMap);
        } catch (err: any) {
            console.error("❌ [useSchedules] Erro ao carregar escalas:", err);
            const code = String(err?.code || '');
            const msg = String(err?.message || '');
            const isFatalQuotaOrAuth =
                code === 'resource-exhausted' ||
                code === 'permission-denied' ||
                /quota exceeded/i.test(msg);
            if (!isFatalQuotaOrAuth && retries > 0 && isMounted.current) {
                console.log(`Retrying schedules load... (${retries} attempts left)`);
                setTimeout(() => loadSchedules(retries - 1), 2000);
            }
        }
    };

    const handleUpdateSchedule = async (personnelId: string, day: number, value: string) => {
        try {
            const dateIso = `${currentMonth}-${String(day).padStart(2, '0')}`;
            await scheduleService.updateOrCreate(personnelId, dateIso, value);
            if (!value) await new Promise(r => setTimeout(r, 50));
            setSchedules(prev => {
                const next = { ...prev };
                const key = `${personnelId}-${day}`;
                const clean = (value || '').trim().toUpperCase();
                if (!clean) delete next[key];
                else next[key] = clean;
                return next;
            });
        } catch (err) {
            console.error("Erro ao salvar escala:", err);
        }
    };

    // REMOVIDO: Este useEffect causava loops infinitos e corrompia os dados
    // porque tinha `schedules` como dependência, fazendo loadSchedules() toda vez que schedules mudava
    // useEffect(() => {
    //     const timer = setTimeout(() => {
    //         if (Object.keys(schedules).length === 0) {
    //             console.log("⚠️ [useSchedules] Schedules vazio após inicialização, tentando carregar novamente...");
    //             loadSchedules();
    //         }
    //     }, 1000);
    //     return () => clearTimeout(timer);
    // }, [schedules]);


    // Cleanup logic
    const handleClearMonth = async (shiftCodes?: string[]) => {
        try {
            await scheduleService.clearMonth(currentMonth, shiftCodes);
            if (!shiftCodes) {
                setSchedules({});
            } else {
                const codeSet = new Set(shiftCodes.map(c => (c || '').trim().toUpperCase()).filter(Boolean));
                setSchedules(prev => {
                    const next: ScheduleMap = {};
                    Object.entries(prev).forEach(([k, val]) => {
                        if (!codeSet.has((val || '').trim().toUpperCase())) {
                            next[k] = val;
                        }
                    });
                    return next;
                });
            }
            await loadSchedules();
        } catch (err) {
            console.error("❌ Erro ao limpar mês:", err);
            throw err;
        }
    };

    useEffect(() => {
        loadSchedules();
    }, [currentMonth, enabled]);

    return {
        schedules,
        loadSchedules,
        handleUpdateSchedule,
        handleClearMonth
    };
};
