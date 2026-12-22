import type { TabType } from '../../types';

export interface NavItemConfig {
    id: string;
    tabType: TabType;
    title: string;
    label: string;
    icon: string;
    masterOnly?: boolean;
}

export interface NavGroupConfig {
    id: string;
    label: string;
    masterOnly?: boolean;
    items: NavItemConfig[];
}

export const NAV_GROUPS: NavGroupConfig[] = [
    {
        id: 'overview',
        label: 'Visão Geral',
        items: [
            {
                id: 'dashboard',
                tabType: 'dashboard',
                title: 'Visão Geral',
                label: 'Dashboard',
                icon: 'LayoutDashboard',
            },
            {
                id: 'force-map',
                tabType: 'force-map',
                title: 'Mapa de Força',
                label: 'Mapa de Força',
                icon: 'Map',
            },
            {
                id: 'system-alerts',
                tabType: 'system-alerts',
                title: 'Alertas do Sistema',
                label: 'Alertas do Sistema',
                icon: 'Bell',
            },
        ],
    },
    {
        id: 'p1',
        label: 'P1 — Pessoal',
        items: [
            {
                id: 'p1-dashboard',
                tabType: 'p1-dashboard',
                title: 'P1 Dashboard',
                label: 'Painel P1',
                icon: 'BarChart3',
            },
            {
                id: 'p1-peculio',
                tabType: 'p1-peculio',
                title: 'Pecúlio (RH)',
                label: 'Pecúlio (RH)',
                icon: 'Users',
            },
            {
                id: 'p1-vacations',
                tabType: 'p1-vacations',
                title: 'Plano de Férias',
                label: 'Plano de Férias',
                icon: 'Calendar',
            },
            {
                id: 'p1-absences',
                tabType: 'p1-absences',
                title: 'Afastados',
                label: 'Afastamentos',
                icon: 'UserMinus',
            },
            {
                id: 'p1-roster',
                tabType: 'p1-roster',
                title: 'Escalas P1',
                label: 'Escalas Ordinárias',
                icon: 'List',
            },
        ],
    },
    {
        id: 'pjes',
        label: 'PJES & Diárias',
        items: [
            {
                id: 'pjes-grade',
                tabType: 'pjes-grade',
                title: 'Grade PJES',
                label: 'Grade PJES',
                icon: 'CalendarRange',
            },
            {
                id: 'pjes-central',
                tabType: 'pjes-central',
                title: 'Central de Escala',
                label: 'Central de Escala',
                icon: 'LayoutGrid',
            },
            {
                id: 'pjes-volunteers',
                tabType: 'pjes-volunteers',
                title: 'Voluntários (Aptidão)',
                label: 'Voluntários & Cotas',
                icon: 'UserCheck',
            },
            {
                id: 'pjes-permutas',
                tabType: 'pjes-permutas',
                title: 'Coleta OPS & Permutas',
                label: 'Coleta OPS & Permutas',
                icon: 'ArrowLeftRight',
            },
            {
                id: 'pjes-external',
                tabType: 'pjes-external',
                title: 'Efetivo Externo (Outras OMEs)',
                label: 'Efetivo Externo',
                icon: 'Building2',
            },
            {
                id: 'pjes-modalities',
                tabType: 'pjes-modalities',
                title: 'Modalidades (Regras)',
                label: 'Modalidades',
                icon: 'Sliders',
            },
            {
                id: 'pjes-rules',
                tabType: 'pjes-rules',
                title: 'Regras de Escalonamento',
                label: 'Regras do Robô',
                icon: 'Bot',
            },
            {
                id: 'pjes-compliance',
                tabType: 'pjes-compliance',
                title: 'Conferência de Cotas',
                label: 'Conferência de Cotas',
                icon: 'CheckCircle2',
            },
        ],
    },
    {
        id: 'publications',
        label: 'Publicações & BI',
        items: [
            {
                id: 'boletim',
                tabType: 'boletim',
                title: 'Boletins Internos',
                label: 'Boletins Internos',
                icon: 'FileText',
            },
            {
                id: 'p1-public-scales',
                tabType: 'p1-public-scales',
                title: 'Escalas Publicadas',
                label: 'Escalas Públicas P1',
                icon: 'Printer',
            },
            {
                id: 'report-settings',
                tabType: 'report-settings',
                title: 'Modelos / Config.',
                label: 'Modelos de Saída',
                icon: 'FileCog',
            },
        ],
    },
    {
        id: 'sstrans',
        label: 'SS-TRANS & Relatórios',
        items: [
            {
                id: 'drivers',
                tabType: 'drivers',
                title: 'Motoristas',
                label: 'Motoristas (CNH)',
                icon: 'Truck',
            },
            {
                id: 'fleet',
                tabType: 'fleet',
                title: 'Frota',
                label: 'Gestão de Frota',
                icon: 'Car',
            },
            {
                id: 'financial',
                tabType: 'financial',
                title: 'Financeiro',
                label: 'Financeiro',
                icon: 'DollarSign',
            },
            {
                id: 'general-reports',
                tabType: 'general-reports',
                title: 'Relatórios Gerais',
                label: 'Relatórios Gerais',
                icon: 'FileBarChart',
            },
        ],
    },
    {
        id: 'master',
        label: 'Administração',
        masterOnly: true,
        items: [
            {
                id: 'master-users',
                tabType: 'master-users',
                title: 'Gerenciar Usuários',
                label: 'Usuários & Permissões',
                icon: 'Shield',
                masterOnly: true,
            },
            {
                id: 'master-mcp',
                tabType: 'master-mcp',
                title: 'Integrações IA (MCP)',
                label: 'Integrações IA (MCP)',
                icon: 'Bot',
                masterOnly: true,
            },
            {
                id: 'master-trash',
                tabType: 'master-trash',
                title: 'Lixeira do Sistema',
                label: 'Lixeira',
                icon: 'Trash2',
                masterOnly: true,
            },
            {
                id: 'master-audit',
                tabType: 'master-audit',
                title: 'Auditoria de Logs',
                label: 'Auditoria',
                icon: 'Activity',
                masterOnly: true,
            },
            {
                id: 'settings',
                tabType: 'settings',
                title: 'Configurações',
                label: 'Configurações',
                icon: 'Settings',
            },
        ],
    },
];

export function resolveScreenBreadcrumb(tabType: string, customTitle?: string): { section: string; title: string } {
    for (const group of NAV_GROUPS) {
        const found = group.items.find((i) => i.tabType === tabType || i.id === tabType);
        if (found) {
            return { section: group.label, title: customTitle || found.title };
        }
    }
    if (tabType === 'pjes-report') return { section: 'PJES & Diárias', title: customTitle || 'Saída de Escala PJES' };
    if (tabType === 'diaria-report') return { section: 'PJES & Diárias', title: customTitle || 'Saída de Escala Diária' };
    if (tabType === 'settings') return { section: 'Sistema', title: 'Configurações' };
    if (tabType === 'system-alerts') return { section: 'Visão Geral', title: 'Alertas do Sistema' };
    return { section: 'ADM PMPE', title: customTitle || 'Visão Geral' };
}
