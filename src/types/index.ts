export interface Person {
    id: string;
    full_name: string | null;
    id_number: string;
    rank: string;
    war_name: string;
    role: string | null;
    is_volunteer: number;
    quota_limit: number;
    is_diaria_volunteer: number;
    diaria_quota_limit: number;
    // P1 Status Fields
    current_status: string;
    status_start_date: string | null;
    status_end_date: string | null;
    status_obs: string | null;
    // SS-TRANS Fields
    is_driver: number;
    cnh_number: string | null;
    cnh_category: string | null;
    cnh_validity: string | null;
    driver_bi_designation?: string | null;
    ccve_status?: 'ATIVO' | 'VENCIDO' | 'NAO_TEM' | 'DESCONHECIDO' | '' | null;
    ccve_validity?: string | null;
    is_active?: boolean;
    // External OME Fields (somente PJES & Diárias)
    is_external?: boolean;
    origin_ome?: string | null;
    phone?: string | null;
    notes?: string | null;
}

export interface P1Vacation {
    id: string;
    personnel_id: string;
    year: number;
    month: number;
}

export interface P1Absence {
    id: string;
    personnel_id: string;
    type: string;
    start_date: string;
    end_date: string | null;
    observations: string | null;
}

export type DriverRequirement = 0 | 1 | 2;

/**
 * Normaliza a exigência de motorista de uma modalidade:
 * 0 = não obrigatório, 1 = pelo menos 1 motorista, 2 = todos motoristas.
 */
export function normalizeDriverRequirement(value: unknown): DriverRequirement {
    if (value === 2 || value === '2') return 2;
    if (value === 1 || value === '1' || value === true) return 1;
    return 0;
}

export type TargetGroupMode = 'NONE' | 'PRIORITY' | 'EXCLUSIVE';
export type TargetGroup = 'ALL' | 'EXPEDIENTE' | 'OPERACIONAL' | 'OFICIAIS';

export function normalizeTargetGroupMode(value: unknown): TargetGroupMode {
    if (value === 'PRIORITY' || value === 'EXCLUSIVE') return value;
    return 'NONE';
}

export function normalizeTargetGroup(value: unknown): TargetGroup {
    if (value === 'EXPEDIENTE' || value === 'OPERACIONAL' || value === 'OFICIAIS') return value;
    return 'ALL';
}

/** Normaliza título de serviço da escala ordinária para comparação consistente entre meses. */
export function normalizeServiceTitle(title: string): string {
    return (title || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toUpperCase()
        .trim()
        .replace(/\s+/g, ' ');
}

export function normalizeTargetServiceTitles(value: unknown): string[] {
    if (!Array.isArray(value)) return [];
    const unique: string[] = [];
    const seen = new Set<string>();
    for (const item of value) {
        const clean = normalizeServiceTitle(String(item || ''));
        if (!clean || seen.has(clean)) continue;
        seen.add(clean);
        unique.push(clean);
        if (unique.length >= 30) break;
    }
    return unique;
}

export type ScheduleBlockReason =
    | 'BLOQUEIO_MANUAL'
    | 'PERMUTA_ENTRA'
    | 'PERMUTA_SAI'
    | 'INDISPONIVEL_PM';

export type ScheduleBlockSource = 'ADMIN' | 'PM_SELF';

export interface ScheduleBlock {
    id: string;
    personnel_id: string;
    date_iso: string;
    reason: ScheduleBlockReason;
    source: ScheduleBlockSource;
    note?: string | null;
}

export interface ShiftType {
    id: string;
    month_iso?: string;
    name: string;
    abbreviation: string;
    start_time: string;
    end_time: string;
    color: string;
    // Robot Rules
    personnel_count?: number; // Qtd de PMs por turno
    /** 0 = não obrigatório, 1 = pelo menos 1 motorista, 2 = todos motoristas */
    requires_driver?: DriverRequirement | number;
    days_mask?: string; // "1,2,3,4,5"
    specific_days?: string | null; // "1,15,30"
    custom_quota_limit?: number;
    /** Regra de grupo-alvo da modalidade: NONE | PRIORITY | EXCLUSIVE */
    target_group_mode?: TargetGroupMode;
    /** Grupo-alvo da escala ordinária: ALL | EXPEDIENTE | OPERACIONAL | OFICIAIS */
    target_group?: TargetGroup;
    /** Lista opcional de títulos de serviços ordinários normalizados (vazio = global no grupo) */
    target_service_titles?: string[];
}

export interface ShiftTarget {
    shift_type_id: string;
    date_iso: string;
    target_count: number;
}

export interface DiariaType {
    id: string;
    month_iso?: string;
    name: string;
    abbreviation: string;
    color: string;
    value?: number;
    start_time?: string;
    end_time?: string;
    // Robot Rules (Same structure as ShiftType)
    personnel_count?: number;
    /** 0 = não obrigatório, 1 = pelo menos 1 motorista, 2 = todos motoristas */
    requires_driver?: DriverRequirement | number;
    days_mask?: string;
    specific_days?: string | null;
    custom_quota_limit?: number;
    /** Regra de grupo-alvo da modalidade: NONE | PRIORITY | EXCLUSIVE */
    target_group_mode?: TargetGroupMode;
    /** Grupo-alvo da escala ordinária: ALL | EXPEDIENTE | OPERACIONAL | OFICIAIS */
    target_group?: TargetGroup;
    /** Lista opcional de títulos de serviços ordinários normalizados (vazio = global no grupo) */
    target_service_titles?: string[];
}

export interface DiariaSchedule {
    id: string;
    personnel_id: string;
    date_iso: string;
    type_id: string;
}

export type ScheduleMap = Record<string, string>;

export const RANK_ORDER: Record<string, number> = {
    'CEL': 1,
    'TEN. CEL': 2, 'TEN CEL': 2, 'TCEL': 2,
    'MAJ': 3,
    'CAP': 4,
    '1 TEN': 5, '1º TEN': 5, '1TEN': 5,
    '2 TEN': 6, '2º TEN': 6, '2TEN': 6,
    'ASP': 7, 'ASP OF': 7,
    'SUB TEN': 8, 'ST': 8, 'SUBTEN': 8,
    '1 SGT': 9, '1º SGT': 9, '1SGT': 9,
    '2 SGT': 10, '2º SGT': 10, '2SGT': 10,
    '3 SGT': 11, '3º SGT': 11, '3SGT': 11,
    'CB': 12, 'CABO': 12,
    'SD': 13, 'SD 1C': 13, 'SD 2C': 13, 'AL SD': 13, 'SD PM': 13,
};

export const getRankWeight = (rank: string) => {
    const r = rank.toUpperCase().trim();
    return RANK_ORDER[r] || 99;
};

// --- Tipos para Escalas Ordinárias (P1) ---

export type RosterRole = 'CMD' | 'MOTORISTA' | 'PATRULHEIRO' | 'GUARDA' | 'PERMANÊNCIA' | 'EXPED' | 'FISCAL' | 'RONDA' | '08h às 20h' | '20h às 08h' | '08h às 08h' | '';

export interface RosterAssignment {
    id: string;
    line_id: string;
    personnel_id: string | null;
    role: RosterRole;
    sort_order: number;
    // Campos auxiliares (joins)
    rank?: string;
    matricula?: string;
    war_name?: string;
}

export interface RosterLine {
    id: string;
    block_id: string;
    days: string; // Armazenado como "1,2,5,9"
    assignments: RosterAssignment[];
}

export interface ServiceBlock {
    id: string;
    roster_id: string; // YYYY-MM
    type: 'OPERACIONAL' | 'EXPEDIENTE' | 'OFICIAIS';
    title: string;
    shift_pattern: string;
    shift_time: string;
    sort_order: number;
    roster_lines: RosterLine[];
}

export interface MonthlyRoster {
    id: string; // YYYY-MM
    services: ServiceBlock[];
}

// --- Tab System Types ---

export type TabType =
    | 'dashboard'
    | 'system-alerts'
    | 'pjes-grade'
    | 'pjes-central'
    | 'pjes-volunteers'
    | 'pjes-permutas'
    | 'pjes-external'
    | 'pjes-modalities'
    | 'pjes-rules'
    | 'pjes-compliance'
    | 'pjes-report'
    | 'diaria-report'
    | 'p1-dashboard'
    | 'p1-peculio'
    | 'p1-vacations'
    | 'p1-absences'
    | 'p1-roster'
    | 'p1-public-scales'
    | 'boletim'
    | 'report-settings'
    | 'drivers'
    | 'fleet'
    | 'force-map'
    | 'general-reports'
    | 'financial'
    | 'settings'
    | 'master-trash'
    | 'master-audit'
    | 'master-users'
    | 'master-mcp';

export interface Tab {
    id: string;
    type: TabType;
    title: string;
    data?: any;
    icon?: string;
}

// --- Robot & Scheduling Logic ---

export interface RobotWeights {
    // Nivelamento e Cotas
    general_leveling: number;      // Padrão: -100 (Penalidade por escala já feita)
    quota_hunger: number;          // Padrão: +10 (Bônus por vaga remanescente no limite)

    // Ciclo de Trabalho (Folgas P1)
    day_off_first: number;         // Padrão: +500 (Bônus para 1º dia de folga)
    day_off_second: number;        // Padrão: +500 (Bônus para 2º dia de folga)
    spacing_penalty: number;       // Padrão: -1000 (Penalidade para dias seguidos no modo relaxado)
    consecutive_bonus: number;     // Padrão: +300 (Bônus para manter sequência se solicitado)

    // Especialidades
    driver_required: number;       // Padrão: +1000 (Urgência de motorista em vaga CNH)
    driver_preservation: number;   // Padrão: -500 (Penalidade para motorista em vaga comum)

    // Preferências e Geografia
    location_match: number;        // Padrão: +1500 (Bônus para cidade equivalente)
    proximity_match: number;       // Padrão: +2500 (Bônus para stick/avoid)
    night_shift_penalty: number;   // Padrão: -500 (Penalidade por turno noturno já acumulado)
}

export interface SchedulingRules {
    day_off_priority: 'first' | 'last' | 'second' | 'none';
    spacing_rule: 'distribute' | 'consecutive';
    consecutive_max: number;
    force_driver_balance: boolean;
    diaria_pjes_proximity?: 'stick' | 'avoid' | 'none';
    allow_office_conflict?: boolean;
    weights?: RobotWeights; // Opcional, se não vier usa o fallback
}

export * from './fleet';
export * from './permuta';
export * from './mcp';

