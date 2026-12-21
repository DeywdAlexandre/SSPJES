import { useState, useEffect } from 'react';
import { shiftTypeService } from '../services';
import { ShiftType } from '../types';

export const useShiftData = (activeTab: string, currentMonth: string, enabled = true) => {
    const [shiftTypes, setShiftTypes] = useState<ShiftType[]>([]);
    const [shiftTargets, setShiftTargets] = useState<Record<string, number>>({});
    const [showShiftModal, setShowShiftModal] = useState(false);
    const [editingShift, setEditingShift] = useState<ShiftType | null>(null);

    const loadShiftData = async () => {
        if (!enabled) {
            setShiftTypes([]);
            setShiftTargets({});
            return;
        }
        try {
            const types = await shiftTypeService.getAll(currentMonth);
            setShiftTypes(types);

            // TODO: implementar persistência de metas (shiftTargets) por dia no Firestore
            setShiftTargets({});
        } catch (err) {
            console.error("Erro ao carregar tipos de plantão:", err);
        }
    };

    const handleUpdateTarget = async (typeId: string, day: number, value: string) => {
        try {
            // TODO: implementar no PB
            const val = parseInt(value) || 0;
            setShiftTargets(prev => ({ ...prev, [`${typeId}-${day}`]: val }));
        } catch (err) {
            console.error("Erro ao salvar meta:", err);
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
            alert("Erro ao salvar regras: " + err);
        }
    };

    const handleDeleteShiftType = async (id: string) => {
        if (!await confirm("Deseja realmente excluir este tipo de plantão? Isso pode afetar as contagens existentes.")) return;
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
        shiftTargets,
        showShiftModal,
        setShowShiftModal,
        editingShift,
        setEditingShift,
        loadShiftData,
        handleUpdateTarget,
        handleAddShiftType,
        handleUpdateShiftType,
        handleUpdateShiftRules,
        handleDeleteShiftType
    };
};
