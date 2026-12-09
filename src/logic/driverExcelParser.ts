import ExcelJS from 'exceljs';
import { Person, Vehicle, VehicleType } from '../types';
import {
    checkDriverVehicleCnhCompatibility,
    inferVehicleTypeFromModel,
    matchSpreadsheetVehicle,
    normalizeVehicleModel,
    normalizeVehiclePrefix,
} from './driverVehicleLogic';
import { normalizePersonName, onlyDigits } from './pjesPdfParser';

export interface RawDriverExcelRow {
    rowNumber: number;
    rank: string;
    matricula: string;
    fullName: string;
    biDesignation: string;
    cnhNumber: string;
    cnhValidityRaw: unknown;
    cnhValidityFormat?: string;
    cnhCategory: string;
    ccveRaw: unknown;
    ccveFormat?: string;
    vehiclePrefix: string;
    vehicleModel: string;
}

export type DriverWarningCode =
    | 'DISPENSADO'
    | 'CNH_DATE_INVALID'
    | 'CNH_EXPIRED'
    | 'CCVE_EXPIRED'
    | 'CCVE_MISSING'
    | 'MATCHED_BY_NAME'
    | 'DUPLICATE_ROW'
    | 'CNH_VEHICLE_INCOMPATIBLE'
    | 'VEHICLE_NOT_REGISTERED';

export interface DriverRowWarning {
    code: DriverWarningCode;
    message: string;
    severity: 'danger' | 'warning' | 'info';
}

export type DriverMatchMethod = 'MATRICULA' | 'NOME_EXATO' | 'NOME_APROXIMADO' | 'NAO_ENCONTRADO';

export interface ParsedDriverRow {
    uid: string;
    rowNumber: number;
    rank: string;
    rawMatricula: string;
    matriculaDigits: string;
    fullName: string;
    biDesignation: string;
    isDispensado: boolean;
    cnhNumber: string;
    cnhCategory: string;
    cnhValidity: string; // YYYY-MM-DD ou '' quando inválida/ausente
    cnhValidityInvalidRaw: string | null;
    ccveStatus: 'ATIVO' | 'VENCIDO' | 'NAO_TEM' | 'DESCONHECIDO' | '';
    ccveValidity: string; // YYYY-MM-DD ou ''
    ccveInvalidRaw: string | null;
    matchedPersonId: string | null;
    matchMethod: DriverMatchMethod;
    vehiclePrefixRaw: string;
    vehiclePrefixNormalized: string;
    vehicleModelNormalized: string;
    inferredVehicleType: VehicleType;
    matchedVehicleId: string | null;
    warnings: DriverRowWarning[];
}

export interface DriverSpreadsheetParseResult {
    sheetName: string;
    totalParsedRows: number;
    ignoredRowsCount: number;
    rows: ParsedDriverRow[];
}

const NAME_PARTICLES = new Set(['DE', 'DA', 'DO', 'DOS', 'DAS', 'E']);

function cleanCellText(val: unknown): string {
    if (val === null || val === undefined) return '';
    if (typeof val === 'object') {
        const obj = val as Record<string, any>;
        if (Array.isArray(obj.richText)) {
            return obj.richText.map((part: any) => part?.text || '').join('');
        }
        if ('result' in obj && obj.result !== undefined) {
            return cleanCellText(obj.result);
        }
        if ('text' in obj && typeof obj.text === 'string') {
            return obj.text;
        }
    }
    return String(val)
        .replace(/\u00A0/g, ' ')
        .replace(/\r?\n/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function formatCalendarIso(year: number, month: number, day: number): string | null {
    if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null;
    if (year < 1990 || year > 2050 || month < 1 || month > 12 || day < 1 || day > 31) return null;
    const probe = new Date(Date.UTC(year, month - 1, day));
    if (
        probe.getUTCFullYear() !== year ||
        probe.getUTCMonth() !== month - 1 ||
        probe.getUTCDate() !== day
    ) {
        return null;
    }
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function parseExcelDateCell(
    rawValue: unknown,
    numberFormat?: string
): {
    iso: string | null;
    invalidRaw: string | null;
    keyword: 'VENCIDO' | 'NAO_TEM' | 'DESCONHECIDO' | null;
} {
    if (rawValue === null || rawValue === undefined || rawValue === '') {
        return { iso: null, invalidRaw: null, keyword: null };
    }

    let unwrapped = rawValue;
    if (typeof unwrapped === 'object' && !(unwrapped instanceof Date)) {
        const obj = unwrapped as Record<string, any>;
        if ('result' in obj && obj.result !== undefined) {
            unwrapped = obj.result;
        }
    }

    if (unwrapped instanceof Date) {
        if (Number.isNaN(unwrapped.getTime())) {
            return { iso: null, invalidRaw: 'Data inválida', keyword: null };
        }
        const y = unwrapped.getUTCFullYear();
        const m = unwrapped.getUTCMonth() + 1;
        const d = unwrapped.getUTCDate();
        const iso = formatCalendarIso(y, m, d);
        if (!iso) {
            return { iso: null, invalidRaw: `${d}/${m}/${y}`, keyword: null };
        }
        return { iso, invalidRaw: null, keyword: null };
    }

    const text = cleanCellText(unwrapped);
    if (!text) return { iso: null, invalidRaw: null, keyword: null };

    const norm = normalizePersonName(text);
    if (norm.includes('VENCID')) {
        // Caso especial: "05/01/23 V" contém data + sufixo V; tenta extrair data antes de só marcar VENCIDO
        const dateWithSuffix = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})\s+V$/i);
        if (!dateWithSuffix) {
            return { iso: null, invalidRaw: null, keyword: 'VENCIDO' };
        }
    }
    if (norm === 'NAO TEM' || norm === 'SEM CCVE') {
        return { iso: null, invalidRaw: null, keyword: 'NAO_TEM' };
    }
    if (norm === 'NAO SABE') {
        return { iso: null, invalidRaw: null, keyword: 'DESCONHECIDO' };
    }

    const isoMatch = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (isoMatch) {
        const iso = formatCalendarIso(Number(isoMatch[1]), Number(isoMatch[2]), Number(isoMatch[3]));
        return iso
            ? { iso, invalidRaw: null, keyword: null }
            : { iso: null, invalidRaw: text, keyword: null };
    }

    // MM/YYYY (ex.: "12/2026")
    const mmYyyyMatch = text.match(/^(\d{1,2})\/(\d{4})$/);
    if (mmYyyyMatch) {
        const month = Number(mmYyyyMatch[1]);
        const year = Number(mmYyyyMatch[2]);
        if (year >= 1990 && year <= 2050 && month >= 1 && month <= 12) {
            const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
            const iso = formatCalendarIso(year, month, lastDay);
            if (iso) return { iso, invalidRaw: null, keyword: null };
        }
        return { iso: null, invalidRaw: text, keyword: null };
    }

    // D/M/YYYY ou M/D/YYYY ou DD/MM/YY (com opcional " V")
    const slashMatch = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,6})(?:\s+[A-Za-z])?$/);
    if (slashMatch) {
        const a = Number(slashMatch[1]);
        const b = Number(slashMatch[2]);
        const yearStr = slashMatch[3];
        if (yearStr.length > 4) {
            return { iso: null, invalidRaw: text, keyword: null };
        }
        const year = yearStr.length === 2 ? 2000 + Number(yearStr) : Number(yearStr);

        let day = a;
        let month = b;
        if (b > 12 && a <= 12) {
            month = a;
            day = b;
        } else if (a > 12 && b <= 12) {
            day = a;
            month = b;
        } else if (numberFormat && /^m+\/d+/i.test(numberFormat.trim())) {
            month = a;
            day = b;
        }

        const iso = formatCalendarIso(year, month, day);
        return iso
            ? { iso, invalidRaw: null, keyword: null }
            : { iso: null, invalidRaw: text, keyword: null };
    }

    return { iso: null, invalidRaw: text, keyword: null };
}

function significantTokens(name: string): string[] {
    return normalizePersonName(name)
        .split(' ')
        .filter((t) => t.length > 0 && !NAME_PARTICLES.has(t));
}

function isApproximateFullNameMatch(nameA: string, nameB: string): boolean {
    const tokensA = significantTokens(nameA);
    const tokensB = significantTokens(nameB);
    if (tokensA.length < 2 || tokensB.length < 2) return false;
    if (tokensA[0] !== tokensB[0]) return false;
    if (tokensA[tokensA.length - 1] !== tokensB[tokensB.length - 1]) return false;

    const shorter = tokensA.length <= tokensB.length ? tokensA : tokensB;
    const longer = tokensA.length <= tokensB.length ? tokensB : tokensA;
    let j = 0;
    for (let i = 0; i < shorter.length; i++) {
        let hit = false;
        while (j < longer.length) {
            if (
                shorter[i] === longer[j] ||
                (shorter[i].length === 1 && longer[j].startsWith(shorter[i])) ||
                (longer[j].length === 1 && shorter[i].startsWith(longer[j]))
            ) {
                hit = true;
                j++;
                break;
            }
            j++;
        }
        if (!hit) return false;
    }
    return true;
}

/**
 * Lê uma planilha `.xlsx` da SS-TRANS localmente via ExcelJS.
 */
export async function extractDriverRowsFromXlsx(file: File): Promise<{
    sheetName: string;
    rawRows: RawDriverExcelRow[];
    ignoredRowsCount: number;
}> {
    const buffer = await file.arrayBuffer();
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer);

    const worksheet =
        workbook.worksheets.find((ws) =>
            normalizePersonName(ws.name).includes('MOTORISTA')
        ) || workbook.worksheets[0];

    if (!worksheet) {
        throw new Error('Nenhuma aba encontrada na planilha.');
    }

    // Localizar linha de cabeçalho
    let headerRowIndex = 1;
    let colIdx = {
        rank: 2,
        mat: 3,
        name: 4,
        bi: 5,
        reg: 8,
        val: 9,
        cat: 10,
        ccve: 11,
        vt: 13,
        model: 14,
    };

    for (let r = 1; r <= Math.min(10, worksheet.rowCount); r++) {
        const row = worksheet.getRow(r);
        let foundMat = -1;
        let foundName = -1;
        row.eachCell((cell, colNumber) => {
            const label = normalizePersonName(cleanCellText(cell.value));
            if (label === 'MAT' || label === 'MATRICULA') foundMat = colNumber;
            if (label === 'NOME' || label === 'NOME COMPLETO') foundName = colNumber;
        });
        if (foundMat > 0 && foundName > 0) {
            headerRowIndex = r;
            const mapped: Partial<typeof colIdx> = {
                mat: foundMat,
                name: foundName,
            };
            row.eachCell((cell, colNumber) => {
                const label = normalizePersonName(cleanCellText(cell.value));
                if (label === 'GRAD' || label === 'GRADUACAO') mapped.rank = colNumber;
                else if (label.includes('BI') && label.includes('DESIGN')) mapped.bi = colNumber;
                else if (label.includes('REG') && label.includes('CNH')) mapped.reg = colNumber;
                else if (label === 'VALIDADE') mapped.val = colNumber;
                else if (label === 'CAT' || label === 'CATEGORIA') mapped.cat = colNumber;
                else if (label.includes('CCVE')) mapped.ccve = colNumber;
                else if (
                    label === 'VT' ||
                    label === 'VTR' ||
                    label === 'VIATURA' ||
                    label === 'PREFIXO'
                ) {
                    mapped.vt = colNumber;
                } else if (
                    label === 'MODELO' ||
                    label.includes('MODELO') ||
                    label === 'VEICULO'
                ) {
                    mapped.model = colNumber;
                }
            });
            const resolvedCcve = mapped.ccve || foundName + 7;
            colIdx = {
                rank: mapped.rank || foundMat - 1,
                mat: foundMat,
                name: foundName,
                bi: mapped.bi || foundName + 1,
                reg: mapped.reg || foundName + 4,
                val: mapped.val || foundName + 5,
                cat: mapped.cat || foundName + 6,
                ccve: resolvedCcve,
                vt: mapped.vt || resolvedCcve + 2,
                model: mapped.model || (mapped.vt ? mapped.vt + 1 : resolvedCcve + 3),
            };
            break;
        }
    }

    const rawRows: RawDriverExcelRow[] = [];
    let ignoredRowsCount = 0;

    for (let r = headerRowIndex + 1; r <= worksheet.rowCount; r++) {
        const row = worksheet.getRow(r);
        const fullName = cleanCellText(row.getCell(colIdx.name).value);
        const matricula = cleanCellText(row.getCell(colIdx.mat).value);
        const rank = cleanCellText(row.getCell(colIdx.rank).value);
        const biDesignation = cleanCellText(row.getCell(colIdx.bi).value);
        const cnhNumber = cleanCellText(row.getCell(colIdx.reg).value);
        const cnhCategory = cleanCellText(row.getCell(colIdx.cat).value);

        const hasAnyContent = Boolean(
            fullName || matricula || cnhNumber || cnhCategory || biDesignation
        );
        if (!hasAnyContent) continue;

        // Ignorar linhas de totais, rascunhos ou rodapé sem matrícula/CNH/categoria
        const normName = normalizePersonName(fullName);
        if (
            !normName ||
            normName.startsWith('TOTAL') ||
            (!onlyDigits(matricula) && !onlyDigits(cnhNumber) && !cnhCategory)
        ) {
            ignoredRowsCount++;
            continue;
        }

        const valCell = row.getCell(colIdx.val);
        const ccveCell = row.getCell(colIdx.ccve);
        const vehiclePrefix = cleanCellText(row.getCell(colIdx.vt).value);
        const vehicleModel = cleanCellText(row.getCell(colIdx.model).value);

        rawRows.push({
            rowNumber: r,
            rank,
            matricula,
            fullName,
            biDesignation,
            cnhNumber,
            cnhValidityRaw: valCell.value,
            cnhValidityFormat: valCell.numFmt,
            cnhCategory,
            ccveRaw: ccveCell.value,
            ccveFormat: ccveCell.numFmt,
            vehiclePrefix,
            vehicleModel,
        });
    }

    return {
        sheetName: worksheet.name,
        rawRows,
        ignoredRowsCount,
    };
}

/**
 * Faz o parsing puro das linhas extraídas da planilha da SS-TRANS e cruza com `personnel`.
 */
export function parseDriverSpreadsheetRows(
    sheetName: string,
    rawRows: RawDriverExcelRow[],
    ignoredRowsCount: number,
    personnel: Person[],
    todayIso: string = new Date().toISOString().slice(0, 10),
    vehicles: Vehicle[] = []
): DriverSpreadsheetParseResult {
    const byDigits = new Map<string, Person[]>();
    const byExactName = new Map<string, Person[]>();
    const normalizedEntries: Array<{ person: Person; normalized: string }> = [];

    for (const p of personnel) {
        const digits = onlyDigits(p.id_number);
        if (digits) {
            const list = byDigits.get(digits) || [];
            list.push(p);
            byDigits.set(digits, list);

            const trimmed = digits.replace(/^0+/, '');
            if (trimmed && trimmed !== digits) {
                const listTrim = byDigits.get(trimmed) || [];
                listTrim.push(p);
                byDigits.set(trimmed, listTrim);
            }
        }

        const normName = normalizePersonName(p.full_name);
        if (normName) {
            const list = byExactName.get(normName) || [];
            list.push(p);
            byExactName.set(normName, list);
            normalizedEntries.push({ person: p, normalized: normName });
        }
    }

    const rows: ParsedDriverRow[] = [];
    const seenPersonCounts = new Map<string, number>();

    for (const raw of rawRows) {
        const matDigits = onlyDigits(raw.matricula);
        const cleanFullName = raw.fullName.replace(/\s+/g, ' ').trim();
        const biClean = raw.biDesignation.replace(/\s+/g, ' ').trim();
        const isDispensado = /\bDISPENSAD[OA]\b/i.test(biClean);
        const cnhDigits = onlyDigits(raw.cnhNumber);
        const cnhCat = raw.cnhCategory.replace(/\s+/g, '').toUpperCase().slice(0, 10);

        const cnhDateParsed = parseExcelDateCell(raw.cnhValidityRaw, raw.cnhValidityFormat);
        const ccveParsed = parseExcelDateCell(raw.ccveRaw, raw.ccveFormat);

        let ccveStatus: ParsedDriverRow['ccveStatus'] = '';
        let ccveValidity = '';
        if (ccveParsed.keyword === 'VENCIDO') {
            ccveStatus = 'VENCIDO';
        } else if (ccveParsed.keyword === 'NAO_TEM') {
            ccveStatus = 'NAO_TEM';
        } else if (ccveParsed.keyword === 'DESCONHECIDO') {
            ccveStatus = 'DESCONHECIDO';
        } else if (ccveParsed.iso) {
            ccveValidity = ccveParsed.iso;
            ccveStatus = ccveParsed.iso < todayIso ? 'VENCIDO' : 'ATIVO';
        } else if (ccveParsed.invalidRaw) {
            ccveStatus = 'DESCONHECIDO';
        }

        // Cruzamento com o Pecúlio
        let matchedPerson: Person | null = null;
        let matchMethod: DriverMatchMethod = 'NAO_ENCONTRADO';

        if (matDigits) {
            const matCandidates =
                byDigits.get(matDigits) ||
                byDigits.get(matDigits.replace(/^0+/, '')) ||
                [];
            if (matCandidates.length === 1) {
                matchedPerson = matCandidates[0];
                matchMethod = 'MATRICULA';
            } else if (matCandidates.length > 1) {
                const normCandidate = normalizePersonName(cleanFullName);
                matchedPerson =
                    matCandidates.find((c) => normalizePersonName(c.full_name) === normCandidate) ||
                    matCandidates[0];
                matchMethod = 'MATRICULA';
            }
        }

        if (!matchedPerson && cleanFullName) {
            const normTarget = normalizePersonName(cleanFullName);
            const exact = byExactName.get(normTarget) || [];
            if (exact.length === 1) {
                matchedPerson = exact[0];
                matchMethod = 'NOME_EXATO';
            } else {
                const approx = normalizedEntries
                    .filter((entry) => isApproximateFullNameMatch(normTarget, entry.normalized))
                    .map((entry) => entry.person);
                if (approx.length === 1) {
                    matchedPerson = approx[0];
                    matchMethod = 'NOME_APROXIMADO';
                }
            }
        }

        const warnings: DriverRowWarning[] = [];

        if (isDispensado) {
            warnings.push({
                code: 'DISPENSADO',
                message: 'Consta como DISPENSADO na planilha',
                severity: 'danger',
            });
        }

        if (cnhDateParsed.invalidRaw) {
            warnings.push({
                code: 'CNH_DATE_INVALID',
                message: `Validade CNH inválida na planilha ("${cnhDateParsed.invalidRaw}") — corrigir ou manter atual`,
                severity: 'warning',
            });
        } else if (cnhDateParsed.iso && cnhDateParsed.iso < todayIso) {
            warnings.push({
                code: 'CNH_EXPIRED',
                message: 'CNH vencida',
                severity: 'danger',
            });
        }

        if (ccveStatus === 'VENCIDO') {
            warnings.push({
                code: 'CCVE_EXPIRED',
                message: 'CCVE vencido',
                severity: 'warning',
            });
        } else if (ccveStatus === 'NAO_TEM' || ccveStatus === 'DESCONHECIDO') {
            warnings.push({
                code: 'CCVE_MISSING',
                message: ccveStatus === 'NAO_TEM' ? 'Sem CCVE' : 'CCVE não informado',
                severity: 'info',
            });
        }

        if (matchedPerson && (matchMethod === 'NOME_EXATO' || matchMethod === 'NOME_APROXIMADO')) {
            warnings.push({
                code: 'MATCHED_BY_NAME',
                message: `Matrícula da planilha (${raw.matricula || 'vazia'}) diverge do Pecúlio (${matchedPerson.id_number}) — identificado pelo nome`,
                severity: 'info',
            });
        }

        if (matchedPerson) {
            const count = (seenPersonCounts.get(matchedPerson.id) || 0) + 1;
            seenPersonCounts.set(matchedPerson.id, count);
            if (count > 1) {
                warnings.push({
                    code: 'DUPLICATE_ROW',
                    message: 'Policial duplicado na planilha — revise antes de aplicar',
                    severity: 'warning',
                });
            }
        }

        const vehiclePrefixRaw = (raw.vehiclePrefix || '').trim();
        const vehiclePrefixNormalized = normalizeVehiclePrefix(vehiclePrefixRaw);
        const vehicleModelNormalized = normalizeVehicleModel(raw.vehicleModel || '');
        const matchedVehicle = vehiclePrefixNormalized
            ? matchSpreadsheetVehicle(vehiclePrefixNormalized, vehicles)
            : null;
        const inferredVehicleType = matchedVehicle?.vehicle_type || inferVehicleTypeFromModel(vehicleModelNormalized);

        if (!isDispensado && (vehiclePrefixNormalized || matchedVehicle)) {
            const compat = checkDriverVehicleCnhCompatibility(
                cnhCat,
                matchedVehicle?.vehicle_type || inferredVehicleType
            );
            if (!compat.compatible && compat.reason) {
                warnings.push({
                    code: 'CNH_VEHICLE_INCOMPATIBLE',
                    message: compat.reason,
                    severity: 'danger',
                });
            }
            if (vehiclePrefixNormalized && !matchedVehicle) {
                warnings.push({
                    code: 'VEHICLE_NOT_REGISTERED',
                    message: `Viatura VT ${vehiclePrefixNormalized} (${vehicleModelNormalized || 'sem modelo'}) não cadastrada na Frota`,
                    severity: 'info',
                });
            }
        }

        rows.push({
            uid: `row-${raw.rowNumber}`,
            rowNumber: raw.rowNumber,
            rank: raw.rank,
            rawMatricula: raw.matricula,
            matriculaDigits: matDigits,
            fullName: cleanFullName,
            biDesignation: biClean,
            isDispensado,
            cnhNumber: cnhDigits,
            cnhCategory: cnhCat,
            cnhValidity: cnhDateParsed.iso || '',
            cnhValidityInvalidRaw: cnhDateParsed.invalidRaw,
            ccveStatus,
            ccveValidity,
            ccveInvalidRaw: ccveParsed.invalidRaw,
            matchedPersonId: matchedPerson ? matchedPerson.id : null,
            matchMethod,
            vehiclePrefixRaw,
            vehiclePrefixNormalized,
            vehicleModelNormalized,
            inferredVehicleType,
            matchedVehicleId: matchedVehicle ? matchedVehicle.id : null,
            warnings,
        });
    }

    return {
        sheetName,
        totalParsedRows: rows.length,
        ignoredRowsCount,
        rows,
    };
}
