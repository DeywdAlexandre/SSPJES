import { useCallback, useEffect, useState } from 'react';
import { externalPersonnelService } from '../services';
import { Person, getRankWeight } from '../types';
import { confirmDialog } from '../lib/feedback';

const sortPersonnelList = (list: Person[]): Person[] => {
    return [...list].sort((a, b) => {
        const wDiff = getRankWeight(a.rank) - getRankWeight(b.rank);
        if (wDiff !== 0) return wDiff;
        return (a.full_name || a.war_name || '').localeCompare(
            b.full_name || b.war_name || '',
            'pt-BR'
        );
    });
};

const digitsOnly = (val: string) => (val || '').replace(/\D/g, '');

export const useExternalPersonnel = (
    enabled = true,
    organicPersonnel: Person[] = []
) => {
    const [externalPersonnel, setExternalPersonnel] = useState<Person[]>([]);
    const [loading, setLoading] = useState(enabled);

    const loadExternalPersonnel = useCallback(async () => {
        if (!enabled) {
            setExternalPersonnel([]);
            setLoading(false);
            return;
        }
        setLoading(true);
        try {
            const list = await externalPersonnelService.getAll(false);
            setExternalPersonnel(sortPersonnelList(list));
        } catch (err) {
            console.error('Erro ao carregar efetivo externo:', err);
        } finally {
            setLoading(false);
        }
    }, [enabled]);

    useEffect(() => {
        loadExternalPersonnel();
    }, [loadExternalPersonnel]);

    const validateUniqueMatricula = (rawMatricula: string, ignoreExternalId?: string) => {
        const clean = rawMatricula.trim().toLowerCase();
        const digits = digitsOnly(rawMatricula);

        const extDup = externalPersonnel.find(
            (p) =>
                p.id !== ignoreExternalId &&
                (p.id_number.trim().toLowerCase() === clean ||
                    (digits.length >= 5 && digitsOnly(p.id_number) === digits))
        );
        if (extDup) {
            throw new Error(
                `Já existe um policial externo com a matrícula ${rawMatricula} (${extDup.rank} ${extDup.war_name} - ${extDup.origin_ome || 'Externa'}).`
            );
        }

        const orgDup = organicPersonnel.find(
            (p) =>
                p.id_number.trim().toLowerCase() === clean ||
                (digits.length >= 5 && digitsOnly(p.id_number) === digits)
        );
        if (orgDup) {
            throw new Error(
                `A matrícula ${rawMatricula} já pertence ao efetivo da 9ª CIPM (${orgDup.rank} ${orgDup.war_name}).`
            );
        }
    };

    const handleAddExternalPerson = async (data: Partial<Person>) => {
        const cleanIdNumber = (data.id_number || '').trim();
        if (!cleanIdNumber) throw new Error('Informe a matrícula do policial externo.');
        if (!(data.war_name || '').trim()) throw new Error('Informe o nome de guerra.');
        if (!(data.origin_ome || '').trim()) throw new Error('Informe a OME de origem.');

        validateUniqueMatricula(cleanIdNumber);
        await externalPersonnelService.create(data);
        await loadExternalPersonnel();
    };

    const handleSaveExternalPerson = async (id: string, data: Partial<Person>) => {
        const cleanIdNumber = (data.id_number || '').trim();
        if (!cleanIdNumber) throw new Error('Informe a matrícula do policial externo.');
        if (!(data.war_name || '').trim()) throw new Error('Informe o nome de guerra.');
        if (!(data.origin_ome || '').trim()) throw new Error('Informe a OME de origem.');

        validateUniqueMatricula(cleanIdNumber, id);
        await externalPersonnelService.update(id, data);
        await loadExternalPersonnel();
    };

    const handleDeleteExternalPerson = async (person: Person) => {
        const ok = await confirmDialog({
            title: 'Remover Efetivo Externo',
            message: `Remover ${person.rank} ${person.war_name} (${person.origin_ome || 'OME externa'}) do Efetivo Externo?\n\nNota: históricos de escalas antigas continuam preservados.`,
            confirmLabel: 'Remover',
            variant: 'danger',
        });
        if (!ok) return;
        await externalPersonnelService.update(person.id, { is_active: false });
        await loadExternalPersonnel();
    };

    return {
        externalPersonnel,
        loading,
        loadExternalPersonnel,
        handleAddExternalPerson,
        handleSaveExternalPerson,
        handleDeleteExternalPerson,
    };
};
