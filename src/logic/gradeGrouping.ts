import { Person, getRankWeight } from '../types';

export type GradeGroupTone = 'blue' | 'emerald' | 'slate' | 'violet';

export interface GradePersonnelGroup<T extends Person> {
    key: string;
    label: string;
    tone: GradeGroupTone;
    firstDutyDay: number | null;
    people: T[];
}

interface InternalGroupBucket<T extends Person> extends GradePersonnelGroup<T> {
    order: number;
}

function compareBySeniority(a: Person, b: Person): number {
    const weightA = getRankWeight(a.rank);
    const weightB = getRankWeight(b.rank);
    if (weightA !== weightB) return weightA - weightB;
    return (a.full_name || a.war_name || '').localeCompare(b.full_name || b.war_name || '');
}

/**
 * Agrupa e ordena voluntários na Grade PJES para facilitar a leitura visual:
 * 1. Expediente (EXP)
 * 2. Operacional agrupado pelo primeiro dia de serviço ordinário no mês (Dia 1, Dia 2, Dia 3...)
 * 3. Orgânicos sem escala ordinária no mês
 * 4. Efetivo externo de outras OMEs
 *
 * Dentro de cada grupo, mantém ordenação por antiguidade (CEL -> SD) e nome.
 */
export function groupGradePersonnel<T extends Person>(
    people: T[],
    ordinaryOfficeServices: Record<string, Record<number, { start: number; end: number }>>,
    ordinaryOperationalDays: Record<string, number[]>
): { groups: GradePersonnelGroup<T>[]; flatPersonnel: T[] } {
    const buckets = new Map<string, InternalGroupBucket<T>>();

    const getOrCreate = (
        key: string,
        order: number,
        label: string,
        tone: GradeGroupTone,
        firstDutyDay: number | null
    ): InternalGroupBucket<T> => {
        let bucket = buckets.get(key);
        if (!bucket) {
            bucket = { key, order, label, tone, firstDutyDay, people: [] };
            buckets.set(key, bucket);
        }
        return bucket;
    };

    for (const person of people) {
        if (person.is_external) {
            getOrCreate(
                'EXTERNAL',
                400,
                'Efetivo Externo (Outras OMEs)',
                'violet',
                null
            ).people.push(person);
            continue;
        }

        if (Object.keys(ordinaryOfficeServices[person.id] || {}).length > 0) {
            getOrCreate('EXP', 0, 'Expediente (EXP)', 'blue', null).people.push(person);
            continue;
        }

        const validDays = (ordinaryOperationalDays[person.id] || []).filter(
            (d) => Number.isInteger(d) && d >= 1 && d <= 31
        );
        if (validDays.length > 0) {
            const firstDay = Math.min(...validDays);
            getOrCreate(
                `OPER_DAY_${firstDay}`,
                100 + firstDay,
                `Operacional — Dia ${firstDay}`,
                'emerald',
                firstDay
            ).people.push(person);
            continue;
        }

        getOrCreate(
            'NO_ROSTER',
            300,
            'Sem Escala Ordinária no Mês',
            'slate',
            null
        ).people.push(person);
    }

    const groups: GradePersonnelGroup<T>[] = Array.from(buckets.values())
        .sort((a, b) => a.order - b.order)
        .map(({ order: _order, ...group }) => ({
            ...group,
            people: [...group.people].sort(compareBySeniority),
        }));

    const flatPersonnel = groups.flatMap((g) => g.people);
    return { groups, flatPersonnel };
}
