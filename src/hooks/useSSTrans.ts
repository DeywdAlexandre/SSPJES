import { useState, useCallback } from 'react';
import { personnelService } from '../services';

export function useSSTrans() {
    const [loading, setLoading] = useState(false);

    // Toggle Is Driver
    const toggleDriverStatus = useCallback(async (personId: string, currentStatus: number) => {
        try {
            const newStatus = currentStatus === 1 ? false : true;
            await personnelService.update(personId, { is_driver: newStatus } as any);
            return true;
        } catch (error) {
            console.error("Erro ao alterar status de motorista:", error);
            alert("Erro ao atualizar status.");
            return false;
        }
    }, []);

    // Update CNH Details
    const updateDriverLicense = useCallback(async (
        personId: string,
        cnhNumber: string,
        cnhCategory: string,
        cnhValidity: string
    ) => {
        try {
            await personnelService.update(personId, {
                cnh_number: cnhNumber,
                cnh_category: cnhCategory,
                cnh_validity: cnhValidity
            } as any);
            return true;
        } catch (error) {
            console.error("Erro ao atualizar CNH:", error);
            alert("Erro ao salvar dados da CNH.");
            return false;
        }
    }, []);

    return {
        loading,
        toggleDriverStatus,
        updateDriverLicense
    };
}
