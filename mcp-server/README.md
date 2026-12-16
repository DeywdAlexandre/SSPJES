# Servidor MCP — Escalas 9ª CIPM (Meta Muse, Antigravity & Clientes MCP)

Servidor **Model Context Protocol (MCP)** da 9ª CIPM, operando em produção na **Vercel** (`Streamable HTTP`) e localmente via `stdio`, conectando assistentes de IA (**Meta Muse**, **Antigravity**, **Claude Desktop**, etc.) diretamente ao **Cloud Firestore** (`cipm-c5bae`).

**Endpoint em Produção:** `https://mcp-9cipm.vercel.app/mcp`  
**Health Check:** `GET https://mcp-9cipm.vercel.app/health`

---

## 1. Catálogo Completo das 15 Ferramentas MCP

### Leitura Operacional (escopo `read`)
| Ferramenta | Descrição |
| :--- | :--- |
| `buscar_policial` | Busca policiais (orgânicos e externos) por nome de guerra, nome completo, matrícula ou graduação, exibindo status e `status_obs`. |
| `consultar_escala_policial` | Retorna o calendário mensal completo de um PM (Ordinária P1, PJES, Diárias, Férias, Afastamentos, bloqueios/permutas `X` e cota consumida). |
| `consultar_escala_dia` | Mostra todas as escalas (PJES, Diárias e Ordinária) e policiais bloqueados/afastados em um dia específico. |
| `listar_modalidades_e_cotas` | Lista modalidades PJES/Diárias ativas e quadro de voluntários com cotas preenchidas vs limites do mês. |
| `consultar_frota_e_motoristas` | Consulta viaturas da SS-TRANS, status operacional, KM atual e motoristas com CNH/CCVE vinculados. |
| `consultar_modalidades` | Lista detalhada de modalidades PJES e Diárias com horários, vagas, exigência de motorista (`0 \| 1 \| 2`) e grupo/serviço-alvo. |

### Escrita PJES & Diárias (escopo `write`)
| Ferramenta | Descrição |
| :--- | :--- |
| `escalar_policial_pjes_ou_diaria` | Escala policial em PJES ou Diária com travas automáticas de férias, afastamento, `status_obs`, bloqueio `X`, ordinária, conflito de horário e teto de cotas. |
| `mover_ou_trocar_escala` | Move uma escala de dia/modalidade ou executa permuta/troca segura entre dois policiais validando conflitos. |
| `remover_escala_pjes_ou_diaria` | Remove escala lançada no PJES ou Diárias de um policial em determinada data. |
| `gerenciar_bloqueio_permuta` | Cria, atualiza ou remove bloqueios manuais (`X` / `PERMUTA_ENTRA` / `PERMUTA_SAI`) na coleção `schedule_blocks`. |
| `ajustar_cota_voluntario` | Habilita/desabilita voluntariado ou altera limite de cotas de um policial em PJES ou Diárias no mês. |
| `importar_lancamentos_em_lote` | Lança até 250 itens (PJES, Diárias/OPS e bloqueios `X`) em 1 única chamada (`writeBatch` + 1 audit_log), detectando e reportando conflitos/excessos de cota para conferência no site. |

### Gestão de Modalidades (escopo `modalities`)
| Ferramenta | Descrição |
| :--- | :--- |
| `criar_modalidade` | Cria nova modalidade PJES ou Diária com horários, vagas, regra de motorista (`0 \| 1 \| 2`) e grupo/serviço-alvo. |
| `atualizar_modalidade` | Atualiza propriedades, horários, exigência de motorista ou restrição de grupo de uma modalidade existente. |

### Modo Tropa — Somente Leitura Compartilhável (escopo `tropa_read`)
| Ferramenta | Descrição |
| :--- | :--- |
| `consultar_minha_escala` | Ferramenta exclusiva do **Token Tropa**: permite que qualquer policial consulte suas escalas (Ordinária, PJES, Diárias, férias, afastamentos e permutas) usando consultas pontuais otimizadas, **sem acesso de escrita** e sem expor dados sensíveis administrativos. |

---

## 2. Autenticação e Gerenciamento pela Web UI

1. Os tokens individuais e o Token Tropa são criados e gerenciados no painel **Administração → Integrações IA (MCP)** (`MasterMcpView.tsx`) na aplicação Web (`https://9cipm.web.app`).
2. Cada token é armazenado em `mcp_tokens` apenas como **hash SHA-256** (`token_hash`) com preview mascarado (`token_preview`), escopos ativos (`read`, `write`, `modalities` ou `tropa_read`) e contador de chamadas.
3. Ao gerar ou regenerar um token, o painel gera automaticamente o **texto pronto para envio no WhatsApp** com a URL do conector (`https://mcp-9cipm.vercel.app/mcp`), instruções de Bearer Token e regras para o Meta Muse / Antigravity.
4. Quando o token possui **escopo exclusivo `tropa_read`**, o servidor restringe a listagem de tools visíveis ao cliente **apenas** para `consultar_minha_escala` (sem expor ferramentas de escrita ou de modalidades).

---

## 3. Guardrails de Segurança, Auditoria e Cota Firestore

- **Bloqueio por Observação Médica/RH (`status_obs`):** qualquer policial cuja `status_obs` contenha termos como `INDISPONÍVEL`, `LICENÇA`, `PSIQUIÁTRICO`, `BAIXADO`, `AFASTADO`, `LTS` ou `FÉRIAS` é automaticamente bloqueado para novas escalações via MCP (exceto override explícito quando permitido).
- **Trilha Imutável de Auditoria:** todas as operações de escrita (`escalar`, `mover`, `remover`, `bloqueio`, `cota`, `modalidade`) gravam registro em `audit_logs` identificando o usuário dono do token MCP.
- **Proteção de Cota Firestore (Blaze):**
  - `TtlCache` em memória ([`src/domain/ttlCache.ts`](src/domain/ttlCache.ts)) com deduplicação de leituras concorrentes (`inFlight`) e invalidação automática após mutações.
  - Consultas pontuais no `consultar_minha_escala` (`getPersonById`, `getPersonMonthScheduleSlice`) evitando varrer coleções mensais inteiras a cada pergunta da tropa.
  - `SlidingWindowRateLimiter` ([`src/rateLimit.ts`](src/rateLimit.ts)): janela móvel de 60s com resposta HTTP `429 Too Many Requests` (`30 req/min` para operadores padrão, `60 req/min` para Modo Tropa e token master; configurável via `MCP_RATE_LIMIT_PER_MIN`).

---

## 4. Variáveis de Ambiente e Operação

| Variável | Obrigatória | Descrição |
| :--- | :---: | :--- |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | Sim | Conteúdo JSON da Service Account Firebase Admin SDK (ou `FIREBASE_PROJECT_ID` + ADC local). |
| `MCP_API_TOKEN` | Opcional | Chave master de fallback via variável de ambiente (usada no `stdio` ou clientes técnicos sem token do Firestore). |
| `MCP_RATE_LIMIT_PER_MIN` | Opcional | Sobrescreve o limite padrão de requisições por minuto por token. |

### Comandos Locais e Deploy Vercel
```bash
cd mcp-server
npm install

# Verificar tipos TypeScript
npm run typecheck

# Rodar localmente via stdio (Antigravity / cliente local)
npm run dev:stdio

# Publicar atualização na Vercel (a partir de mcp-server/)
npx vercel --prod
```

> Nunca exponha ou versione tokens MCP, chaves privadas `private_key` ou arquivos `.env` no Git.
