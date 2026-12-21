export type DriverRequirement = 0 | 1 | 2;
export type TargetGroupMode = 'NONE' | 'PRIORITY' | 'EXCLUSIVE';
export type TargetGroup = 'ALL' | 'EXPEDIENTE' | 'OPERACIONAL' | 'OFICIAIS';
export type ScheduleBlockReason =
    | 'BLOQUEIO_MANUAL'
    | 'PERMUTA_ENTRA'
    | 'PERMUTA_SAI'
    | 'INDISPONIVEL_PM';
export type ScheduleBlockSource = 'ADMIN' | 'PM_SELF';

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
    current_status: string;
    status_start_date: string | null;
    status_end_date: string | null;
    status_obs: string | null;
    is_driver: number;
    cnh_number: string | null;
    cnh_category: string | null;
    cnh_validity: string | null;
    driver_bi_designation?: string | null;
    ccve_status?: 'ATIVO' | 'VENCIDO' | 'NAO_TEM' | 'DESCONHECIDO' | '' | null;
    ccve_validity?: string | null;
    is_active?: boolean;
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

export interface RosterAssignment {
    id: string;
    line_id: string;
    personnel_id: string | null;
    role: string;
    sort_order: number;
}

export interface RosterLine {
    id: string;
    block_id: string;
    days: string;
    assignments: RosterAssignment[];
}

export interface ServiceBlock {
    id: string;
    roster_id: string;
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

export interface ShiftType {
    id: string;
    month_iso?: string;
    name: string;
    abbreviation: string;
    start_time: string;
    end_time: string;
    color: string;
    personnel_count?: number;
    requires_driver?: DriverRequirement | number;
    days_mask?: string;
    specific_days?: string | null;
    custom_quota_limit?: number;
    target_group_mode?: TargetGroupMode;
    target_group?: TargetGroup;
    target_service_titles?: string[];
}

export interface DiariaType {
    id: string;
    month_iso?: string;
    name: string;
    abbreviation: string;
    color: string;
    start_time?: string;
    end_time?: string;
    value?: number;
    personnel_count?: number;
    requires_driver?: DriverRequirement | number;
    days_mask?: string;
    specific_days?: string | null;
    custom_quota_limit?: number;
    target_group_mode?: TargetGroupMode;
    target_group?: TargetGroup;
    target_service_titles?: string[];
}

export interface ScheduleDoc {
    id: string;
    personnel: string;
    date_iso: string;
    shift_code: string;
}

export interface DiariaScheduleDoc {
    id: string;
    personnel: string;
    date_iso: string;
    diaria_type: string;
}

export interface ScheduleBlock {
    id: string;
    personnel_id: string;
    date_iso: string;
    reason: ScheduleBlockReason;
    source: ScheduleBlockSource;
    note?: string | null;
}

export interface PjesVolunteerDoc {
    id: string;
    personnel: string;
    month_iso: string;
    is_volunteer: number;
    quota_limit: number;
    is_diaria_volunteer: number;
    diaria_quota_limit: number;
}

export interface Vehicle {
    id: string;
    prefix: string;
    plate: string;
    model: string;
    vehicle_type?: 'VIATURA' | 'MOTOCICLETA' | 'APOIO';
    year?: string;
    sector?: string;
    ownership?: 'PROPRIA' | 'LOCADA';
    rental_company_id?: string;
    rental_company_name?: string;
    status: 'DISPONIVEL' | 'EM_USO' | 'MANUTENCAO' | 'BAIXADA';
    km: number;
    fuel_level: string;
    oil_change_interval_km?: number;
    oil_change_interval_months?: number;
    last_oil_change_km?: number;
    last_oil_change_date?: string;
    maintenance_since?: string;
    maintenance_reason?: string;
    notes?: string;
    assigned_driver_ids?: string[];
    is_active: boolean;
}

export interface AuditLogPayload {
    collection_name: string;
    record_id: string;
    action: 'create' | 'update' | 'delete';
    old_data: unknown;
    new_data: unknown;
    admin_id: string;
    admin_name: string;
    expand?: Record<string, unknown>;
    created: string;
}

export type ConflictCode =
    | 'FERIAS'
    | 'AFASTAMENTO'
    | 'ORDINARIA_OPERACIONAL'
    | 'EXPEDIENTE_SOBREPOSICAO'
    | 'BLOQUEIO_PERMUTA'
    | 'DUPLICIDADE_PJES'
    | 'DUPLICIDADE_DIARIA'
    | 'COTA_ESTOURADA'
    | 'NAO_VOLUNTARIO'
    | 'EXIGE_MOTORISTA'
    | 'CNH_VENCIDA';

export interface ConflictItem {
    code: ConflictCode;
    message: string;
}

export type McpTokenScope = 'read' | 'tropa_read' | 'pjes_write' | 'pjes_modalities';

export interface McpTokenDoc {
    id: string;
    user_uid: string;
    user_name: string;
    user_email: string;
    label: string;
    token_hash: string;
    token_preview: string;
    scopes: McpTokenScope[];
    is_active: boolean;
    created_at: string;
    created_by: string;
    revoked_at?: string | null;
    last_used_at?: string | null;
    usage_count?: number;
}

export interface McpActorContext {
    kind: 'master_env' | 'user_token';
    tokenId: string;
    adminId: string;
    adminName: string;
    userUid?: string;
    userEmail?: string;
    scopes: Set<McpTokenScope>;
}

export function normalizeTargetGroupMode(value: unknown): TargetGroupMode {
    if (value === 'PRIORITY' || value === 'EXCLUSIVE') return value;
    return 'NONE';
}

export function normalizeTargetGroup(value: unknown): TargetGroup {
    if (value === 'EXPEDIENTE' || value === 'OPERACIONAL' || value === 'OFICIAIS') {
        return value;
    }
    return 'ALL';
}

export function normalizeTargetServiceTitles(value: unknown): string[] {
    if (!Array.isArray(value)) return [];
    const unique: string[] = [];
    const seen = new Set<string>();
    for (const item of value) {
        const clean = String(item || '')
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toUpperCase()
            .trim()
            .replace(/\s+/g, ' ');
        if (!clean || seen.has(clean)) continue;
        seen.add(clean);
        unique.push(clean);
        if (unique.length >= 30) break;
    }
    return unique;
}

export function normalizeDriverRequirement(value: unknown): DriverRequirement {
    if (value === 2 || value === '2') return 2;
    if (value === 1 || value === '1' || value === true) return 1;
    return 0;
}

const RANK_ORDER: Record<string, number> = {
    CEL: 1,
    'TEN. CEL': 2,
    'TEN CEL': 2,
    TCEL: 2,
    MAJ: 3,
    CAP: 4,
    '1 TEN': 5,
    '1º TEN': 5,
    '1TEN': 5,
    '2 TEN': 6,
    '2º TEN': 6,
    '2TEN': 6,
    ASP: 7,
    'ASP OF': 7,
    'SUB TEN': 8,
    ST: 8,
    SUBTEN: 8,
    '1 SGT': 9,
    '1º SGT': 9,
    '1SGT': 9,
    '2 SGT': 10,
    '2º SGT': 10,
    '2SGT': 10,
    '3 SGT': 11,
    '3º SGT': 11,
    '3SGT': 11,
    CB: 12,
    CABO: 12,
    SD: 13,
    'SD 1C': 13,
    'SD 2C': 13,
    'AL SD': 13,
    'SD PM': 13,
};

export function getRankWeight(rank: string): number {
    const r = String(rank || '').toUpperCase().trim();
    return RANK_ORDER[r] || 99;
}
