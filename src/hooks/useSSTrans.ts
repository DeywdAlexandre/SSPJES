import { useState, useCallback } from 'react';
import { Person } from '../types';
import { personnelService } from '../services';
import { toast } from '../lib/feedback';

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
            toast.error("Erro ao atualizar status.");
            return false;
        }
    }, []);

    // Update CNH, BI Designação & CCVE Details
    const updateDriverLicense = useCallback(async (
        personId: string,
        cnhNumber: string,
        cnhCategory: string,
        cnhValidity: string,
        driverBiDesignation?: string,
        ccveStatus?: string,
        ccveValidity?: string
    ) => {
        try {
            const patch: Partial<Person> = {
                cnh_number: cnhNumber,
                cnh_category: cnhCategory,
                cnh_validity: cnhValidity,
            };
            if (driverBiDesignation !== undefined) {
                patch.driver_bi_designation = driverBiDesignation;
            }
            if (ccveStatus !== undefined) {
                patch.ccve_status = ccveStatus as Person['ccve_status'];
            }
            if (ccveValidity !== undefined) {
                patch.ccve_validity = ccveValidity;
            }
            await personnelService.update(personId, patch);
            return true;
        } catch (error) {
            console.error("Erro ao atualizar CNH:", error);
            toast.error("Erro ao salvar dados da habilitação.");
            return false;
        }
    }, []);

    const bulkApplyDrivers = useCallback(
        async (updates: Array<{ personnelId: string; patch: Partial<Person> }>) => {
            if (updates.length === 0) return;
            setLoading(true);
            try {
                await personnelService.bulkUpsert(
                    updates.map((u) => ({
                        id: u.personnelId,
                        data: u.patch,
                        isNew: false,
                    }))
                );
            } finally {
                setLoading(false);
            }
        },
        []
    );

    return {
        loading,
        toggleDriverStatus,
        updateDriverLicense,
        bulkApplyDrivers,
    };
}
