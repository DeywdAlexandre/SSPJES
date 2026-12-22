import { MonthlyRoster, Person, ServiceBlock, getRankWeight } from '../types';
import { GradeColorSlot, getGtDayColorSlot } from './gradeDisplayConfig';

export type GradeGroupCategory = GradeColorSlot;

export interface GradePersonnelGroup<T extends Person> {
    key: string;
    label: string;
    colorSlot: GradeColorSlot;
    firstDutyDay: number | null;
    people: T[];
}

interface InternalGroupBucket<T extends Person> extends GradePersonnelGroup<T> {
    order: number;
}

interface IndexedServiceRef {
    type: ServiceBlock['type'];
    normalizedTitle: string;
}

type SpecializedCategory =
    | 'GRADUADO_OPERACOES'
    | 'MOTORISTA_CMT_SUBCMT'
    | 'MALHAS_DA_LEI'
    | 'GATI';

type RoleFallbackCategory = SpecializedCategory | 'EXPEDIENTE';

const CATEGORY_META: Record<
    Exclude<GradeColorSlot, 'GT_DIA_1' | 'GT_DIA_2' | 'GT_DIA_3' | 'GT_DIA_4'>,
    { order: number; label: string; colorSlot: GradeColorSlot }
> = {
    EXPEDIENTE: { order: 10, label: 'Expediente', colorSlot: 'EXPEDIENTE' },
    GRADUADO_OPERACOES: {
        order: 20,
        label: 'Graduados de Operações',
        colorSlot: 'GRADUADO_OPERACOES',
    },
    MOTORISTA_CMT_SUBCMT: {
        order: 30,
        label: 'Motoristas, Comando e Subcomando',
        colorSlot: 'MOTORISTA_CMT_SUBCMT',
    },
    MALHAS_DA_LEI: { order: 40, label: 'Malhas da Lei', colorSlot: 'MALHAS_DA_LEI' },
    GATI: { order: 50, label: 'GATI', colorSlot: 'GATI' },
    NO_ROSTER: { order: 300, label: 'Sem Escala Ordinária no Mês', colorSlot: 'NO_ROSTER' },
    EXTERNAL: { order: 400, label: 'Efetivo Externo (Outras OMEs)', colorSlot: 'EXTERNAL' },
};

const GRADUADO_OP_RE =
    /\bGRADUAD[OA]S?\b.*\bOPERAC|\bGRAD\.?\s*(DE\s+)?OPERAC|\bGRAD\.?\s*OP\b/;
const MOTORISTA_CMT_SUBCMT_RE = /\bSUBCOMAND|\bSUB[\s.-]*CMT\b|\bMOTORISTAS?\b/;
const MOT_WITH_CMD_RE = /\bMOT\.?\b/;
const CMD_TOKEN_RE = /\b(COMAND|CMT|SUBCMT|SUBCOMAND)\b/;
const COMANDO_RE = /\bCOMANDO\b/;
const NOT_COMANDO_UNIT_RE = /\b(GT|GATI|MALHAS?)\b/;
const LEADING_CMT_RE = /^\s*CMT\b/;
const MALHAS_DA_LEI_RE = /\bMALHAS?\s*(DA\s+)?LEI\b|\bMALHAS\b/;
const GATI_RE = /\bG\.?A\.?T\.?I\.?\b/;
const GT_BLOCK_RE = /\bG\.?T\.?\b|\bGUARNIC[AO]O?\s+TATIC/;
const EXPEDIENTE_ROLE_RE = /\bEXPEDIENTE\b|\bADMINISTRATIV|\bP[1-4]\b|\bS[1-4]\b/;

function normalizeText(value: string | null | undefined): string {
    return (value || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toUpperCase()
        .replace(/\s+/g, ' ')
        .trim();
}

function compareBySeniority(a: Person, b: Person): number {
    const weightA = getRankWeight(a.rank);
    const weightB = getRankWeight(b.rank);
    if (weightA !== weightB) return weightA - weightB;
    return (a.full_name || a.war_name || '').localeCompare(b.full_name || b.war_name || '');
}

export function sortPersonnelBySeniority<T extends Person>(people: T[]): T[] {
    return [...people].sort(compareBySeniority);
}

function matchSpecializedRosterTitle(normalizedTitle: string): SpecializedCategory | null {
    if (!normalizedTitle) return null;
    if (GRADUADO_OP_RE.test(normalizedTitle)) return 'GRADUADO_OPERACOES';
    if (
        MOTORISTA_CMT_SUBCMT_RE.test(normalizedTitle) ||
        (MOT_WITH_CMD_RE.test(normalizedTitle) && CMD_TOKEN_RE.test(normalizedTitle)) ||
        (COMANDO_RE.test(normalizedTitle) && !NOT_COMANDO_UNIT_RE.test(normalizedTitle)) ||
        LEADING_CMT_RE.test(normalizedTitle)
    ) {
        return 'MOTORISTA_CMT_SUBCMT';
    }
    if (MALHAS_DA_LEI_RE.test(normalizedTitle)) return 'MALHAS_DA_LEI';
    if (GATI_RE.test(normalizedTitle)) return 'GATI';
    return null;
}

/**
 * Fallback restrito baseado na função cadastrada do policial (person.role).
 * Não casa "MOTORISTA" isolado para evitar puxar motoristas de GT para o grupo
 * de Motoristas, Comando e Subcomando.
 */
function matchRoleFallback(role: string | null | undefined): RoleFallbackCategory | null {
    const normalized = normalizeText(role);
    if (!normalized) return null;
    if (GRADUADO_OP_RE.test(normalized)) return 'GRADUADO_OPERACOES';
    if (
        /\bSUBCOMAND|\bSUB[\s.-]*CMT\b/.test(normalized) ||
        (MOT_WITH_CMD_RE.test(normalized) && CMD_TOKEN_RE.test(normalized)) ||
        (/\bMOTORISTAS?\b/.test(normalized) && CMD_TOKEN_RE.test(normalized)) ||
        (COMANDO_RE.test(normalized) && !NOT_COMANDO_UNIT_RE.test(normalized)) ||
        LEADING_CMT_RE.test(normalized)
    ) {
        return 'MOTORISTA_CMT_SUBCMT';
    }
    if (MALHAS_DA_LEI_RE.test(normalized)) return 'MALHAS_DA_LEI';
    if (GATI_RE.test(normalized)) return 'GATI';
    if (EXPEDIENTE_ROLE_RE.test(normalized)) return 'EXPEDIENTE';
    return null;
}

function indexRosterByPerson(activeRoster?: MonthlyRoster | null): Map<string, IndexedServiceRef[]> {
    const map = new Map<string, IndexedServiceRef[]>();
    if (!activeRoster?.services?.length) return map;

    for (const service of activeRoster.services) {
        const ref: IndexedServiceRef = {
            type: service.type,
            normalizedTitle: normalizeText(service.title),
        };
        for (const line of service.roster_lines || []) {
            for (const assignment of line.assignments || []) {
                const pid = assignment.personnel_id;
                if (!pid) continue;
                let list = map.get(pid);
                if (!list) {
                    list = [];
                    map.set(pid, list);
                }
                list.push(ref);
            }
        }
    }

    return map;
}

const SPECIALIZED_PRIORITY: SpecializedCategory[] = [
    'GRADUADO_OPERACOES',
    'MOTORISTA_CMT_SUBCMT',
    'MALHAS_DA_LEI',
    'GATI',
];

function resolveRosterSpecializedCategory(services: IndexedServiceRef[]): SpecializedCategory | null {
    if (!services.length) return null;
    const found = new Set<SpecializedCategory>();
    for (const s of services) {
        const cat = matchSpecializedRosterTitle(s.normalizedTitle);
        if (cat) found.add(cat);
    }
    for (const cat of SPECIALIZED_PRIORITY) {
        if (found.has(cat)) return cat;
    }
    return null;
}

/**
 * Agrupa e ordena voluntários na Grade PJES conforme a hierarquia operacional:
 * 1. Expediente
 * 2. Graduados de Operações
 * 3. Motoristas, Comando e Subcomando
 * 4. Malhas da Lei
 * 5. GATI
 * 6. GTs por primeiro dia de serviço ordinário no mês (Dia 1, Dia 2, Dia 3...)
 * 7. Orgânicos sem escala ordinária no mês
 * 8. Efetivo externo de outras OMEs
 *
 * Dentro de cada grupo, mantém ordenação por antiguidade (CEL -> SD) e nome.
 */
export function groupGradePersonnel<T extends Person>(
    people: T[],
    ordinaryOfficeServices: Record<string, Record<number, { start: number; end: number }>>,
    ordinaryOperationalDays: Record<string, number[]>,
    activeRoster?: MonthlyRoster | null
): { groups: GradePersonnelGroup<T>[]; flatPersonnel: T[] } {
    const buckets = new Map<string, InternalGroupBucket<T>>();
    const rosterByPerson = indexRosterByPerson(activeRoster);

    const getOrCreate = (
        key: string,
        order: number,
        label: string,
        colorSlot: GradeColorSlot,
        firstDutyDay: number | null
    ): InternalGroupBucket<T> => {
        let bucket = buckets.get(key);
        if (!bucket) {
            bucket = { key, order, label, colorSlot, firstDutyDay, people: [] };
            buckets.set(key, bucket);
        }
        return bucket;
    };

    const pushToCategory = (
        category: Exclude<GradeColorSlot, 'GT_DIA_1' | 'GT_DIA_2' | 'GT_DIA_3' | 'GT_DIA_4'>,
        person: T
    ) => {
        const meta = CATEGORY_META[category];
        getOrCreate(category, meta.order, meta.label, meta.colorSlot, null).people.push(person);
    };

    for (const person of people) {
        if (person.is_external) {
            pushToCategory('EXTERNAL', person);
            continue;
        }

        const personServices = rosterByPerson.get(person.id) || [];
        const specializedFromRoster = resolveRosterSpecializedCategory(personServices);
        if (specializedFromRoster) {
            pushToCategory(specializedFromRoster, person);
            continue;
        }

        const hasOfficeServices = Object.keys(ordinaryOfficeServices[person.id] || {}).length > 0;
        const hasExpedienteBlock = personServices.some((s) => s.type === 'EXPEDIENTE');
        if (hasOfficeServices || hasExpedienteBlock) {
            pushToCategory('EXPEDIENTE', person);
            continue;
        }

        const validDays = (ordinaryOperationalDays[person.id] || []).filter(
            (d) => Number.isInteger(d) && d >= 1 && d <= 31
        );
        if (validDays.length > 0) {
            const isInGtBlock = personServices.some((s) => GT_BLOCK_RE.test(s.normalizedTitle));
            if (!isInGtBlock) {
                const fallback = matchRoleFallback(person.role);
                if (fallback) {
                    pushToCategory(fallback, person);
                    continue;
                }
            }

            const firstDay = Math.min(...validDays);
            getOrCreate(
                `GT_DAY_${firstDay}`,
                100 + firstDay,
                `GTs — Dia ${firstDay}`,
                getGtDayColorSlot(firstDay),
                firstDay
            ).people.push(person);
            continue;
        }

        const roleFallback = matchRoleFallback(person.role);
        if (roleFallback) {
            pushToCategory(roleFallback, person);
            continue;
        }

        pushToCategory('NO_ROSTER', person);
    }

    const groups: GradePersonnelGroup<T>[] = Array.from(buckets.values())
        .sort((a, b) => a.order - b.order)
        .map(({ order: _order, ...group }) => ({
            ...group,
            people: sortPersonnelBySeniority(group.people),
        }));

    const flatPersonnel = groups.flatMap((g) => g.people);
    return { groups, flatPersonnel };
}
