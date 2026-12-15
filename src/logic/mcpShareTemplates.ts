import { MCP_SCOPE_INFO, MCP_SERVER_URL, McpTokenScope } from '../types';

export function buildWhatsAppMuseMessage(params: {
    userName: string;
    rawToken: string;
    scopes: McpTokenScope[];
    mcpUrl?: string;
}): string {
    const mcpUrl = params.mcpUrl || MCP_SERVER_URL;
    const scopeLabels = params.scopes
        .map((s) => `• ${MCP_SCOPE_INFO[s]?.label || s}`)
        .join('\n');

    return [
        `Olá *${params.userName}*! Segue o acesso exclusivo da sua conta ao sistema da *9ª CIPM (Escalas & Frota)* via *Meta Muse (IA)*:`,
        ``,
        `*Permissões liberadas no seu token:*`,
        scopeLabels,
        ``,
        `*Como conectar no Meta Muse (Web ou App):*`,
        `1️⃣ Abra uma nova conversa no Meta Muse e envie o texto abaixo:`,
        ``,
        `"Crie um Custom Connector para o servidor MCP remoto chamado escala-9cipm. Transporte: Streamable HTTP. URL: ${mcpUrl}. Autenticação: Bearer Token no header Authorization. Peça minha credencial pelo cofre seguro, teste listando as ferramentas e salve o conector. Sempre peça minha confirmação antes de alterar qualquer escala."`,
        ``,
        `2️⃣ Quando o Muse pedir sua credencial/token, cole exatamente este código pessoal (toque e segure para copiar):`,
        '```' + params.rawToken + '```',
        ``,
        `3️⃣ Depois de salvo, teste perguntando: _"Liste os policiais ou consulte a escala de hoje pelo conector escala-9cipm."_`,
        ``,
        `⚠️ *Atenção:* este token é pessoal e intransferível. Todas as ações feitas por ele ficam registradas em seu nome na auditoria do sistema.`,
    ].join('\n');
}

export function buildWhatsAppTropaGroupMessage(params: {
    rawToken: string;
    mcpUrl?: string;
}): string {
    const mcpUrl = params.mcpUrl || MCP_SERVER_URL;

    return [
        `🚔 *9ª CIPM — Acesso à Sua Escala pelo Meta Muse (IA)*`,
        ``,
        `Agora você pode consultar sua *Ordinária, PJES, Diárias, Cotas e Permutas* direto no Meta Muse e ainda receber *alerta automático se sua escala mudar*!`,
        ``,
        `⚠️ *Atenção:* este acesso é *somente leitura* e não altera nada no sistema.`,
        ``,
        `*Passo 1️⃣ — Conecte no Meta Muse (Web ou App):*`,
        `Abra uma nova conversa no Meta Muse e envie exatamente o texto abaixo:`,
        ``,
        `"Crie um Custom Connector para o servidor MCP remoto chamado escala-9cipm. Transporte: Streamable HTTP. URL: ${mcpUrl}. Autenticação: Bearer Token no header Authorization. Peça minha credencial pelo cofre seguro, teste listando as ferramentas e salve o conector."`,
        ``,
        `*Passo 2️⃣ — Cole o Token Coletivo da Tropa* (quando o Muse pedir a credencial pelo cofre seguro):`,
        '```' + params.rawToken + '```',
        ``,
        `*Passo 3️⃣ — Consulte sua escala pela matrícula:*`,
        `_"Consulte minha escala usando a ferramenta consultar_minha_escala com a matrícula XXXXX-X."_`,
        ``,
        `*Passo 4️⃣ — Ative alerta diário automático se sua escala mudar (Opcional):*`,
        `Envie no Muse:`,
        `"Todo dia às 07h (fuso de Recife), consulte minha escala pela ferramenta consultar_minha_escala usando a matrícula XXXXX-X, compare o campo hash_escala e os serviços com a última verificação que você salvou na memória e me avise imediatamente caso haja qualquer inclusão, remoção ou alteração de PJES, Diária, Ordinária ou Permuta."`,
    ].join('\n');
}

export function buildWhatsAppShareUrl(message: string): string {
    return `https://wa.me/?text=${encodeURIComponent(message)}`;
}

export function buildAntigravityConfigSnippet(
    rawToken: string,
    mcpUrl: string = MCP_SERVER_URL
): string {
    return JSON.stringify(
        {
            mcpServers: {
                'escala-9cipm': {
                    url: `${mcpUrl}?token=${rawToken}`,
                },
            },
        },
        null,
        2
    );
}

export function buildMuseCodeConfigSnippet(
    rawToken: string,
    mcpUrl: string = MCP_SERVER_URL
): string {
    return JSON.stringify(
        {
            schema_version: 1,
            mcp_servers: {
                'escala-9cipm': {
                    transport: 'streamable_http',
                    url: mcpUrl,
                    headers: {
                        Authorization: `Bearer ${rawToken}`,
                    },
                },
            },
        },
        null,
        2
    );
}
