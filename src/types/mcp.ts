export type McpTokenScope = 'read' | 'tropa_read' | 'pjes_write' | 'pjes_modalities';

export const TROPA_COLLECTIVE_UID = 'tropa_coletivo';

export interface McpTokenRecord {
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

export const MCP_SERVER_URL = 'https://mcp-9cipm.vercel.app/mcp';
export const MCP_HEALTH_URL = 'https://mcp-9cipm.vercel.app/health';

export const MCP_SCOPE_INFO: Record<
    McpTokenScope,
    { label: string; shortLabel: string; description: string; badgeClass: string }
> = {
    read: {
        label: 'Leitura e Consultas',
        shortLabel: 'Leitura',
        description:
            'Consultar efetivo, escalas do mês/dia, cotas, modalidades e situação da frota/motoristas.',
        badgeClass: 'bg-blue-500/15 text-blue-400 border-blue-500/30',
    },
    tropa_read: {
        label: 'Consulta Tropa (Sanitizada)',
        shortLabel: 'Tropa (Leitura)',
        description:
            'Token coletivo da tropa: apenas a ferramenta consultar_minha_escala por matrícula, sem dados sensíveis.',
        badgeClass: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30',
    },
    pjes_write: {
        label: 'Escalar / Alterar PJES & Diárias',
        shortLabel: 'Escritas PJES',
        description:
            'Escalar, mover, trocar ou remover policiais no PJES/Diárias, marcar permutas e ajustar cotas.',
        badgeClass: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
    },
    pjes_modalities: {
        label: 'Criar e Editar Modalidades',
        shortLabel: 'Modalidades',
        description:
            'Criar novas modalidades e atualizar regras/horários de PJES e Diárias/OPS (sem excluir).',
        badgeClass: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
    },
};

export const ALL_MCP_SCOPES: McpTokenScope[] = ['read', 'pjes_write', 'pjes_modalities'];
