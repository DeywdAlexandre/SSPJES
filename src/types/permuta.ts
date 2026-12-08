export type PermutaCampaignStatus = 'OPEN' | 'CLOSED';

export interface PermutaCampaignVolunteer {
    personnel_id: string;
    rank: string;
    war_name: string;
    /** Hash SHA-256 da matrícula completa (apenas dígitos) */
    id_hash_full: string;
    /** Hash SHA-256 dos últimos 4 dígitos da matrícula */
    id_hash_last4: string;
    /** Dias travados pela Escala Ordinária 24h no mês (1..31) */
    ordinary_days: number[];
    /** Dias com serviço de Expediente no mês (1..31) */
    office_days: number[];
    /** Indica policial externo de outra OME */
    is_external?: boolean;
    origin_ome?: string | null;
}

export interface PermutaCampaign {
    id: string;
    month_iso: string;
    status: PermutaCampaignStatus;
    collect_permutas: boolean;
    collect_ops: boolean;
    ops_max_quota: number;
    volunteer_ids: string[];
    volunteers: PermutaCampaignVolunteer[];
    created_at?: string;
    updated_at?: string;
}

export interface PermutaSubmission {
    id: string;
    campaign_token: string;
    personnel_id: string;
    rank: string;
    war_name: string;
    /** Dias do mês marcados com X de permuta (1..31) */
    permuta_days: number[];
    no_permutas: boolean;
    /** Voluntariado OPS (Diárias) informado pela tropa */
    ops_volunteer?: boolean | null;
    ops_quota?: number | null;
    ops_applied_at?: string | null;
    ops_applied_volunteer?: boolean | null;
    ops_applied_quota?: number | null;
    submitted_at: string;
    applied_at?: string | null;
    applied_days?: number[] | null;
    updated_by_admin?: boolean;
    updated_at?: string;
}
