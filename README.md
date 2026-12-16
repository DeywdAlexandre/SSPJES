# 9ª CIPM — Sistema Integrado de Gestão e Escalas (PJES, Diárias, P1 e SS-TRANS)

Plataforma web administrativa da **9ª Companhia Independente de Polícia Militar (PMPE)** para gestão completa de **Efetivo (P1)**, **Escalas Ordinárias**, **PJES e Diárias (OPS)** com geração automática inteligente, **Controle de Motoristas e Frota (SS-TRANS)**, **Boletins Internos**, **Integração com IA via MCP** e **Backup Automático em Nuvem (Cloudflare R2)**.

---

## Ambientes em Produção

| Serviço | Plataforma | Endereço / Identificador |
| :--- | :--- | :--- |
| **Aplicação Web (SPA)** | Firebase Hosting | `https://9cipm.web.app` |
| **Autenticação & Banco** | Firebase Auth + Cloud Firestore (Blaze) | Projeto `cipm-c5bae` (`southamerica-east1`) |
| **Coleta Pública da Tropa** | Firebase Hosting (Rota Pública sem login) | `https://9cipm.web.app/permutas/<token>` |
| **Servidor MCP Remoto (IA)** | Vercel (Streamable HTTP) | `https://mcp-9cipm.vercel.app/mcp` |
| **Backup Automático R2** | Cloudflare Workers + R2 Storage | `https://backup-9cipm.deywd12.workers.dev` (bucket `backups-9cipm`) |

---

## Stack Tecnológica

- **Frontend:** React 19, TypeScript 5.8, Vite 7, Tailwind CSS v4, Lucide React
- **Dados & Segurança:** Firebase SDK v13 (Auth Google + E-mail/Senha, acesso fechado por convite em `user_invites`, Firestore com regras RBAC por aba e hierarquia Master Principal)
- **Importação & Exportação:** `exceljs` (planilhas SSTRAN e relatórios), `pdfjs-dist` (leitura automática de PDFs de voluntários do SEI), `file-saver`, exportação/restauração JSON v2.1 e impressão formatada em HTML/PDF
- **Servidor MCP (IA):** Node.js, TypeScript, `@modelcontextprotocol/sdk`, `firebase-admin`, Express (Vercel Serverless)
- **Backup em Nuvem:** Cloudflare Worker TypeScript (`wrangler`), Cloudflare R2 (`.json.gz`), Cron Trigger diário (`0 6 * * *` = 03:00 Recife)

---

## Módulos Principais

### 1. Visão Geral
- **Dashboard:** Indicadores do efetivo, status operacional, aniversariantes e atalhos rápidos.
- **Mapa de Força:** Efetivo empregado e disponível por dia considerando escalas ordinárias, PJES, Diárias, férias, afastamentos e efetivo externo.

### 2. P1 — Pessoal
- **Painel P1:** Consolidado de efetivo, férias, afastamentos e lotação.
- **Pecúlio (RH):** Cadastro completo do efetivo orgânico da 9ª CIPM (posto/graduação, matrícula, CPF, telefone, status, observações médicas/administrativas `status_obs`, importação CSV).
- **Plano de Férias:** Controle mensal/anual de férias integrado aos bloqueios de escala.
- **Afastamentos:** Licenças, baixas médicas, LTS e demais afastamentos com suporte a intervalos parciais no mês (`start_date` a `end_date`).
- **Escalas Ordinárias:** Gestão de escalas mensais (`OPERACIONAL`, `EXPEDIENTE`, `OFICIAIS`) com blocos de serviço e serviços nomeados (ex.: Graduado de Operações).

### 3. PJES & Diárias (OPS)
- **Grade PJES (`PjesGradeView`):** Matriz mensal completa com marcação rápida de serviços, bloqueio manual/permuta com `X` vermelho (`schedule_blocks`), geração automática pelo robô e limpeza seletiva por modalidade com confirmação dupla (`ClearGradeModal`).
- **Central de Escala (`PjesCentralView`):** Visão moderna por Dia e Matriz integrada em tempo real com a Grade PJES e Diárias.
- **Voluntários & Cotas (`PjesVolunteersView`):** Controle isolado de aptidão e tetos para PJES e OPS/Diárias, além de **Importador de PDF do SEI (`PjesPdfImportModal`)**.
- **Coleta OPS & Permutas (`PjesPermutasView` + `PublicPermutaPage`):** Campanhas com link público `/permutas/:token` onde o policial declara permutas (sobre a ordinária já preenchida) e voluntariado/cotas para OPS.
- **Efetivo Externo (`PjesExternalPersonnelView`):** Cadastro isolado de policiais de outras OMEs para concorrerem a PJES/Diárias sem misturar com o Pecúlio da 9ª CIPM (o robô só recorre a externos quando não há orgânico elegível).
- **Modalidades (`PjesModalitiesView`):** Regras de efetivo por vaga, 3 modos de motorista (`0` opcional, `1` ao menos um motorista, `2` todos motoristas) e prioridade/exclusividade por grupo e serviço ordinário.
- **Regras do Robô (`PjesSchedulingRulesView`) & Conferência de Cotas (`PjesComplianceView`)** + saídas individuais para impressão (`pjes-report`, `diaria-report`).

### 4. Publicações & BI
- **Boletins Internos (`BoletimManagementView`):** Montagem estruturada de BIs por seções e notas.
- **Escalas Públicas P1 (`P1ScalePublicView`)** e **Modelos de Saída (`ReportSettingsView`)**.

### 5. SS-TRANS & Relatórios
- **Motoristas CNH (`SSTransDriversView`):** Alternância entre **Cards** e **Tabela**, importador inteligente da planilha Excel da SSTRAN (`DriverExcelImportModal`), controle de CNH/CCVE, designação em BI e **vínculo 1:N motorista ↔ viaturas**.
- **Gestão de Frota (`SSTransFleetView`):** Cadastro completo de locadoras, viaturas (`DISPONIVEL`, `EM_USO`, `MANUTENCAO`, `BAIXADA`), controle de KM/abastecimento/deslocamentos, notas de manutenção e motoristas vinculados.
- **Financeiro (`FinancialReportView`)** e **Relatórios Gerais (`GeneralReportsView`)**.

### 6. Administração Master & Infraestrutura
- **Usuários & Permissões (`MasterUsersView`):** Gestão de convites fechados (`user_invites`), RBAC granular por aba (`none` / `view` / `edit` em 22 permissões) e proteção hierárquica do **Master Principal** (`deywd12@gmail.com`).
- **Integrações IA — MCP (`MasterMcpView`):** Emissão/revogação de tokens individuais (`mcp_tokens`), **Modo Tropa** somente leitura para compartilhamento coletivo e textos prontos para envio via WhatsApp (Meta Muse / Antigravity).
- **Lixeira (`MasterTrashView`) & Auditoria (`MasterAuditView`):** Soft delete recuperável e trilha imutável de auditoria (`audit_logs`).
- **Configurações & Backup (`SettingsView` + `CloudflareBackupCard`):** Tema, heurísticas do robô, exportação/restauração JSON v2.1 (com escolha entre **Restauração Aditiva** ou **Restauração Limpa**) e **Backup Automático/Manual na Cloudflare R2** (exclusivo do Master Principal).

---

## Estrutura de Diretórios

```text
EscalasPjes-Web/
├── src/
│   ├── components/
│   │   ├── layout/             # Sidebar, TopBar, navConfig.ts e TabBar
│   │   ├── modals/             # Modais compartilhados (ShiftModal, MasterPinModal, etc.)
│   │   ├── ui/                 # Componentes base de interface
│   │   ├── views/              # Telas dos módulos P1, PJES, SS-TRANS, Master e Pública
│   │   └── ViewRouter.tsx      # Roteador com React.lazy() + Suspense e code splitting
│   ├── context/                # AuthContext, TabContext
│   ├── hooks/                  # usePersonnel, useExternalPersonnel, useSchedules, useRosters, etc.
│   ├── lib/                    # firebase.ts (persistentLocalCache), permissions.ts, logger.ts
│   ├── logic/                  # pjesAlgorithm.ts, statusObsRules.ts, conflictService.ts, pdfExport, etc.
│   ├── services/               # Serviços Firestore, memoryCache.ts, migrationService.ts, cloudBackupService.ts
│   ├── types/                  # Modelos e normalizadores TypeScript
│   └── App.tsx
├── mcp-server/                 # Servidor MCP remoto (Vercel, 15 tools, lote, Modo Tropa, write-through e rate limit)
├── cloudflare-backup-worker/   # Cloudflare Worker + R2 backup diário/mensal
├── docs/                       # MAPA_DO_SISTEMA.md, DATABASE_FIREBASE.md e ROADMAP_MELHORIAS.md
├── firestore.rules             # Regras de segurança Cloud Firestore (RBAC + Master Principal)
├── firebase.json               # Configuração Firebase Hosting + Firestore
├── README.md
└── ROBOT_LOGIC.md
```

---

## Desenvolvimento e Deploy

### 1. Aplicação Web (Local e Firebase Hosting)
```bash
# Instalar dependências
npm install

# Rodar em desenvolvimento (http://localhost:5173)
npm run dev

# Verificar TypeScript + build de produção
npm run build

# Publicar aplicação Web no Firebase Hosting
firebase deploy --only hosting

# Publicar alterações nas regras do Firestore
firebase deploy --only firestore:rules
```

Configure as variáveis `VITE_FIREBASE_*` em `.env.local` (opcionalmente `VITE_CLOUDFLARE_BACKUP_URL`, caso deseje sobrescrever o endpoint padrão do worker de backup). Nunca versionar arquivos `.env` ou chaves Service Account no repositório.

### 2. Serviços Satélites
- **Servidor MCP (Vercel):** ver instruções em [mcp-server/README.md](mcp-server/README.md).
- **Backup Automático Cloudflare R2:** ver instruções em [cloudflare-backup-worker/README.md](cloudflare-backup-worker/README.md).

---

## Índice da Documentação

- [docs/MAPA_DO_SISTEMA.md](docs/MAPA_DO_SISTEMA.md) — Arquitetura geral, árvore de navegação, catálogo detalhado de telas e inventário de arquivos.
- [docs/DATABASE_FIREBASE.md](docs/DATABASE_FIREBASE.md) — Diagrama ER, esquema de todas as coleções/subcoleções, matriz RBAC, cache e política de backup.
- [docs/ROADMAP_MELHORIAS.md](docs/ROADMAP_MELHORIAS.md) — Registro das melhorias entregues (Fases 1 e 2 + Lote MCP) e backlog pausado das Fases 3, 4 e 5.
- [ROBOT_LOGIC.md](ROBOT_LOGIC.md) — Filtros rígidos, modos de motorista, grupos-alvo, heurísticas de pontuação e diagnóstico do motor PJES/Diárias.
- [mcp-server/README.md](mcp-server/README.md) — Catálogo das 15 ferramentas MCP (incluindo importação em lote), Modo Tropa, proteção de cota Firestore e integração Meta Muse / Antigravity.
- [cloudflare-backup-worker/README.md](cloudflare-backup-worker/README.md) — Worker Cloudflare R2, autenticação RS256 Master Principal, Cron diário e retenção 30/12.
