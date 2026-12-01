import { useState, useEffect, useMemo } from 'react';
import { personnelService } from '../services';
import { Person, getRankWeight } from '../types';

export const usePersonnel = () => {
    const [personnel, setPersonnel] = useState<Person[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState("");

    const loadPersonnel = async () => {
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
            alert("Erro ao salvar alteração: " + err);
        }
    };

    const handleAddPerson = async () => {
        setLoading(true);
        try {
            const tempIdNumber = `NOVO-${Date.now()}`;
            await personnelService.create({
                id_number: tempIdNumber,
                rank: 'SD',
                war_name: 'NOVO POLICIAL',
                full_name: '',
                role: '',
                current_status: 'ATIVO'
            });
            await loadPersonnel();
            alert('✅ Policial criado com sucesso!\n\nEdite os dados diretamente na tabela abaixo.');
        } catch (err) {
            console.error("Erro ao adicionar policial:", err);
            alert("❌ Erro ao adicionar policial: " + err);
        } finally {
            setLoading(false);
        }
    };

    const handleDeletePerson = async (id: string) => {
        if (!await confirm('Tem certeza que deseja excluir este policial?\n\nAtenção: Isso também removerá todas as escalas e registros relacionados.')) return;

        try {
            await personnelService.delete(id);
            await loadPersonnel();
            alert('✅ Policial movido para a lixeira com sucesso!');
        } catch (err: any) {
            console.error("Erro ao excluir policial:", err);
            alert('❌ Erro ao excluir policial: ' + (err?.message || err));
        }
    };

    useEffect(() => {
        loadPersonnel();
    }, []);

    return {
        personnel,
        loading,
        searchTerm,
        setSearchTerm,
        filteredPersonnel,
        loadPersonnel,
        handleUpdatePerson,
        handleAddPerson,
        handleDeletePerson
    };
};
