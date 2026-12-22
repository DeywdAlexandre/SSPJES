import { personnelService } from '../services';
import { toast } from '../lib/feedback';

export interface PersonnelCSV {
    rank: string;
    idNumber: string;
    warName: string;
    fullName: string;
    role?: string;
    status?: string;
    obs?: string;
    hasExplicitWarName?: boolean;
}

const normalizeHeader = (value: string): string =>
    value
        .replace(/^\uFEFF/, '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toUpperCase()
        .replace(/\s+/g, ' ')
        .trim();

const detectDelimiter = (firstLine: string): string => {
    const semicolons = (firstLine.match(/;/g) || []).length;
    const commas = (firstLine.match(/,/g) || []).length;
    const tabs = (firstLine.match(/\t/g) || []).length;

    if (semicolons >= 2 || (semicolons > 0 && semicolons >= commas && semicolons >= tabs)) {
        return ';';
    }
    if (tabs > commas && tabs > 0) return '\t';
    if (commas > 0) return ',';
    return ';';
};

export const parseCsvLine = (line: string, delimiter: string): string[] => {
    const result: string[] = [];
    let current = '';
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
            if (inQuotes && line[i + 1] === '"') {
                current += '"';
                i++;
            } else {
                inQuotes = !inQuotes;
            }
        } else if (ch === delimiter && !inQuotes) {
            result.push(current.trim());
            current = '';
        } else {
            current += ch;
        }
    }
    result.push(current.trim());
    return result;
};

const HEADER_KEYWORDS = [
    'MATRICULA',
    'POSTO',
    'GRADUACAO',
    'NOME',
    'SITUACAO',
    'OBSERVACAO',
    'OBSERVACOES',
    'GUERRA',
    'FUNCAO',
    'STATUS',
];

const ID_HEADER_WORDS = new Set(['MATRICULA', 'MAT', 'REGISTRO', 'ID_NUMBER']);

const findColIndex = (headers: string[], candidates: string[], exclude?: (h: string) => boolean): number => {
    for (const candidate of candidates) {
        const idx = headers.findIndex((h) => {
            if (exclude && exclude(h)) return false;
            return h === candidate || h.includes(candidate);
        });
        if (idx !== -1) return idx;
    }
    return -1;
};

export const parsePersonnelCSV = (csvContent: string): { records: PersonnelCSV[]; ignored: number } => {
    const cleanContent = csvContent.replace(/^\uFEFF/, '');
    const rawLines = cleanContent.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (rawLines.length === 0) return { records: [], ignored: 0 };

    const delimiter = detectDelimiter(rawLines[0]);
    const firstParts = parseCsvLine(rawLines[0], delimiter);
    const normalizedFirst = firstParts.map(normalizeHeader);

    const headerScore = normalizedFirst.filter((cell) =>
        HEADER_KEYWORDS.some((kw) => cell.includes(kw))
    ).length;

    const hasHeader = headerScore >= 2;
    const records: PersonnelCSV[] = [];
    let ignored = 0;

    if (hasHeader) {
        const rankIdx = findColIndex(normalizedFirst, ['POSTO/GRADUACAO', 'POSTO', 'GRADUACAO', 'GRAD', 'RANK']);
        const idIdx = findColIndex(normalizedFirst, ['MATRICULA', 'ID_NUMBER', 'REGISTRO', 'MAT']);
        const warNameIdx = findColIndex(normalizedFirst, ['NOME DE GUERRA', 'GUERRA', 'WAR_NAME']);
        const fullNameIdx = findColIndex(
            normalizedFirst,
            ['NOME COMPLETO', 'NOME', 'POLICIAL', 'MILITAR', 'SERVIDOR'],
            (h) => h.includes('GUERRA')
        );
        const statusIdx = findColIndex(normalizedFirst, ['SITUACAO', 'STATUS']);
        const obsIdx = findColIndex(normalizedFirst, ['OBSERVACAO', 'OBSERVACOES', 'OBS', 'DETALHES']);
        const roleIdx = findColIndex(normalizedFirst, ['FUNCAO', 'CARGO', 'SETOR', 'LOTACAO', 'ROLE']);

        for (let i = 1; i < rawLines.length; i++) {
            const parts = parseCsvLine(rawLines[i], delimiter);
            const idNumber = idIdx !== -1 ? (parts[idIdx] || '').trim() : '';

            if (!idNumber || ID_HEADER_WORDS.has(normalizeHeader(idNumber))) {
                ignored++;
                continue;
            }

            const rank = rankIdx !== -1 ? (parts[rankIdx] || '').trim() : '';
            const fullName = fullNameIdx !== -1 ? (parts[fullNameIdx] || '').trim() : '';
            const warNameExplicit = warNameIdx !== -1 ? (parts[warNameIdx] || '').trim() : '';
            const warName = warNameExplicit || fullName;
            const status = statusIdx !== -1 ? (parts[statusIdx] || '').trim() || 'ATIVO' : 'ATIVO';
            const obs = obsIdx !== -1 ? (parts[obsIdx] || '').trim() : '';
            const role = roleIdx !== -1 ? (parts[roleIdx] || '').trim() : '';

            records.push({
                rank: rank || 'SD',
                idNumber,
                warName,
                fullName,
                role,
                status,
                obs,
                hasExplicitWarName: warNameIdx !== -1 && warNameExplicit.length > 0,
            });
        }

        return { records, ignored };
    }

    // Fallback para formatos legados sem cabeçalho
    for (const line of rawLines) {
        const parts = parseCsvLine(line, delimiter);

        // Formato legado 1: Escala (MT;...;rank;idNumber;warName)
        if (parts.length >= 5 && (parts[0] === 'MT' || parts[0] === '0')) {
            const rank = parts[2];
            const idNumber = parts[3];
            const warName = parts[4];

            if (rank && idNumber && warName) {
                records.push({
                    rank,
                    idNumber,
                    warName,
                    fullName: '',
                    status: 'ATIVO',
                    hasExplicitWarName: true,
                });
            } else {
                ignored++;
            }
        }
        // Formato legado 2: Guerra;Completo;Posto;Matrícula;Função
        else if (parts.length >= 5 && !normalizeHeader(parts[0]).includes('NOME DE GUERRA')) {
            const warName = parts[0];
            const fullName = parts[1];
            const rank = parts[2];
            const idNumber = parts[3];
            const role = parts[4];

            if (idNumber && idNumber.length >= 4) {
                records.push({
                    rank: rank || 'SD',
                    idNumber,
                    warName: warName || fullName,
                    fullName,
                    role,
                    status: 'ATIVO',
                    hasExplicitWarName: Boolean(warName),
                });
            } else {
                ignored++;
            }
        } else {
            ignored++;
        }
    }

    return { records, ignored };
};

export const importPersonnelFromCSV = async (csvContent: string, clearFirst: boolean = false) => {
    if (clearFirst) {
        const all = await personnelService.getAll();
        if (all.length > 0) {
            await personnelService.bulkUpsert(
                all.map((p) => ({
                    id: p.id,
                    data: { is_active: false },
                    isNew: false,
                }))
            );
        }
    }

    const { records, ignored } = parsePersonnelCSV(csvContent);

    if (records.length === 0) {
        toast.warning('Nenhum registro válido encontrado no CSV. Verifique o separador e as colunas (Posto/Graduação, Matrícula, Nome).');
        return;
    }

    const existingList = await personnelService.getAll();
    const byIdNumber = new Map<string, (typeof existingList)[number]>();
    for (const person of existingList) {
        if (person.id_number) {
            byIdNumber.set(person.id_number.trim().toUpperCase(), person);
        }
    }

    let created = 0;
    let updated = 0;
    const batchItems: Array<{ id?: string; data: Record<string, any>; isNew?: boolean }> = [];

    for (const item of records) {
        const key = item.idNumber.trim().toUpperCase();
        const existing = byIdNumber.get(key);

        if (existing) {
            const payload: Record<string, any> = {
                rank: item.rank || existing.rank,
                full_name: item.fullName || existing.full_name,
                current_status: item.status || existing.current_status || 'ATIVO',
            };

            if (item.obs !== undefined && item.obs !== '') {
                payload.status_obs = item.obs;
            }
            if (item.role !== undefined && item.role !== '') {
                payload.role = item.role;
            }
            if (!existing.war_name || item.hasExplicitWarName) {
                payload.war_name = item.warName || existing.war_name;
            }

            batchItems.push({ id: existing.id, data: payload, isNew: false });
            updated++;
        } else {
            batchItems.push({
                data: {
                    id_number: item.idNumber,
                    rank: item.rank || 'SD',
                    war_name: item.warName || item.fullName || '',
                    full_name: item.fullName || '',
                    role: item.role || '',
                    current_status: item.status || 'ATIVO',
                    status_obs: item.obs || '',
                },
                isNew: true,
            });
            created++;
        }
    }

    await personnelService.bulkUpsert(batchItems);

    const msg = `Importação concluída!\n- Novos cadastrados: ${created}\n- Atualizados: ${updated}\n- Ignorados: ${ignored}`;
    toast.success(msg);
};
