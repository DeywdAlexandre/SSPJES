export type GradeColorSlot =
    | 'EXPEDIENTE'
    | 'GRADUADO_OPERACOES'
    | 'MOTORISTA_CMT_SUBCMT'
    | 'MALHAS_DA_LEI'
    | 'GATI'
    | 'GT_DIA_1'
    | 'GT_DIA_2'
    | 'GT_DIA_3'
    | 'GT_DIA_4'
    | 'NO_ROSTER'
    | 'EXTERNAL';

export interface GradeDisplayConfig {
    showGroupDividers: boolean;
    showGroupColors: boolean;
    groupColors: Record<GradeColorSlot, string>;
    updatedAt?: number;
}

export interface GradeGroupColorMeta {
    slot: GradeColorSlot;
    label: string;
    description: string;
    section: 'PRINCIPAIS' | 'GTS' | 'OUTROS';
}

export const GRADE_DISPLAY_STORAGE_KEY = 'pmpe_pjes_grade_display';
export const GRADE_DISPLAY_SETTINGS_KEY = 'pjes_grade_display';
export const GRADE_DISPLAY_EVENT = 'pmpe:grade-display-changed';

export const DEFAULT_GRADE_GROUP_COLORS: Record<GradeColorSlot, string> = {
    EXPEDIENTE: '#3b82f6',
    GRADUADO_OPERACOES: '#f59e0b',
    MOTORISTA_CMT_SUBCMT: '#06b6d4',
    MALHAS_DA_LEI: '#ec4899',
    GATI: '#ef4444',
    GT_DIA_1: '#10b981',
    GT_DIA_2: '#14b8a6',
    GT_DIA_3: '#84cc16',
    GT_DIA_4: '#6366f1',
    NO_ROSTER: '#64748b',
    EXTERNAL: '#8b5cf6',
};

export const DEFAULT_GRADE_DISPLAY_CONFIG: GradeDisplayConfig = {
    showGroupDividers: true,
    showGroupColors: true,
    groupColors: { ...DEFAULT_GRADE_GROUP_COLORS },
};

export const GRADE_COLOR_PRESETS: string[] = [
    '#3b82f6',
    '#06b6d4',
    '#0ea5e9',
    '#6366f1',
    '#8b5cf6',
    '#ec4899',
    '#ef4444',
    '#f97316',
    '#f59e0b',
    '#84cc16',
    '#10b981',
    '#64748b',
];

export const GRADE_GROUP_COLOR_META: GradeGroupColorMeta[] = [
    {
        slot: 'EXPEDIENTE',
        label: 'Expediente',
        description: 'Efetivo administrativo e expediente ordinário.',
        section: 'PRINCIPAIS',
    },
    {
        slot: 'GRADUADO_OPERACOES',
        label: 'Graduados de Operações',
        description: 'Graduados de operações (Grad. Op.).',
        section: 'PRINCIPAIS',
    },
    {
        slot: 'MOTORISTA_CMT_SUBCMT',
        label: 'Motoristas, Comando e Subcomando',
        description: 'Comando, subcomando e motoristas vinculados.',
        section: 'PRINCIPAIS',
    },
    {
        slot: 'MALHAS_DA_LEI',
        label: 'Malhas da Lei',
        description: 'Equipe Malhas da Lei.',
        section: 'PRINCIPAIS',
    },
    {
        slot: 'GATI',
        label: 'GATI',
        description: 'Grupo de Apoio Tático Itinerante.',
        section: 'PRINCIPAIS',
    },
    {
        slot: 'GT_DIA_1',
        label: 'GTs — Dia 1 (ciclo)',
        description: 'GTs com primeiro serviço nos dias 1, 5, 9...',
        section: 'GTS',
    },
    {
        slot: 'GT_DIA_2',
        label: 'GTs — Dia 2 (ciclo)',
        description: 'GTs com primeiro serviço nos dias 2, 6, 10...',
        section: 'GTS',
    },
    {
        slot: 'GT_DIA_3',
        label: 'GTs — Dia 3 (ciclo)',
        description: 'GTs com primeiro serviço nos dias 3, 7, 11...',
        section: 'GTS',
    },
    {
        slot: 'GT_DIA_4',
        label: 'GTs — Dia 4 (ciclo)',
        description: 'GTs com primeiro serviço nos dias 4, 8, 12...',
        section: 'GTS',
    },
    {
        slot: 'NO_ROSTER',
        label: 'Sem Escala Ordinária',
        description: 'Orgânicos sem escala ordinária lançada no mês.',
        section: 'OUTROS',
    },
    {
        slot: 'EXTERNAL',
        label: 'Efetivo Externo (Outras OMEs)',
        description: 'Policiais cedidos de outras OMEs.',
        section: 'OUTROS',
    },
];

const HEX_COLOR_RE = /^#([0-9a-fA-F]{6})$/;

export function isValidHexColor(value: unknown): value is string {
    return typeof value === 'string' && HEX_COLOR_RE.test(value.trim());
}

export function normalizeGradeDisplayConfig(raw: unknown): GradeDisplayConfig {
    const source = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
    const rawColors =
        source.groupColors && typeof source.groupColors === 'object'
            ? (source.groupColors as Record<string, unknown>)
            : {};

    const groupColors: Record<GradeColorSlot, string> = { ...DEFAULT_GRADE_GROUP_COLORS };
    for (const slot of Object.keys(DEFAULT_GRADE_GROUP_COLORS) as GradeColorSlot[]) {
        const candidate = rawColors[slot];
        if (isValidHexColor(candidate)) {
            groupColors[slot] = candidate.trim().toLowerCase();
        }
    }

    const updatedAt =
        typeof source.updatedAt === 'number' && Number.isFinite(source.updatedAt)
            ? source.updatedAt
            : undefined;

    return {
        showGroupDividers:
            typeof source.showGroupDividers === 'boolean'
                ? source.showGroupDividers
                : DEFAULT_GRADE_DISPLAY_CONFIG.showGroupDividers,
        showGroupColors:
            typeof source.showGroupColors === 'boolean'
                ? source.showGroupColors
                : DEFAULT_GRADE_DISPLAY_CONFIG.showGroupColors,
        groupColors,
        ...(updatedAt !== undefined ? { updatedAt } : {}),
    };
}

export function hexToRgba(hex: string, alpha: number): string {
    const safeHex = isValidHexColor(hex) ? hex.trim() : '#64748b';
    const r = parseInt(safeHex.slice(1, 3), 16);
    const g = parseInt(safeHex.slice(3, 5), 16);
    const b = parseInt(safeHex.slice(5, 7), 16);
    const clampedAlpha = Math.max(0, Math.min(1, alpha));
    return `rgba(${r}, ${g}, ${b}, ${clampedAlpha})`;
}

export function getGtDayColorSlot(firstDay: number): GradeColorSlot {
    const safeDay = Number.isInteger(firstDay) && firstDay > 0 ? firstDay : 1;
    const mod = ((safeDay - 1) % 4) + 1;
    return `GT_DIA_${mod}` as GradeColorSlot;
}

export function loadLocalGradeDisplayConfig(): GradeDisplayConfig {
    if (typeof window === 'undefined') {
        return {
            ...DEFAULT_GRADE_DISPLAY_CONFIG,
            groupColors: { ...DEFAULT_GRADE_GROUP_COLORS },
        };
    }
    try {
        const raw = window.localStorage.getItem(GRADE_DISPLAY_STORAGE_KEY);
        if (!raw) {
            return {
                ...DEFAULT_GRADE_DISPLAY_CONFIG,
                groupColors: { ...DEFAULT_GRADE_GROUP_COLORS },
            };
        }
        return normalizeGradeDisplayConfig(JSON.parse(raw));
    } catch {
        return {
            ...DEFAULT_GRADE_DISPLAY_CONFIG,
            groupColors: { ...DEFAULT_GRADE_GROUP_COLORS },
        };
    }
}

export function saveLocalGradeDisplayConfig(config: GradeDisplayConfig): GradeDisplayConfig {
    const normalized = normalizeGradeDisplayConfig(config);
    if (typeof window !== 'undefined') {
        try {
            window.localStorage.setItem(GRADE_DISPLAY_STORAGE_KEY, JSON.stringify(normalized));
        } catch {
            // Ignora falha de quota/acesso ao localStorage
        }
        window.dispatchEvent(
            new CustomEvent<GradeDisplayConfig>(GRADE_DISPLAY_EVENT, { detail: normalized })
        );
    }
    return normalized;
}
