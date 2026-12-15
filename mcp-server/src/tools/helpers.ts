import { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { McpDataStore } from '../domain/firestoreData.js';
import { normalizeText } from '../domain/search.js';
import { DiariaType, Person, ShiftType } from '../types.js';

export function okJson(data: unknown): CallToolResult {
    return {
        content: [
            {
                type: 'text',
                text: JSON.stringify(data, null, 2),
            },
        ],
    };
}

export function errResult(message: string, details?: unknown): CallToolResult {
    return {
        isError: true,
        content: [
            {
                type: 'text',
                text: JSON.stringify(
                    details !== undefined ? { error: message, details } : { error: message },
                    null,
                    2
                ),
            },
        ],
    };
}

export function isValidDateIso(val: string): boolean {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(val)) return false;
    const [y, m, d] = val.split('-').map(Number);
    const probe = new Date(Date.UTC(y, m - 1, d));
    return (
        probe.getUTCFullYear() === y &&
        probe.getUTCMonth() === m - 1 &&
        probe.getUTCDate() === d
    );
}

export async function findPersonOrError(
    store: McpDataStore,
    personnelId: string
): Promise<{ person: Person } | { error: CallToolResult }> {
    const all = await store.getAllPersonnel(true);
    const person = all.find((p) => p.id === personnelId);
    if (!person) {
        return {
            error: errResult(
                `Policial com ID "${personnelId}" não encontrado no efetivo ativo (orgânico nem externo). Use buscar_policial antes para obter o personnel_id correto.`
            ),
        };
    }
    return { person };
}

export function resolveModality(
    input: string,
    category: 'PJES' | 'DIARIA',
    shiftTypes: ShiftType[],
    diariaTypes: DiariaType[]
): { mode: ShiftType | DiariaType; codeOrId: string } | { error: string; available: Array<{ id: string; abbreviation: string; name: string }> } {
    const clean = normalizeText(input);
    const list = category === 'PJES' ? shiftTypes : diariaTypes;

    const exactId = list.find((m) => m.id === input.trim());
    if (exactId) {
        return {
            mode: exactId,
            codeOrId: category === 'PJES' ? exactId.abbreviation : exactId.id,
        };
    }

    const byAbbr = list.find((m) => normalizeText(m.abbreviation) === clean);
    if (byAbbr) {
        return {
            mode: byAbbr,
            codeOrId: category === 'PJES' ? byAbbr.abbreviation : byAbbr.id,
        };
    }

    const byExactName = list.find((m) => normalizeText(m.name) === clean);
    if (byExactName) {
        return {
            mode: byExactName,
            codeOrId: category === 'PJES' ? byExactName.abbreviation : byExactName.id,
        };
    }

    const partial = list.filter((m) => normalizeText(m.name).includes(clean));
    if (partial.length === 1) {
        return {
            mode: partial[0],
            codeOrId: category === 'PJES' ? partial[0].abbreviation : partial[0].id,
        };
    }

    return {
        error: `Modalidade "${input}" não encontrada em ${category}.`,
        available: list.map((m) => ({
            id: m.id,
            abbreviation: m.abbreviation,
            name: m.name,
        })),
    };
}
