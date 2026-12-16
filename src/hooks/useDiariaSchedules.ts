import { useState, useEffect } from 'react';
import { diariaScheduleService } from '../services';

export const useDiariaSchedules = (currentMonth: string, enabled = true) => {
    const [diarias, setDiarias] = useState<Record<string, string>>({});
    const [loading, setLoading] = useState(enabled);

    const loadDiariaSchedules = async (retries = 3) => {
        if (!enabled) {
            setDiarias({});
            setLoading(false);
            return;
        }
        setLoading(true);
        try {
            const result = await diariaScheduleService.getByMonth(currentMonth);

            const map: Record<string, string> = {};
            result.forEach(d => {
                const day = parseInt(d.date_iso.split('-')[2]);
                map[`${d.personnel}-${day}`] = d.diaria_type;
            });
            setDiarias(map);
        } catch (err: any) {
            console.error("Erro ao carregar diárias:", err);
            const code = String(err?.code || '');
            const msg = String(err?.message || '');
            const isFatalQuotaOrAuth =
                code === 'resource-exhausted' ||
                code === 'permission-denied' ||
                /quota exceeded/i.test(msg);
            if (!isFatalQuotaOrAuth && retries > 0) {
                console.log(`Retrying diaria schedules load... (${retries} attempts left)`);
                setTimeout(() => loadDiariaSchedules(retries - 1), 1000);
            }
        } finally {
            setLoading(false);
        }
    };

    const handleUpdateDiaria = async (personnelId: any, day: number, typeId: string | null) => {
        try {
            const dateIso = `${currentMonth}-${String(day).padStart(2, '0')}`;
            await diariaScheduleService.updateOrCreate(personnelId as string, dateIso, typeId);

            setDiarias(prev => {
                const next = { ...prev };
                if (typeId === null) delete next[`${personnelId}-${day}`];
                else next[`${personnelId}-${day}`] = typeId;
                return next;
            });
        } catch (err) {
            console.error("Erro ao salvar diária:", err);
        }
    };

    const handleClearDiarias = async (diariaTypeIds?: string[]) => {
        try {
            await diariaScheduleService.clearMonth(currentMonth, diariaTypeIds);
            if (!diariaTypeIds) {
                setDiarias({});
            } else {
                const typeSet = new Set(diariaTypeIds.map(id => String(id || '').trim()).filter(Boolean));
                setDiarias(prev => {
                    const next: Record<string, string> = {};
                    Object.entries(prev).forEach(([k, val]) => {
                        if (!typeSet.has(String(val || '').trim())) {
                            next[k] = val;
                        }
                    });
                    return next;
                });
            }
            await loadDiariaSchedules();
        } catch (err) {
            console.error("❌ Erro ao limpar diárias:", err);
            throw err;
        }
    };

    useEffect(() => {
        loadDiariaSchedules();
    }, [currentMonth, enabled]);

    return {
        diarias,
        loading,
        loadDiariaSchedules,
        handleUpdateDiaria,
        handleClearDiarias
    };
};
