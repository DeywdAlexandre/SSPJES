import { useState, useEffect } from 'react';
import { p1Service } from '../services';
import { P1Vacation, P1Absence } from '../types';
import { confirmDialog } from '../lib/feedback';

export const useP1Management = (
    canReadVacations = true,
    canReadAbsences = true,
    currentMonth?: string
) => {
    const [vacations, setVacations] = useState<P1Vacation[]>([]);
    const [absences, setAbsences] = useState<P1Absence[]>([]);

    const referenceYear =
        Number(String(currentMonth || '').slice(0, 4)) || new Date().getFullYear();
    const minYearWindow = referenceYear - 1;
    const activeAbsencesSinceIso = `${minYearWindow}-01-01`;

    const loadVacations = async () => {
        if (!canReadVacations) {
            setVacations([]);
            return;
        }
        try {
            const result = await p1Service.getVacations(minYearWindow);
            setVacations(result);
        } catch (err) {
            console.error("Erro ao carregar férias:", err);
        }
    };

    const loadAbsences = async () => {
        if (!canReadAbsences) {
            setAbsences([]);
            return;
        }
        try {
            const result = await p1Service.getAbsences(activeAbsencesSinceIso);
            setAbsences(result);
        } catch (err) {
            console.error("Erro ao carregar afastamentos:", err);
        }
    };

    const handleAddVacation = async (personnelId: any, month: number, year: number) => {
        try {
            await p1Service.addVacation(personnelId as string, month, year);
            await loadVacations();
        } catch (err) {
            console.error("Erro ao salvar férias:", err);
        }
    };

    const handleRemoveVacation = async (personnelId: any, month: number, year: number) => {
        try {
            await p1Service.removeVacation(personnelId as string, month, year);
            await loadVacations();
        } catch (err) {
            console.error("Erro ao remover férias:", err);
        }
    };

    const handleAddAbsence = async (
        personnelId: any,
        type: string,
        startDate: string,
        endDate: string | null,
        obs: string | null
    ) => {
        try {
            await p1Service.addAbsence(personnelId as string, type, startDate, endDate, obs);
            await loadAbsences();
        } catch (err) {
            console.error("Erro ao salvar afastamento:", err);
        }
    };

    const handleUpdateAbsence = async (
        id: any,
        personnelId: any,
        type: string,
        startDate: string,
        endDate: string | null,
        obs: string | null
    ) => {
        try {
            await p1Service.updateAbsence(id as string, personnelId as string, type, startDate, endDate, obs);
            await loadAbsences();
        } catch (err) {
            console.error("Erro ao atualizar afastamento:", err);
        }
    };

    const handleRemoveAbsence = async (id: any) => {
        const confirmed = await confirmDialog({
            title: 'Excluir Afastamento',
            message: 'Deseja realmente excluir este registro de afastamento?',
            confirmLabel: 'Excluir',
            variant: 'danger',
        });
        if (!confirmed) return;
        try {
            await p1Service.deleteAbsence(id as string);
            await loadAbsences();
        } catch (err) {
            console.error("Erro ao remover afastamento:", err);
        }
    };

    useEffect(() => {
        loadVacations();
    }, [canReadVacations, minYearWindow]);

    useEffect(() => {
        loadAbsences();
    }, [canReadAbsences, activeAbsencesSinceIso]);

    return {
        vacations,
        absences,
        handleAddVacation,
        handleRemoveVacation,
        handleAddAbsence,
        handleUpdateAbsence,
        handleRemoveAbsence,
        loadVacations,
        loadAbsences
    };
};
