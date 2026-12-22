import { useState, useEffect } from 'react';
import { shiftTypeService } from '../services';
import { ShiftType } from '../types';
import { confirmDialog, toast } from '../lib/feedback';

export const useShiftData = (activeTab: string, currentMonth: string, enabled = true) => {
    const [shiftTypes, setShiftTypes] = useState<ShiftType[]>([]);
    const [showShiftModal, setShowShiftModal] = useState(false);
    const [editingShift, setEditingShift] = useState<ShiftType | null>(null);

    const loadShiftData = async () => {
        if (!enabled) {
            setShiftTypes([]);
            return;
        }
        try {
            const types = await shiftTypeService.getAll(currentMonth);
            setShiftTypes(types);
        } catch (err) {
            console.error("Erro ao carregar tipos de plantão:", err);
        }
    };

    const handleAddShiftType = async (name: string, abbreviation: string, startTime: string, endTime: string) => {
        try {
            await shiftTypeService.create({
                month_iso: currentMonth,
                name: name.toUpperCase(),
                abbreviation: abbreviation.toUpperCase(),
                start_time: startTime,
                end_time: endTime
            });
            await loadShiftData();
            setShowShiftModal(false);
        } catch (err) {
            console.error("Erro ao adicionar tipo de plantão:", err);
        }
    };

    const handleUpdateShiftType = async (id: string, name: string, abbreviation: string, startTime: string, endTime: string) => {
        try {
            await shiftTypeService.update(id, {
                name: name.toUpperCase(),
                abbreviation: abbreviation.toUpperCase(),
                start_time: startTime,
                end_time: endTime
            });
            await loadShiftData();
            setEditingShift(null);
            setShowShiftModal(false);
        } catch (err) {
            console.error("Erro ao atualizar tipo de plantão:", err);
        }
    };

    const handleUpdateShiftRules = async (id: string, updates: Partial<ShiftType>) => {
        try {
            await shiftTypeService.update(id, updates);
            await loadShiftData();
        } catch (err) {
            console.error("Erro ao atualizar regras do plantão:", err);
            toast.error("Erro ao salvar regras: " + (err instanceof Error ? err.message : String(err)));
        }
    };

    const handleDeleteShiftType = async (id: string) => {
        const confirmed = await confirmDialog({
            title: 'Excluir Modalidade PJES',
            message: 'Deseja realmente excluir este tipo de plantão? Isso pode afetar as contagens existentes.',
            confirmLabel: 'Excluir',
            variant: 'danger',
        });
        if (!confirmed) return;
        try {
            await shiftTypeService.delete(id);
            await loadShiftData();
        } catch (err) {
            console.error("Erro ao excluir tipo de plantão:", err);
        }
    };

    useEffect(() => {
        loadShiftData();
    }, [currentMonth, enabled]);

    return {
        shiftTypes,
        showShiftModal,
        setShowShiftModal,
        editingShift,
        setEditingShift,
        loadShiftData,
        handleAddShiftType,
        handleUpdateShiftType,
        handleUpdateShiftRules,
        handleDeleteShiftType
    };
};
