export interface StatusObsRestriction {
    code: 'FERIAS' | 'AFASTAMENTO';
    reason: string;
}

/**
 * Avalia se a observação funcional (`status_obs`) do policial no Pecúlio indica
 * impedimento automático para escalas PJES/Diárias, alinhando o robô local ao MCP.
 */
export function evaluateStatusObsRestriction(
    statusObs?: string | null
): StatusObsRestriction | null {
    const rawObs = String(statusObs || '').trim();
    if (!rawObs) return null;

    const obsNorm = rawObs
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toUpperCase()
        .trim();

    if (!obsNorm || obsNorm === 'DISPONIVEL') return null;

    if (/\bINDISPONIVEL\b/.test(obsNorm) && /\bFERIAS\b/.test(obsNorm)) {
        return {
            code: 'FERIAS',
            reason: `Férias (observação do efetivo: ${rawObs})`,
        };
    }

    if (
        /\b(INDISPONIVEL|LICENCA|LTS|PSIQUIATRIC[OA]|AFASTAMENTO|AFASTADO|DECISAO JUDICIAL|BAIXADO|AGREGADO|CEDIDO|FERIAS)\b/.test(
            obsNorm
        )
    ) {
        return {
            code: obsNorm.includes('FERIAS') ? 'FERIAS' : 'AFASTAMENTO',
            reason: `Restrição no efetivo (${rawObs})`,
        };
    }

    return null;
}
