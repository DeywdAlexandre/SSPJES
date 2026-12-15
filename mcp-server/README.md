# MCP Remoto da 9ª CIPM (`mcp-9cipm`)

Servidor **Model Context Protocol (MCP)** via **Streamable HTTP** (`POST /mcp`) hospedado na **Vercel**, conectado diretamente ao Cloud Firestore do projeto **`cipm-c5bae`**.

Compatível com **Antigravity**, **Manus / Muse**, **Cursor**, **Claude** e qualquer cliente que suporte MCP remoto (HTTP).

---

## 1. Pré-requisitos (Credenciais)

### A) Gerar a Service Account do Firebase (`cipm-c5bae`)
1. Acesse o [Firebase Console](https://console.firebase.google.com/project/cipm-c5bae/settings/serviceaccounts/adminsdk).
2. Vá em **Configurações do Projeto (engrenagem)** → **Contas de serviço**.
3. Clique em **Gerar nova chave privada** e baixe o arquivo `.json`.
   > **Nunca** envie esse arquivo para o GitHub! O `.gitignore` já bloqueia `service-account*.json`.

### B) Gerar um Token Secreto para o MCP (`MCP_API_TOKEN`)
No PowerShell do Windows, gere uma chave aleatória forte:
```powershell
[Convert]::ToBase64String((1..32 | ForEach-Object { Get-Random -Maximum 256 }))
```

---

## 2. Deploy na Vercel

Ao importar o repositório `DeywdAlexandre/SSPJES` na Vercel (ou rodar `vercel deploy` dentro de `mcp-server/`):

1. Defina o **Root Directory** do projeto na Vercel como **`mcp-server`**.
2. Em **Settings → Environment Variables**, adicione:
   - **`MCP_API_TOKEN`**: o token secreto gerado no passo 1B.
   - **`FIREBASE_SERVICE_ACCOUNT_JSON`**: o conteúdo inteiro do arquivo JSON da Service Account baixado no passo 1A (ou convertido em Base64 numa linha só).
3. Faça o **Deploy** e verifique `https://<seu-projeto>.vercel.app/health`.
   - Se estiver tudo certo, retornará `"ok": true`, `"firebaseConfigured": true`, `"tokenConfigured": true`.

---

## 3. Como Conectar nos Agentes

### No Antigravity (`C:\Users\<usuario>\.gemini\config\mcp_config.json`)
Como `mcp-remote` ou clientes HTTP aceitam URL direta no Antigravity:
```json
{
  "mcpServers": {
    "escala-9cipm": {
      "url": "https://<seu-projeto>.vercel.app/mcp?token=<SEU_MCP_API_TOKEN>"
    }
  }
}
```
*(Ou enviando o header `Authorization: Bearer <SEU_MCP_API_TOKEN>`, conforme suporte do cliente.)*

### No Manus / Muse ou outros clientes MCP Remotos
- **Transport:** Streamable HTTP (`HTTP`)
- **URL:** `https://<seu-projeto>.vercel.app/mcp`
- **Auth Header:** `Authorization: Bearer <SEU_MCP_API_TOKEN>` (ou use `?token=<SEU_MCP_API_TOKEN>` caso o cliente não tenha campo separado de header).

---

## 4. Ferramentas Disponíveis (v1)

### Leitura
- `buscar_policial` — busca aproximada/fonética por nome de guerra, nome completo, apelido ou matrícula (inclui efetivo externo).
- `consultar_escala_policial` — férias, afastamentos, escala ordinária, permutas, PJES, Diárias/OPS, cotas e viatura titular no mês.
- `consultar_escala_dia` — todos os escalados de um dia (`YYYY-MM-DD`) e vagas abertas por modalidade.
- `listar_modalidades_e_cotas` — modalidades PJES/Diárias e saldos de cotas dos voluntários no mês.
- `consultar_frota_e_motoristas` — viaturas, motoristas titulares e alertas de CNH/CCVE.

### Escrita Segura (com trava de conflito + `force=true` + `audit_logs`)
- `escalar_policial_pjes_ou_diaria`
- `mover_ou_trocar_escala`
- `remover_escala_pjes_ou_diaria`
- `gerenciar_bloqueio_permuta`
- `ajustar_cota_voluntario`
