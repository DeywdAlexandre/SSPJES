import * as pdfjsLib from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { Person } from '../types';

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

export type PdfWarningCode =
    | 'QUOTA_MISMATCH'
    | 'QUOTA_NOT_FOUND'
    | 'MATCHED_BY_SIGNATURE'
    | 'NAME_MATRICULA_MISMATCH'
    | 'DUPLICATE_LATEST'
    | 'DUPLICATE_SUPERSEDED';

export interface PdfDeclarationWarning {
    code: PdfWarningCode;
    message: string;
    severity: 'warning' | 'info' | 'danger';
}

export type PdfMatchMethod = 'MATRICULA' | 'NOME_EXATO' | 'NOME_APROXIMADO' | 'NAO_ENCONTRADO';

export interface ParsedSeiDeclaration {
    uid: string;
    pageNumber: number;
    seiCode: string;
    rawText: string;
    signerName: string;
    bodyName: string;
    rawMatricula: string;
    matriculaDigits: string;
    quota: number;
    quotaWord: string | null;
    quotaFromWord: number | null;
    signedAtIso: string | null;
    signedAtLabel: string | null;
    matchedPersonId: string | null;
    matchMethod: PdfMatchMethod;
    warnings: PdfDeclarationWarning[];
    isDuplicateSuperseded: boolean;
}

export interface SeiPdfParseResult {
    totalPages: number;
    declarations: ParsedSeiDeclaration[];
    ignoredPages: number[];
    detectedMonthIso: string | null;
    detectedMonthLabel: string | null;
    monthMismatch: boolean;
}

const PT_MONTHS: Record<string, { num: string; label: string }> = {
    JANEIRO: { num: '01', label: 'Janeiro' },
    FEVEREIRO: { num: '02', label: 'Fevereiro' },
    MARCO: { num: '03', label: 'Março' },
    ABRIL: { num: '04', label: 'Abril' },
    MAIO: { num: '05', label: 'Maio' },
    JUNHO: { num: '06', label: 'Junho' },
    JULHO: { num: '07', label: 'Julho' },
    AGOSTO: { num: '08', label: 'Agosto' },
    SETEMBRO: { num: '09', label: 'Setembro' },
    OUTUBRO: { num: '10', label: 'Outubro' },
    NOVEMBRO: { num: '11', label: 'Novembro' },
    DEZEMBRO: { num: '12', label: 'Dezembro' },
};

const PT_NUMBER_WORDS: Record<string, number> = {
    ZERO: 0,
    UM: 1,
    UMA: 1,
    DOIS: 2,
    DUAS: 2,
    TRES: 3,
    QUATRO: 4,
    CINCO: 5,
    SEIS: 6,
    SETE: 7,
    OITO: 8,
    NOVE: 9,
    DEZ: 10,
    ONZE: 11,
    DOZE: 12,
    TREZE: 13,
    QUATORZE: 14,
    CATORZE: 14,
    QUINZE: 15,
    DEZESSEIS: 16,
    DEZESSETE: 17,
    DEZOITO: 18,
    DEZENOVE: 19,
    VINTE: 20,
    TRINTA: 30,
};

const NAME_PARTICLES = new Set(['DE', 'DA', 'DO', 'DOS', 'DAS', 'E']);

function stripAccents(value: string): string {
    return (value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

export function normalizePersonName(value: string | null | undefined): string {
    return stripAccents(value || '')
        .toUpperCase()
        .replace(/[^A-Z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

export function onlyDigits(value: string | null | undefined): string {
    return (value || '').replace(/\D/g, '');
}

function parsePortugueseQuotaWord(raw: string | null | undefined): number | null {
    if (!raw) return null;
    const normalized = normalizePersonName(raw);
    if (!normalized) return null;
    if (normalized in PT_NUMBER_WORDS) {
        return PT_NUMBER_WORDS[normalized];
    }
    if (normalized.startsWith('VINTE E ')) {
        const unit = normalized.slice('VINTE E '.length).trim();
        if (unit in PT_NUMBER_WORDS && PT_NUMBER_WORDS[unit] <= 9) {
            return 20 + PT_NUMBER_WORDS[unit];
        }
    }
    return null;
}

function detectPdfMonth(pageTexts: string[], targetMonthIso: string): {
    detectedMonthIso: string | null;
    detectedMonthLabel: string | null;
} {
    const sampleText = pageTexts.slice(0, Math.min(pageTexts.length, 5)).join('\n');
    const processMatch = sampleText.match(
        /VOLUNT[AÁ]?RIO\s+AO\s+PJES\s*[-–]\s*([A-ZÇÃÕÁÉÍÓÚ]+)\s*[-–]\s*(20\d{2})/i
    );

    if (processMatch) {
        const monthKey = stripAccents(processMatch[1]).toUpperCase();
        const year = processMatch[2];
        const monthInfo = PT_MONTHS[monthKey];
        if (monthInfo) {
            return {
                detectedMonthIso: `${year}-${monthInfo.num}`,
                detectedMonthLabel: `${monthInfo.label}/${year}`,
            };
        }
    }

    const fallbackMatch = sampleText.match(
        /m[êe]s\s+de\s+([A-ZÇÃÕÁÉÍÓÚ]+)(?:\s+de\s+(20\d{2}))?/i
    );
    if (fallbackMatch) {
        const monthKey = stripAccents(fallbackMatch[1]).toUpperCase();
        const monthInfo = PT_MONTHS[monthKey];
        if (monthInfo) {
            const year = fallbackMatch[2] || targetMonthIso.split('-')[0];
            return {
                detectedMonthIso: `${year}-${monthInfo.num}`,
                detectedMonthLabel: `${monthInfo.label}/${year}`,
            };
        }
    }

    return { detectedMonthIso: null, detectedMonthLabel: null };
}

function extractBodyAndSignatureSlice(text: string): string {
    const startIdx = text.search(/Pacto\s+Pela\s+Vida|entre\s+outros/i);
    const afterStart = startIdx >= 0 ? text.slice(startIdx) : text;
    const endIdx = afterStart.search(/Documento\s+assinado\s+eletronicamente/i);
    return endIdx >= 0 ? afterStart.slice(0, endIdx) : afterStart;
}

function extractBodyName(text: string): string {
    const slice = extractBodyAndSignatureSlice(text);
    const lines = slice
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);

    // Pula o restante da frase dos decretos e pega a linha de identificação do declarante
    for (const line of lines) {
        if (/Pacto\s+Pela\s+Vida|Programa\s+de\s+Jornada|âmbito|entre\s+outros/i.test(line)) {
            continue;
        }
        if (/^Mat\.?/i.test(line) || /^@/i.test(line) || /@(interessados|cargo|matricula)/i.test(line)) {
            continue;
        }
        // Linha como "WALDEBERTO MOURA FONTES FEITOSA - Cabo PM QPMG" ou "Felipe Amorim Alves"
        const cleaned = line
            .replace(/\s*[-–]\s*(?:CABO|CB|SOLDADO|SD|1º\s*SGT|2º\s*SGT|3º\s*SGT|SGT|SUBTEN(?:ENTE)?|TEN(?:ENTE)?|CAP(?:ITÃO)?|MAJ(?:OR)?|QPMG|PM).*$/i, '')
            .replace(/@+$/g, '')
            .trim();
        if (cleaned.length >= 4 && !/^\d[\d.\-\s]+$/.test(cleaned)) {
            return cleaned;
        }
    }

    return '';
}

function extractMatricula(text: string): { rawMatricula: string; matriculaDigits: string } {
    const slice = extractBodyAndSignatureSlice(text);

    // Ignora placeholders não preenchidos do modelo SEI
    const sanitizedSlice = slice.replace(/Mat\.?:?\s*@matricula[^\n]*/gi, '');

    const matMatch = sanitizedSlice.match(/Mat\.?\s*:?\s*@?\s*(\d[\d.\-\s]{4,10}\d)/i);
    if (matMatch) {
        const raw = matMatch[1].trim();
        const digits = onlyDigits(raw);
        if (digits.length >= 5 && digits.length <= 8) {
            return { rawMatricula: raw, matriculaDigits: digits };
        }
    }

    const rankMatMatch = sanitizedSlice.match(/\b(?:SD|CB|SGT|SUBTEN)\b[^\n\d]{0,30}(\d[\d.\-]{4,9}\d)/i);
    if (rankMatMatch) {
        const raw = rankMatMatch[1].trim();
        const digits = onlyDigits(raw);
        if (digits.length >= 5 && digits.length <= 8) {
            return { rawMatricula: raw, matriculaDigits: digits };
        }
    }

    const hyphenMatMatch = sanitizedSlice.match(/\b(\d{5,7}-\d)\b/);
    if (hyphenMatMatch) {
        const raw = hyphenMatMatch[1].trim();
        return { rawMatricula: raw, matriculaDigits: onlyDigits(raw) };
    }

    return { rawMatricula: '', matriculaDigits: '' };
}

function extractSignatureInfo(text: string): {
    signerName: string;
    signedAtIso: string | null;
    signedAtLabel: string | null;
} {
    const normalizedSpaces = text.replace(/\s+/g, ' ');
    const sigMatch = normalizedSpaces.match(
        /Documento\s+assinado\s+eletronicamente\s+por\s+([^,]+?),\s*em\s+(\d{2})\/(\d{2})\/(\d{4}),\s*[àa]s\s*(\d{2}):(\d{2})/i
    );

    if (!sigMatch) {
        return { signerName: '', signedAtIso: null, signedAtLabel: null };
    }

    const [, rawName, dd, mm, yyyy, hh, min] = sigMatch;
    return {
        signerName: rawName.trim(),
        signedAtIso: `${yyyy}-${mm}-${dd}T${hh}:${min}`,
        signedAtLabel: `${dd}/${mm}/${yyyy} ${hh}:${min}`,
    };
}

function extractSeiCode(text: string, nextPageText?: string): string {
    const normalized = text.replace(/\s+/g, ' ');
    const crcMatch = normalized.match(/informando\s+o\s+c[óo]digo\s+verificador\s+(\d{6,10})/i);
    if (crcMatch) return crcMatch[1];

    // Caso o bloco de código verificador tenha vazado para a página seguinte (ex.: pág 15 -> 16)
    if (nextPageText && !isDeclarationPage(nextPageText)) {
        const nextCrcMatch = nextPageText
            .replace(/\s+/g, ' ')
            .match(/informando\s+o\s+c[óo]digo\s+verificador\s+(\d{6,10})/i);
        if (nextCrcMatch) return nextCrcMatch[1];
    }

    const headerMatch = normalized.match(/DECLARA[ÇC][ÃA]O\s*N[º°]?\s*(\d{6,10})/i);
    if (headerMatch) return headerMatch[1];

    return '';
}

function extractQuota(text: string): {
    quota: number;
    quotaWord: string | null;
    quotaFromWord: number | null;
    found: boolean;
} {
    const normalized = text.replace(/\s+/g, ' ');
    const quotaMatch = normalized.match(
        /(?:no\s+total\s+de\s+)?at[ée]\s+(\d{1,2})\s*(?:\(([^)]+)\))?\s*cotas?/i
    );

    if (!quotaMatch) {
        return { quota: 0, quotaWord: null, quotaFromWord: null, found: false };
    }

    const parsedNum = Math.max(0, Math.min(100, parseInt(quotaMatch[1], 10) || 0));
    const wordRaw = quotaMatch[2] ? quotaMatch[2].trim() : null;
    const quotaFromWord = parsePortugueseQuotaWord(wordRaw);

    return {
        quota: parsedNum,
        quotaWord: wordRaw,
        quotaFromWord,
        found: true,
    };
}

function significantNameTokens(normalizedName: string): string[] {
    return normalizedName
        .split(' ')
        .filter((token) => token.length > 0 && !NAME_PARTICLES.has(token));
}

function isTokenCompatible(a: string, b: string): boolean {
    if (a === b) return true;
    if (a.length === 1 && b.startsWith(a)) return true;
    if (b.length === 1 && a.startsWith(b)) return true;
    return false;
}

function isApproximateNameMatch(candidateNormalized: string, personNormalized: string): boolean {
    const tokensA = significantNameTokens(candidateNormalized);
    const tokensB = significantNameTokens(personNormalized);
    if (tokensA.length < 2 || tokensB.length < 2) return false;
    if (tokensA[0] !== tokensB[0]) return false;
    if (tokensA[tokensA.length - 1] !== tokensB[tokensB.length - 1]) return false;

    const shorter = tokensA.length <= tokensB.length ? tokensA : tokensB;
    const longer = tokensA.length <= tokensB.length ? tokensB : tokensA;

    let j = 0;
    for (let i = 0; i < shorter.length; i++) {
        let matched = false;
        while (j < longer.length) {
            if (isTokenCompatible(shorter[i], longer[j])) {
                matched = true;
                j++;
                break;
            }
            j++;
        }
        if (!matched) return false;
    }

    return true;
}

function sharesAnySignificantToken(nameA: string, nameB: string): boolean {
    const tokensA = significantNameTokens(normalizePersonName(nameA)).filter((t) => t.length >= 3);
    const tokensB = new Set(significantNameTokens(normalizePersonName(nameB)).filter((t) => t.length >= 3));
    if (tokensA.length === 0 || tokensB.size === 0) return true;
    return tokensA.some((t) => tokensB.has(t));
}

function isDeclarationPage(text: string): boolean {
    return /declaro-me\s+como\s+volunt[áa]rio|habilita[çc][ãa]o\s+ao\s+pjes|cotas\s+de\s+servi[çc]os/i.test(text);
}

/**
 * Lê todas as páginas de um arquivo PDF localmente no navegador usando `pdfjs-dist`.
 */
export async function extractPdfPageTexts(file: File): Promise<string[]> {
    const buffer = await file.arrayBuffer();
    const loadingTask = pdfjsLib.getDocument({
        data: new Uint8Array(buffer),
        verbosity: 0,
    });
    const pdf = await loadingTask.promise;

    const pages: string[] = [];
    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
        const page = await pdf.getPage(pageNum);
        const content = await page.getTextContent();
        const lines: string[] = [];
        let currentLine = '';
        let lastY: number | null = null;

        for (const item of content.items) {
            if (!('str' in item)) continue;
            const y = Array.isArray(item.transform) ? item.transform[5] : null;
            if (lastY !== null && y !== null && Math.abs(y - lastY) > 3 && currentLine.trim()) {
                lines.push(currentLine.trim());
                currentLine = '';
            }
            currentLine += item.str;
            if (item.hasEOL) {
                if (currentLine.trim()) lines.push(currentLine.trim());
                currentLine = '';
                lastY = null;
            } else {
                lastY = y;
            }
        }
        if (currentLine.trim()) lines.push(currentLine.trim());
        pages.push(lines.join('\n'));
    }

    return pages;
}

/**
 * Faz o parsing puro das páginas extraídas do SEI e cruza com a lista de policiais (`personnel`).
 */
export function parseSeiPjesPages(
    pageTexts: string[],
    personnel: Person[],
    targetMonthIso: string
): SeiPdfParseResult {
    const { detectedMonthIso, detectedMonthLabel } = detectPdfMonth(pageTexts, targetMonthIso);
    const monthMismatch = Boolean(detectedMonthIso && detectedMonthIso !== targetMonthIso);

    // Índices rápidos de matrícula e nome no Pecúlio
    const personnelByDigits = new Map<string, Person[]>();
    const personnelByExactName = new Map<string, Person[]>();
    const personnelNormalizedNames: Array<{ person: Person; normalized: string }> = [];

    for (const p of personnel) {
        const digits = onlyDigits(p.id_number);
        if (digits) {
            const list = personnelByDigits.get(digits) || [];
            list.push(p);
            personnelByDigits.set(digits, list);

            const trimmed = digits.replace(/^0+/, '');
            if (trimmed && trimmed !== digits) {
                const listTrim = personnelByDigits.get(trimmed) || [];
                listTrim.push(p);
                personnelByDigits.set(trimmed, listTrim);
            }
        }

        const normFull = normalizePersonName(p.full_name);
        if (normFull) {
            const list = personnelByExactName.get(normFull) || [];
            list.push(p);
            personnelByExactName.set(normFull, list);
            personnelNormalizedNames.push({ person: p, normalized: normFull });
        }
    }

    const ignoredPages: number[] = [];
    const declarations: ParsedSeiDeclaration[] = [];

    for (let i = 0; i < pageTexts.length; i++) {
        const pageNumber = i + 1;
        const text = pageTexts[i] || '';
        if (!isDeclarationPage(text)) {
            ignoredPages.push(pageNumber);
            continue;
        }

        const { signerName, signedAtIso, signedAtLabel } = extractSignatureInfo(text);
        const bodyName = extractBodyName(text);
        const { rawMatricula, matriculaDigits } = extractMatricula(text);
        const seiCode = extractSeiCode(text, pageTexts[i + 1]);
        const quotaInfo = extractQuota(text);

        const warnings: PdfDeclarationWarning[] = [];

        if (!quotaInfo.found) {
            warnings.push({
                code: 'QUOTA_NOT_FOUND',
                message: 'Cotas não identificadas no texto — informar manualmente',
                severity: 'danger',
            });
        } else if (quotaInfo.quotaFromWord !== null && quotaInfo.quotaFromWord !== quotaInfo.quota) {
            warnings.push({
                code: 'QUOTA_MISMATCH',
                message: `Divergência no texto: "${String(quotaInfo.quota).padStart(2, '0')} (${quotaInfo.quotaWord})" — conferir`,
                severity: 'warning',
            });
        }

        // Cascata de vínculo com o Pecúlio
        let matchedPerson: Person | null = null;
        let matchMethod: PdfMatchMethod = 'NAO_ENCONTRADO';

        if (matriculaDigits) {
            const candidates =
                personnelByDigits.get(matriculaDigits) ||
                personnelByDigits.get(matriculaDigits.replace(/^0+/, '')) ||
                [];
            if (candidates.length === 1) {
                matchedPerson = candidates[0];
                matchMethod = 'MATRICULA';
            } else if (candidates.length > 1) {
                const refName = signerName || bodyName;
                matchedPerson =
                    candidates.find((c) => sharesAnySignificantToken(refName, c.full_name || '')) ||
                    candidates[0];
                matchMethod = 'MATRICULA';
            }

            if (matchedPerson) {
                const refName = signerName || bodyName;
                if (refName && matchedPerson.full_name && !sharesAnySignificantToken(refName, matchedPerson.full_name)) {
                    warnings.push({
                        code: 'NAME_MATRICULA_MISMATCH',
                        message: `Matrícula vinculou a ${matchedPerson.war_name}, mas assinatura diz "${refName}"`,
                        severity: 'warning',
                    });
                }
            }
        }

        if (!matchedPerson) {
            const nameCandidates = [signerName, bodyName].map(normalizePersonName).filter(Boolean);

            for (const candidate of nameCandidates) {
                const exact = personnelByExactName.get(candidate) || [];
                if (exact.length === 1) {
                    matchedPerson = exact[0];
                    matchMethod = 'NOME_EXATO';
                    break;
                }
            }

            if (!matchedPerson) {
                for (const candidate of nameCandidates) {
                    const approx = personnelNormalizedNames
                        .filter((entry) => isApproximateNameMatch(candidate, entry.normalized))
                        .map((entry) => entry.person);
                    if (approx.length === 1) {
                        matchedPerson = approx[0];
                        matchMethod = 'NOME_APROXIMADO';
                        break;
                    }
                }
            }

            if (matchedPerson && !matriculaDigits) {
                warnings.push({
                    code: 'MATCHED_BY_SIGNATURE',
                    message: 'Matrícula ausente/em branco — vinculado pela assinatura SEI',
                    severity: 'info',
                });
            }
        }

        declarations.push({
            uid: `page-${pageNumber}-${seiCode || 'sem-codigo'}`,
            pageNumber,
            seiCode,
            rawText: text,
            signerName,
            bodyName,
            rawMatricula,
            matriculaDigits,
            quota: quotaInfo.quota,
            quotaWord: quotaInfo.quotaWord,
            quotaFromWord: quotaInfo.quotaFromWord,
            signedAtIso,
            signedAtLabel,
            matchedPersonId: matchedPerson ? matchedPerson.id : null,
            matchMethod,
            warnings,
            isDuplicateSuperseded: false,
        });
    }

    // Deduplicação quando o mesmo policial enviou 2+ declarações no mesmo PDF
    const byPerson = new Map<string, ParsedSeiDeclaration[]>();
    for (const decl of declarations) {
        if (!decl.matchedPersonId) continue;
        const list = byPerson.get(decl.matchedPersonId) || [];
        list.push(decl);
        byPerson.set(decl.matchedPersonId, list);
    }

    for (const group of byPerson.values()) {
        if (group.length <= 1) continue;
        const sorted = [...group].sort((a, b) => {
            const timeA = a.signedAtIso || '';
            const timeB = b.signedAtIso || '';
            if (timeA !== timeB) return timeB.localeCompare(timeA);
            return b.pageNumber - a.pageNumber;
        });

        sorted[0].warnings.push({
            code: 'DUPLICATE_LATEST',
            message: `${group.length} declarações no PDF — mantida a mais recente`,
            severity: 'info',
        });

        for (let idx = 1; idx < sorted.length; idx++) {
            sorted[idx].isDuplicateSuperseded = true;
            sorted[idx].warnings.push({
                code: 'DUPLICATE_SUPERSEDED',
                message: `Declaração substituída pela pág. ${sorted[0].pageNumber}`,
                severity: 'warning',
            });
        }
    }

    return {
        totalPages: pageTexts.length,
        declarations,
        ignoredPages,
        detectedMonthIso,
        detectedMonthLabel,
        monthMismatch,
    };
}
