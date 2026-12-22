import { useState, useEffect, useMemo } from 'react';
import { personnelService } from '../services';
import { Person, getRankWeight } from '../types';
import { confirmDialog, toast } from '../lib/feedback';

export const usePersonnel = (enabled = true) => {
    const [personnel, setPersonnel] = useState<Person[]>([]);
    const [loading, setLoading] = useState(enabled);
    const [searchTerm, setSearchTerm] = useState("");

    const loadPersonnel = async () => {
        if (!enabled) {
            setPersonnel([]);
            setLoading(false);
            return;
        }
        setLoading(true);
        try {
            const result = await personnelService.getAll();

            const sortedResult = [...result].sort((a, b) => {
                const weightA = getRankWeight(a.rank);
                const weightB = getRankWeight(b.rank);
                if (weightA !== weightB) return weightA - weightB;
                return (a.full_name || a.war_name || "").localeCompare(b.full_name || b.war_name || "");
            });

            setPersonnel(sortedResult);
        } catch (err) {
            console.error("Erro ao carregar efetivo:", err);
        } finally {
            setLoading(false);
        }
    };

    const filteredPersonnel = useMemo(() => {
        return personnel.filter(p => {
            const search = searchTerm.toLowerCase();
            return (
                (p.full_name?.toLowerCase() || "").includes(search) ||
                p.war_name.toLowerCase().includes(search) ||
                p.id_number.toLowerCase().includes(search) ||
                p.rank.toLowerCase().includes(search) ||
                (p.role?.toLowerCase() || "").includes(search)
            );
        });
    }, [personnel, searchTerm]);

    const handleUpdatePerson = async (id: string, field: string, value: any) => {
        try {
            const current = personnel.find(p => p.id === id);
            if (current && String((current as any)[field] ?? '') === String(value ?? '')) {
                return;
            }

            let finalValue: any = value;
            if (field === 'is_volunteer' || field === 'is_diaria_volunteer' || field === 'is_driver') {
                finalValue = value === '1' || value === 1 || value === true;
            } else if (field === 'quota_limit' || field === 'diaria_quota_limit') {
                finalValue = parseInt(value) || 0;
            }

            await personnelService.update(id, { [field]: finalValue });

            setPersonnel(prev => {
                const updatedPersonnel = prev.map(p => p.id === id ? { ...p, [field]: value } : p);
                if (field === 'rank' || field === 'full_name' || field === 'war_name') {
                    return [...updatedPersonnel].sort((a, b) => {
                        const weightA = getRankWeight(a.rank);
                        const weightB = getRankWeight(b.rank);
                        if (weightA !== weightB) return weightA - weightB;
                        return (a.full_name || a.war_name || "").localeCompare(b.full_name || b.war_name || "");
                    });
                }
                return updatedPersonnel;
            });
        } catch (err) {
            console.error("Erro ao atualizar policial:", err);
            toast.error("Erro ao salvar alteração: " + (err instanceof Error ? err.message : String(err)));
        }
    };

    const handleAddPerson = async (data: Partial<Person>) => {
        const cleanId = (data.id_number || '').trim();
        if (!cleanId) {
            throw new Error('Informe a matrícula do policial.');
        }

        const duplicate = personnel.find(
            (p) => p.id_number.trim().toLowerCase() === cleanId.toLowerCase()
        );
        if (duplicate) {
            throw new Error(`Já existe um policial cadastrado com a matrícula ${cleanId} (${duplicate.rank} ${duplicate.war_name}).`);
        }

        await personnelService.create({
            ...data,
            id_number: cleanId,
            rank: (data.rank || 'SD').trim(),
            war_name: (data.war_name || data.full_name || '').trim(),
            full_name: (data.full_name || '').trim(),
            role: (data.role || '').trim(),
            status_obs: (data.status_obs || '').trim(),
            is_driver: data.is_driver ? 1 : 0,
            current_status: data.current_status || 'ATIVO',
        });
        await loadPersonnel();
    };

    const handleSavePerson = async (id: string, data: Partial<Person>) => {
        const cleanId = (data.id_number || '').trim();
        if (!cleanId) {
            throw new Error('Informe a matrícula do policial.');
        }

        const duplicate = personnel.find(
            (p) => p.id !== id && p.id_number.trim().toLowerCase() === cleanId.toLowerCase()
        );
        if (duplicate) {
            throw new Error(`Já existe outro policial cadastrado com a matrícula ${cleanId} (${duplicate.rank} ${duplicate.war_name}).`);
        }

        await personnelService.update(id, {
            ...data,
            id_number: cleanId,
            rank: (data.rank || 'SD').trim(),
            war_name: (data.war_name || data.full_name || '').trim(),
            full_name: (data.full_name || '').trim(),
            role: (data.role || '').trim(),
            status_obs: (data.status_obs || '').trim(),
            is_driver: data.is_driver ? 1 : 0,
        });
        await loadPersonnel();
    };

    const handleDeletePerson = async (id: string) => {
        const confirmed = await confirmDialog({
            title: 'Excluir Policial',
            message: 'Tem certeza que deseja excluir este policial?\n\nAtenção: Isso também removerá todas as escalas e registros relacionados.',
            confirmLabel: 'Excluir',
            variant: 'danger',
        });
        if (!confirmed) return;

        try {
            await personnelService.delete(id);
            await loadPersonnel();
            toast.success('Policial movido para a lixeira com sucesso!');
        } catch (err: any) {
            console.error("Erro ao excluir policial:", err);
            toast.error('Erro ao excluir policial: ' + (err?.message || err));
        }
    };

    useEffect(() => {
        loadPersonnel();
    }, [enabled]);

    return {
        personnel,
        loading,
        searchTerm,
        setSearchTerm,
        filteredPersonnel,
        loadPersonnel,
        handleUpdatePerson,
        handleAddPerson,
        handleSavePerson,
        handleDeletePerson
    };
};
