import { NAV_GROUPS } from '../components/layout/navConfig';

export type AccessLevel = 'none' | 'view' | 'edit';

export type TabPermissionKey =
    | 'dashboard'
    | 'force-map'
    | 'p1-dashboard'
    | 'p1-peculio'
    | 'p1-vacations'
    | 'p1-absences'
    | 'p1-roster'
    | 'pjes-grade'
    | 'pjes-volunteers'
    | 'pjes-permutas'
    | 'pjes-modalities'
    | 'pjes-rules'
    | 'pjes-compliance'
    | 'pjes-outputs'
    | 'boletim'
    | 'p1-public-scales'
    | 'report-settings'
    | 'drivers'
    | 'fleet'
    | 'financial'
    | 'general-reports'
    | 'settings';

export type TabPermissionsMap = Record<TabPermissionKey, AccessLevel>;

export interface PermissionItemMeta {
    key: TabPermissionKey;
    label: string;
    supportsEdit: boolean;
    hint?: string;
}

export interface PermissionGroupMeta {
    id: string;
    label: string;
    items: PermissionItemMeta[];
}

export const PERMISSION_GROUPS: PermissionGroupMeta[] = [
    {
        id: 'overview',
        label: 'Visão Geral',
        items: [
            { key: 'dashboard', label: 'Dashboard', supportsEdit: false },
            { key: 'force-map', label: 'Mapa de Força', supportsEdit: false },
        ],
    },
    {
        id: 'p1',
        label: 'P1 — Pessoal',
        items: [
            { key: 'p1-dashboard', label: 'Painel P1', supportsEdit: false },
            { key: 'p1-peculio', label: 'Pecúlio (RH)', supportsEdit: true },
            { key: 'p1-vacations', label: 'Plano de Férias', supportsEdit: true },
            { key: 'p1-absences', label: 'Afastamentos', supportsEdit: true },
            { key: 'p1-roster', label: 'Escalas Ordinárias', supportsEdit: true },
        ],
    },
    {
        id: 'pjes',
        label: 'PJES & Diárias',
        items: [
            { key: 'pjes-grade', label: 'Grade PJES & Diárias', supportsEdit: true },
            { key: 'pjes-volunteers', label: 'Voluntários & Cotas', supportsEdit: true },
            {
                key: 'pjes-permutas',
                label: 'Coleta OPS & Permutas',
                supportsEdit: true,
                hint: 'Link externo para voluntariado OPS (Diárias) e permutas',
            },
            { key: 'pjes-modalities', label: 'Modalidades', supportsEdit: true },
            { key: 'pjes-rules', label: 'Regras do Robô', supportsEdit: true },
            { key: 'pjes-compliance', label: 'Conferência de Cotas', supportsEdit: false },
            {
                key: 'pjes-outputs',
                label: 'Saídas por Modalidade',
                supportsEdit: false,
                hint: 'Relatórios de impressão PJES e Diárias',
            },
        ],
    },
    {
        id: 'publications',
        label: 'Publicações & BI',
        items: [
            { key: 'boletim', label: 'Boletins Internos', supportsEdit: true },
            { key: 'p1-public-scales', label: 'Escalas Públicas P1', supportsEdit: false },
            { key: 'report-settings', label: 'Modelos de Saída', supportsEdit: true },
        ],
    },
    {
        id: 'sstrans',
        label: 'SS-TRANS & Relatórios',
        items: [
            { key: 'drivers', label: 'Motoristas (CNH)', supportsEdit: true },
            { key: 'fleet', label: 'Gestão de Frota', supportsEdit: true },
            { key: 'financial', label: 'Financeiro', supportsEdit: true },
            { key: 'general-reports', label: 'Relatórios Gerais', supportsEdit: false },
        ],
    },
    {
        id: 'system',
        label: 'Sistema',
        items: [
            {
                key: 'settings',
                label: 'Configurações',
                supportsEdit: true,
                hint: 'Ver libera tema local; Editar libera heurísticas e backup',
            },
        ],
    },
];

export const ALL_PERMISSION_ITEMS: PermissionItemMeta[] = PERMISSION_GROUPS.flatMap((g) => g.items);

export const MASTER_ONLY_TABS = new Set(['master-users', 'master-mcp', 'master-trash', 'master-audit']);

const TAB_ALIASES: Record<string, TabPermissionKey> = {
    dashboard: 'dashboard',
    'system-alerts': 'dashboard',
    'force-map': 'force-map',
    'p1-dashboard': 'p1-dashboard',
    p1: 'p1-dashboard',
    'p1-peculio': 'p1-peculio',
    personnel: 'p1-peculio',
    rh: 'p1-peculio',
    'p1-vacations': 'p1-vacations',
    'p1-absences': 'p1-absences',
    'p1-roster': 'p1-roster',
    'pjes-grade': 'pjes-grade',
    'pjes-central': 'pjes-grade',
    pjes: 'pjes-grade',
    'pjes-volunteers': 'pjes-volunteers',
    'pjes-external': 'pjes-volunteers',
    'pjes-permutas': 'pjes-permutas',
    'pjes-modalities': 'pjes-modalities',
    'pjes-rules': 'pjes-rules',
    'pjes-compliance': 'pjes-compliance',
    'pjes-outputs': 'pjes-outputs',
    'pjes-report': 'pjes-outputs',
    'diaria-report': 'pjes-outputs',
    boletim: 'boletim',
    'boletim-interno': 'boletim',
    'p1-public-scales': 'p1-public-scales',
    'p1-public': 'p1-public-scales',
    'report-settings': 'report-settings',
    drivers: 'drivers',
    fleet: 'fleet',
    financial: 'financial',
    'general-reports': 'general-reports',
    settings: 'settings',
};

export function createEmptyPermissions(): TabPermissionsMap {
    const map = {} as TabPermissionsMap;
    for (const item of ALL_PERMISSION_ITEMS) {
        map[item.key] = 'none';
    }
    return map;
}

export function createFullPermissions(): TabPermissionsMap {
    const map = {} as TabPermissionsMap;
    for (const item of ALL_PERMISSION_ITEMS) {
        map[item.key] = item.supportsEdit ? 'edit' : 'view';
    }
    return map;
}

function normalizeAccessLevel(raw: unknown, supportsEdit: boolean): AccessLevel {
    if (raw === 'edit') return supportsEdit ? 'edit' : 'view';
    if (raw === 'view') return 'view';
    return 'none';
}

export function normalizePermissionsMap(rawMap: Record<string, unknown> | undefined | null): TabPermissionsMap {
    const map = createEmptyPermissions();
    if (!rawMap || typeof rawMap !== 'object') return map;

    for (const item of ALL_PERMISSION_ITEMS) {
        map[item.key] = normalizeAccessLevel(rawMap[item.key], item.supportsEdit);
    }
    return map;
}

export interface PermissionSubject {
    is_master?: boolean;
    module_p1?: boolean;
    module_pjes?: boolean;
    module_sstran?: boolean;
    permissions?: Partial<TabPermissionsMap> | Record<string, unknown> | null;
}

/**
 * Resolve o mapa efetivo de permissões de um usuário.
 * - Master: acesso total.
 * - Usuário com `permissions`: usa exatamente o mapa salvo.
 * - Usuário legado (sem `permissions`): libera apenas módulos legados marcados.
 */
export function resolveUserPermissions(subject: PermissionSubject | null | undefined): TabPermissionsMap {
    if (!subject) return createEmptyPermissions();
    if (subject.is_master) return createFullPermissions();

    if (subject.permissions && typeof subject.permissions === 'object') {
        return normalizePermissionsMap(subject.permissions as Record<string, unknown>);
    }

    const legacy = createEmptyPermissions();
    if (subject.module_p1) {
        legacy.dashboard = 'view';
        legacy['force-map'] = 'view';
        legacy['p1-dashboard'] = 'view';
        legacy['p1-peculio'] = 'edit';
        legacy['p1-vacations'] = 'edit';
        legacy['p1-absences'] = 'edit';
        legacy['p1-roster'] = 'edit';
        legacy.boletim = 'edit';
        legacy['p1-public-scales'] = 'view';
        legacy['report-settings'] = 'edit';
        legacy['general-reports'] = 'view';
    }
    if (subject.module_pjes) {
        legacy.dashboard = 'view';
        legacy['force-map'] = 'view';
        legacy['pjes-grade'] = 'edit';
        legacy['pjes-volunteers'] = 'edit';
        legacy['pjes-permutas'] = 'edit';
        legacy['pjes-modalities'] = 'edit';
        legacy['pjes-rules'] = 'edit';
        legacy['pjes-compliance'] = 'view';
        legacy['pjes-outputs'] = 'view';
        legacy.financial = 'edit';
        legacy['general-reports'] = 'view';
    }
    if (subject.module_sstran) {
        legacy.dashboard = 'view';
        legacy['force-map'] = 'view';
        legacy.drivers = 'edit';
        legacy.fleet = 'edit';
    }
    return legacy;
}

export function deriveLegacyModules(permissions: TabPermissionsMap) {
    const isP1Edit = (k: TabPermissionKey) => permissions[k] === 'edit';
    const isPjesEdit = (k: TabPermissionKey) => permissions[k] === 'edit';

    return {
        module_p1:
            isP1Edit('p1-peculio') ||
            isP1Edit('p1-vacations') ||
            isP1Edit('p1-absences') ||
            isP1Edit('p1-roster') ||
            isP1Edit('boletim') ||
            isP1Edit('report-settings'),
        module_pjes:
            isPjesEdit('pjes-grade') ||
            isPjesEdit('pjes-volunteers') ||
            isPjesEdit('pjes-permutas') ||
            isPjesEdit('pjes-modalities') ||
            isPjesEdit('pjes-rules') ||
            isPjesEdit('financial'),
        module_sstran: isP1Edit('drivers') || isP1Edit('fleet'),
    };
}

export function normalizeTabTypeToPermissionKey(tabType: string): TabPermissionKey | 'master' | null {
    if (MASTER_ONLY_TABS.has(tabType)) return 'master';
    return TAB_ALIASES[tabType] || null;
}

export function canViewTab(subject: PermissionSubject | null | undefined, key: TabPermissionKey): boolean {
    if (!subject) return false;
    if (subject.is_master) return true;
    const perms = resolveUserPermissions(subject);
    return perms[key] === 'view' || perms[key] === 'edit';
}

export function canEditTab(subject: PermissionSubject | null | undefined, key: TabPermissionKey): boolean {
    if (!subject) return false;
    if (subject.is_master) return true;
    const perms = resolveUserPermissions(subject);
    return perms[key] === 'edit';
}

export function canViewTabType(subject: PermissionSubject | null | undefined, tabType: string): boolean {
    if (!subject) return false;
    if (subject.is_master) return true;
    const mapped = normalizeTabTypeToPermissionKey(tabType);
    if (!mapped || mapped === 'master') return false;
    return canViewTab(subject, mapped);
}

export function getFirstAllowedTab(
    subject: PermissionSubject | null | undefined
): { id: string; tabType: string; title: string } | null {
    if (!subject) return null;
    for (const group of NAV_GROUPS) {
        if (group.masterOnly && !subject.is_master) continue;
        for (const item of group.items) {
            if (item.masterOnly && !subject.is_master) continue;
            if (canViewTabType(subject, item.tabType)) {
                return { id: item.id, tabType: item.tabType, title: item.title };
            }
        }
    }
    return null;
}

export interface DomainReadFlags {
    canReadPersonnel: boolean;
    canReadExternalPersonnel: boolean;
    canReadVacations: boolean;
    canReadAbsences: boolean;
    canReadRosters: boolean;
    canReadShiftTypes: boolean;
    canReadSchedules: boolean;
    canReadDiariaTypes: boolean;
    canReadDiariaSchedules: boolean;
    canReadScheduleBlocks: boolean;
}

/**
 * Flags de leitura por coleção alinhadas 1:1 com `firestore.rules`.
 */
export function getDomainReadFlags(subject: PermissionSubject | null | undefined): DomainReadFlags {
    const any = (keys: TabPermissionKey[]) => keys.some((k) => canViewTab(subject, k));

    return {
        canReadPersonnel: any([
            'dashboard',
            'force-map',
            'p1-dashboard',
            'p1-peculio',
            'p1-vacations',
            'p1-absences',
            'p1-roster',
            'pjes-grade',
            'pjes-volunteers',
            'pjes-permutas',
            'pjes-compliance',
            'pjes-outputs',
            'boletim',
            'p1-public-scales',
            'drivers',
            'fleet',
            'financial',
            'general-reports',
        ]),
        canReadExternalPersonnel: any([
            'force-map',
            'pjes-grade',
            'pjes-volunteers',
            'pjes-permutas',
            'pjes-compliance',
            'pjes-outputs',
            'financial',
        ]),
        canReadVacations: any([
            'dashboard',
            'force-map',
            'p1-dashboard',
            'p1-peculio',
            'p1-vacations',
            'p1-roster',
            'pjes-grade',
            'pjes-volunteers',
            'pjes-permutas',
            'boletim',
            'general-reports',
        ]),
        canReadAbsences: any([
            'dashboard',
            'force-map',
            'p1-dashboard',
            'p1-peculio',
            'p1-absences',
            'p1-roster',
            'pjes-grade',
            'pjes-volunteers',
            'pjes-permutas',
            'boletim',
            'general-reports',
        ]),
        canReadRosters: any([
            'force-map',
            'p1-dashboard',
            'p1-peculio',
            'p1-roster',
            'pjes-grade',
            'pjes-permutas',
            'pjes-modalities',
            'boletim',
            'p1-public-scales',
            'general-reports',
        ]),
        canReadShiftTypes: any([
            'force-map',
            'pjes-grade',
            'pjes-volunteers',
            'pjes-modalities',
            'pjes-rules',
            'pjes-compliance',
            'pjes-outputs',
            'financial',
            'general-reports',
        ]),
        canReadSchedules: any([
            'force-map',
            'pjes-grade',
            'pjes-permutas',
            'pjes-compliance',
            'pjes-outputs',
            'financial',
            'general-reports',
        ]),
        canReadDiariaTypes: any([
            'force-map',
            'pjes-grade',
            'pjes-volunteers',
            'pjes-modalities',
            'pjes-compliance',
            'pjes-outputs',
            'financial',
            'general-reports',
        ]),
        canReadDiariaSchedules: any([
            'force-map',
            'pjes-grade',
            'pjes-permutas',
            'pjes-compliance',
            'pjes-outputs',
            'financial',
            'general-reports',
        ]),
        canReadScheduleBlocks: any([
            'force-map',
            'pjes-grade',
            'pjes-permutas',
            'pjes-compliance',
        ]),
    };
}

export function summarizeUserPermissions(subject: PermissionSubject): string {
    if (subject.is_master) return 'Acesso Total (Master)';
    const perms = resolveUserPermissions(subject);
    let editCount = 0;
    let viewCount = 0;

    for (const item of ALL_PERMISSION_ITEMS) {
        if (perms[item.key] === 'edit') editCount++;
        else if (perms[item.key] === 'view') viewCount++;
    }

    if (editCount === 0 && viewCount === 0) return 'Nenhuma aba liberada';
    const parts: string[] = [];
    if (editCount > 0) parts.push(`${editCount} edição`);
    if (viewCount > 0) parts.push(`${viewCount} leitura`);
    return parts.join(' • ');
}
