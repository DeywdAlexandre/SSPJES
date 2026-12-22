import { useState, useEffect } from 'react';
import { diariaTypeService } from '../services';
import { DiariaType } from '../types';
import { confirmDialog, toast } from '../lib/feedback';

export const useDiariaData = (currentMonth: string, enabled = true) => {
    const [diariaTypes, setDiariaTypes] = useState<DiariaType[]>([]);
    const [loading, setLoading] = useState(enabled);

    const loadDiariaTypes = async () => {
        if (!enabled) {
            setDiariaTypes([]);
            setLoading(false);
            return;
        }
        setLoading(true);
        try {
            const result = await diariaTypeService.getAll(currentMonth);
            setDiariaTypes(result);
        } catch (err) {
            console.error("Erro ao carregar tipos de diárias:", err);
        } finally {
            setLoading(false);
        }
    };

    const handleAddDiariaType = async (name: string, abbreviation: string, color: string, start: string = '00:00', end: string = '23:59') => {
        try {
            await diariaTypeService.create({
                month_iso: currentMonth,
                name,
                abbreviation: abbreviation.toUpperCase(),
                color,
                start_time: start,
                end_time: end
            });
            await loadDiariaTypes();
        } catch (err) {
            console.error("Erro ao adicionar tipo de diária:", err);
            throw err;
        }
    };

    const handleUpdateDiariaType = async (id: string, name: string, abbreviation: string, color: string, start: string = '00:00', end: string = '23:59') => {
        try {
            await diariaTypeService.update(id, {
                name,
                abbreviation: abbreviation.toUpperCase(),
                color,
                start_time: start,
                end_time: end
            });
            await loadDiariaTypes();
        } catch (err) {
            console.error("Erro ao atualizar tipo de diária:", err);
            throw err;
        }
    };

    const handleDeleteDiariaType = async (id: string) => {
        const confirmed = await confirmDialog({
            title: 'Excluir Tipo de Diária',
            message: 'Excluir este tipo de diária permanentemente?',
            confirmLabel: 'Excluir',
            variant: 'danger',
        });
        if (!confirmed) return;
        try {
            await diariaTypeService.delete(id);
            await loadDiariaTypes();
        } catch (err) {
            console.error("Erro ao deletar tipo de diária:", err);
            toast.error("Não foi possível excluir. Talvez existam diárias lançadas com este tipo.");
        }
    };

    const handleUpdateDiariaRules = async (id: string, updates: Partial<DiariaType>) => {
        try {
            await diariaTypeService.update(id, updates);
            await loadDiariaTypes();
        } catch (err) {
            console.error("Erro ao atualizar regras de diária:", err);
            throw err;
        }
    };

    useEffect(() => {
        loadDiariaTypes();
    }, [currentMonth, enabled]);

    return {
        diariaTypes,
        loading,
        loadDiariaTypes,
        handleAddDiariaType,
        handleUpdateDiariaType,
        handleDeleteDiariaType,
        handleUpdateDiariaRules
    };
};
