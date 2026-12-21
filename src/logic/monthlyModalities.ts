export const LEGACY_MODALITIES_MONTH = '2026-12';

export interface MonthlySchedulingRules {
    day_off_priority: 'none' | 'first' | 'second';
    spacing_rule: 'distribute' | 'consecutive';
    consecutive_max: number;
    force_driver_balance: boolean;
    diaria_pjes_proximity?: 'stick' | 'avoid' | 'none';
}

export const DEFAULT_SCHEDULING_RULES: MonthlySchedulingRules = {
    day_off_priority: 'first',
    spacing_rule: 'distribute',
    consecutive_max: 2,
    force_driver_balance: true,
    diaria_pjes_proximity: 'none',
};

const MONTH_ISO_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;

export function isValidMonthIso(value?: string | null): boolean {
    return typeof value === 'string' && MONTH_ISO_REGEX.test(value.trim());
}

/**
 * Normaliza o mês de referência de uma modalidade.
 * Registros legados sem `month_iso` pertencem a Dezembro/2026 (`2026-12`).
 */
export function resolveModalityMonth(monthIso?: string | null): string {
    const clean = String(monthIso || '').trim();
    return MONTH_ISO_REGEX.test(clean) ? clean : LEGACY_MODALITIES_MONTH;
}

export function getPreviousMonthIso(monthIso: string): string {
    const safe = resolveModalityMonth(monthIso);
    const [year, month] = safe.split('-').map(Number);
    const d = new Date(year, month - 2, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function formatMonthIsoLabel(monthIso: string): string {
    const safe = resolveModalityMonth(monthIso);
    const [year, month] = safe.split('-').map(Number);
    const raw = new Date(year, month - 1, 1).toLocaleString('pt-BR', {
        month: 'long',
        year: 'numeric',
    });
    return raw.charAt(0).toUpperCase() + raw.slice(1);
}

export function getDaysInMonthIso(monthIso: string): number {
    const safe = resolveModalityMonth(monthIso);
    const [year, month] = safe.split('-').map(Number);
    return new Date(year, month, 0).getDate();
}

export function parseAndValidateSpecificDays(
    raw: string,
    monthIso: string
): { valid: boolean; normalized: string; error?: string } {
    const cleaned = String(raw || '').trim();
    if (!cleaned) {
        return {
            valid: false,
            normalized: '',
            error: 'Informe ao menos um dia específico ou converta para dias da semana.',
        };
    }

    const maxDay = getDaysInMonthIso(monthIso);
    const tokens = cleaned
        .split(/[\s,;]+/)
        .map((t) => t.trim())
        .filter(Boolean);

    if (tokens.length === 0) {
        return {
            valid: false,
            normalized: '',
            error: 'Informe ao menos um dia específico válido.',
        };
    }

    const days = new Set<number>();
    for (const token of tokens) {
        if (!/^\d+$/.test(token)) {
            return {
                valid: false,
                normalized: '',
                error: `Valor inválido: "${token}". Use apenas números separados por vírgula (ex.: 5, 12, 19).`,
            };
        }
        const n = Number(token);
        if (n < 1 || n > maxDay) {
            return {
                valid: false,
                normalized: '',
                error: `Dia ${n} não existe em ${formatMonthIsoLabel(monthIso)} (máximo: ${maxDay}).`,
            };
        }
        days.add(n);
    }

    const sorted = Array.from(days).sort((a, b) => a - b);
    return {
        valid: true,
        normalized: sorted.join(','),
    };
}

export function schedulingRulesSettingKey(monthIso: string): string {
    return `scheduling_rules_${resolveModalityMonth(monthIso)}`;
}

export function resolveMonthlySchedulingRules(
    settings: Record<string, any> | null | undefined,
    monthIso: string
): {
    rules: MonthlySchedulingRules;
    source: 'month' | 'inherited' | 'default';
    inheritedFrom?: string;
} {
    const safeSettings = settings || {};
    const targetMonth = resolveModalityMonth(monthIso);
    const exactKey = schedulingRulesSettingKey(targetMonth);

    if (safeSettings[exactKey] && typeof safeSettings[exactKey] === 'object') {
        return {
            rules: { ...DEFAULT_SCHEDULING_RULES, ...safeSettings[exactKey] },
            source: 'month',
        };
    }

    const prevMonthKeys = Object.keys(safeSettings)
        .filter((k) => k.startsWith('scheduling_rules_'))
        .map((k) => k.replace('scheduling_rules_', ''))
        .filter((m) => MONTH_ISO_REGEX.test(m) && m < targetMonth)
        .sort((a, b) => b.localeCompare(a));

    if (prevMonthKeys.length > 0) {
        const inheritedMonth = prevMonthKeys[0];
        const inheritedData = safeSettings[schedulingRulesSettingKey(inheritedMonth)];
        if (inheritedData && typeof inheritedData === 'object') {
            return {
                rules: { ...DEFAULT_SCHEDULING_RULES, ...inheritedData },
                source: 'inherited',
                inheritedFrom: inheritedMonth,
            };
        }
    }

    if (safeSettings.scheduling_rules && typeof safeSettings.scheduling_rules === 'object') {
        return {
            rules: { ...DEFAULT_SCHEDULING_RULES, ...safeSettings.scheduling_rules },
            source: 'inherited',
            inheritedFrom: LEGACY_MODALITIES_MONTH,
        };
    }

    return {
        rules: { ...DEFAULT_SCHEDULING_RULES },
        source: 'default',
    };
}
