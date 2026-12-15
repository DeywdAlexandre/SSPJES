import { Person, getRankWeight } from '../types.js';

export interface PersonnelSearchHit {
    person: Person;
    score: number;
    matchReason: string;
}

const NICKNAME_ALIASES: Record<string, string[]> = {
    ZE: ['JOSE'],
    ZECA: ['JOSE'],
    TONHO: ['ANTONIO'],
    TONINHO: ['ANTONIO'],
    CHICO: ['FRANCISCO'],
    BETO: ['ROBERTO', 'ALBERTO', 'HUMBERTO', 'HILDEBERTO', 'EDILBERTO'],
    DUDU: ['EDUARDO'],
    DUDA: ['EDUARDO', 'EDUARDA'],
    DEIVID: ['DEYWD', 'DEIVYD', 'DAVID', 'DEIVED'],
    DEYWD: ['DEIVID', 'DAVID'],
    DAVID: ['DEYWD', 'DEIVID'],
    BIEL: ['GABRIEL'],
    GABI: ['GABRIEL', 'GABRIELA'],
    RAFA: ['RAFAEL'],
    LEO: ['LEONARDO'],
    XANDE: ['ALEXANDRE'],
    ALE: ['ALEXANDRE', 'ALESSANDRO'],
    MANOEL: ['MANUEL'],
    MANUEL: ['MANOEL'],
};

export function normalizeText(str: string | null | undefined): string {
    return String(str || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toUpperCase()
        .replace(/\s+/g, ' ')
        .trim();
}

export function onlyDigits(str: string | null | undefined): string {
    return String(str || '').replace(/\D+/g, '');
}

function phoneticPtBr(token: string): string {
    return token
        .replace(/PH/g, 'F')
        .replace(/Y/g, 'I')
        .replace(/W/g, 'V')
        .replace(/H/g, '')
        .replace(/CK|QU|K/g, 'C')
        .replace(/Z/g, 'S')
        .replace(/([A-Z])\1+/g, '$1');
}

function levenshtein(a: string, b: string): number {
    if (a === b) return 0;
    if (!a.length) return b.length;
    if (!b.length) return a.length;

    const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    const curr = new Array<number>(b.length + 1);

    for (let i = 1; i <= a.length; i++) {
        curr[0] = i;
        for (let j = 1; j <= b.length; j++) {
            const cost = a[i - 1] === b[j - 1] ? 0 : 1;
            curr[j] = Math.min(
                prev[j] + 1,
                curr[j - 1] + 1,
                prev[j - 1] + cost
            );
        }
        for (let j = 0; j <= b.length; j++) {
            prev[j] = curr[j];
        }
    }
    return prev[b.length];
}

export function searchPersonnel(
    query: string,
    allPersonnel: Person[],
    limit = 15
): PersonnelSearchHit[] {
    const rawQ = String(query || '').trim();
    if (!rawQ) {
        return allPersonnel
            .slice()
            .sort(
                (a, b) =>
                    getRankWeight(a.rank) - getRankWeight(b.rank) ||
                    (a.war_name || '').localeCompare(b.war_name || '', 'pt-BR')
            )
            .slice(0, limit)
            .map((person) => ({ person, score: 1, matchReason: 'listagem' }));
    }

    const qNorm = normalizeText(rawQ);
    const qDigits = onlyDigits(rawQ);
    const qTokens = qNorm.split(' ').filter(Boolean);

    const expandedTokens: string[] = [...qTokens];
    for (const t of qTokens) {
        const aliases = NICKNAME_ALIASES[t];
        if (aliases) expandedTokens.push(...aliases);
    }

    const hits: PersonnelSearchHit[] = [];

    for (const person of allPersonnel) {
        const warNorm = normalizeText(person.war_name);
        const fullNorm = normalizeText(person.full_name);
        const rankNorm = normalizeText(person.rank);
        const matDigits = onlyDigits(person.id_number);

        let score = 0;
        let matchReason = '';

        // 1. Matrícula exata ou parcial
        if (qDigits && qDigits.length >= 3 && matDigits) {
            if (matDigits === qDigits) {
                score = Math.max(score, 100);
                matchReason = 'matrícula exata';
            } else if (matDigits.includes(qDigits)) {
                score = Math.max(score, 85);
                matchReason = 'matrícula parcial';
            }
        }

        // 2. Nome de guerra exato / prefixo / substring
        if (warNorm === qNorm) {
            score = Math.max(score, 98);
            matchReason = matchReason || 'nome de guerra exato';
        } else if (`${rankNorm} ${warNorm}`.trim() === qNorm) {
            score = Math.max(score, 97);
            matchReason = matchReason || 'posto + nome de guerra exato';
        } else if (warNorm.startsWith(qNorm)) {
            score = Math.max(score, 90);
            matchReason = matchReason || 'início do nome de guerra';
        } else if (warNorm.includes(qNorm)) {
            score = Math.max(score, 82);
            matchReason = matchReason || 'parte do nome de guerra';
        } else if (fullNorm && fullNorm.includes(qNorm)) {
            score = Math.max(score, 78);
            matchReason = matchReason || 'nome completo';
        }

        // 3. Tokens + apelidos + aproximação fonética/Levenshtein
        const candidateWords = [
            ...warNorm.split(' '),
            ...fullNorm.split(' '),
        ].filter((w) => w.length >= 2);

        if (score < 78 && candidateWords.length > 0) {
            let bestTokenScore = 0;
            let tokenReason = '';

            for (const qt of expandedTokens) {
                const isAlias = !qTokens.includes(qt);
                const qtPhon = phoneticPtBr(qt);

                for (const cw of candidateWords) {
                    if (cw === qt) {
                        const s = isAlias ? 76 : 84;
                        if (s > bestTokenScore) {
                            bestTokenScore = s;
                            tokenReason = isAlias ? `apelido (${qt})` : `palavra exata (${cw})`;
                        }
                    } else if (cw.startsWith(qt) && qt.length >= 3) {
                        const s = isAlias ? 70 : 75;
                        if (s > bestTokenScore) {
                            bestTokenScore = s;
                            tokenReason = `prefixo (${cw})`;
                        }
                    } else if (qtPhon.length >= 3) {
                        const cwPhon = phoneticPtBr(cw);
                        if (cwPhon === qtPhon) {
                            if (74 > bestTokenScore) {
                                bestTokenScore = 74;
                                tokenReason = `aproximação fonética (${cw})`;
                            }
                        } else {
                            const maxDist = qtPhon.length >= 6 ? 2 : 1;
                            const dist = levenshtein(qtPhon, cwPhon);
                            if (dist <= maxDist) {
                                const s = dist === 1 ? 68 : 60;
                                if (s > bestTokenScore) {
                                    bestTokenScore = s;
                                    tokenReason = `grafia aproximada (${cw})`;
                                }
                            }
                        }
                    }
                }
            }

            if (bestTokenScore > score) {
                score = bestTokenScore;
                matchReason = tokenReason;
            }
        }

        if (score > 0) {
            hits.push({ person, score, matchReason });
        }
    }

    hits.sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        const wDiff = getRankWeight(a.person.rank) - getRankWeight(b.person.rank);
        if (wDiff !== 0) return wDiff;
        return (a.person.war_name || '').localeCompare(b.person.war_name || '', 'pt-BR');
    });

    return hits.slice(0, limit);
}
