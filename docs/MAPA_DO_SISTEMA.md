# Mapa do Sistema & Arquitetura Funcional

Este documento consolida a visão arquitetural, a árvore de navegação real, o catálogo completo de telas e a estrutura de pastas do **Sistema Integrado 9ª CIPM (Escalas PJES, Diárias, P1, SS-TRANS, IA MCP e Backup Cloudflare)**.

**Última Revisão:** 17/12/2026

---

## 1. Arquitetura Global e Ecossistema

O sistema opera com SPA React hospedado no **Firebase Hosting**, persistência e segurança centralizadas no **Firebase Auth + Cloud Firestore (Blaze)**, servidor **MCP remoto na Vercel** para assistência por IA e rotina de **backup diário/mensal na Cloudflare R2**.

```mermaid
flowchart TD
    User["Usuário Autenticado<br/>(Desktop / Mobile)"] -->|"HTTPS (Firebase Hosting)"| WebApp["SPA React + Vite<br/>9cipm.web.app"]
    Troop["Policial da Tropa<br/>(Sem Login)"] -->|"Link de Campanha"| PermutaPage["Portal Público<br/>/permutas/:token"]

    WebApp -->|"Firebase SDK v13<br/>(Auth + RBAC)"| Firestore[("Cloud Firestore<br/>Projeto cipm-c5bae (Blaze)")]
    PermutaPage -->|"Leitura/Envio controlado<br/>por token ativo"| Firestore

    WebApp -->|"memoryCache.ts<br/>Cache em memória"| WebApp
    WebApp -->|"Algoritmo Local"| Engine["Motor PJES & Diárias<br/>(pjesAlgorithm.ts + conflictService.ts)"]

    AI["Meta Muse / Antigravity<br/>(Bearer Token MCP)"] -->|"Streamable HTTP<br/>/mcp (Rate Limit)"| MCP["Servidor MCP Remoto<br/>mcp-9cipm.vercel.app"]
    MCP -->|"Firebase Admin SDK<br/>TtlCache + Consultas Pontuais"| Firestore

    WebApp -->|"Trigger Manual<br/>(Master Principal)"| Worker["Cloudflare Worker<br/>backup-9cipm.deywd12.workers.dev"]
    Cron["Cron Diário 03:00 Recife<br/>(0 6 * * *)"] --> Worker
    Worker -->|"Firestore REST API<br/>(Service Account OAuth2)"| Firestore
    Worker -->|".json.gz (30 diários + 12 mensais)"| R2[("Cloudflare R2<br/>Bucket backups-9cipm")]
```

---

## 2. Árvore de Navegação (Sidebar & Rotas)

Estrutura exatamente espelhada em [`src/components/layout/navConfig.ts`](../src/components/layout/navConfig.ts), [`src/components/ViewRouter.tsx`](../src/components/ViewRouter.tsx) e [`src/App.tsx`](../src/App.tsx).

```mermaid
flowchart LR
    Root["Aplicação 9ª CIPM"] --> Visao["1. Visão Geral"]
    Root --> P1["2. P1 — Pessoal"]
    Root --> PJES["3. PJES & Diárias"]
    Root --> Pub["4. Publicações & BI"]
    Root --> SST["5. SS-TRANS & Relatórios"]
    Root --> Master["6. Administração (Master)"]
    Root --> Publica["Rota Externa Pública"]

    Visao --> V1["Dashboard (dashboard)"]
    Visao --> V2["Mapa de Força (force-map)"]
    Visao --> V3["Alertas do Sistema (system-alerts)"]

    P1 --> P1A["Painel P1 (p1-dashboard)"]
    P1 --> P1B["Pecúlio RH (p1-peculio)"]
    P1 --> P1C["Plano de Férias (p1-vacations)"]
    P1 --> P1D["Afastamentos (p1-absences)"]
    P1 --> P1E["Escalas Ordinárias (p1-roster)"]

    PJES --> J1["Grade PJES (pjes-grade)"]
    PJES --> J2["Central de Escala (pjes-central)"]
    PJES --> J3["Voluntários & Cotas (pjes-volunteers)"]
    PJES --> J4["Coleta OPS & Permutas (pjes-permutas)"]
    PJES --> J5["Efetivo Externo (pjes-external)"]
    PJES --> J6["Modalidades (pjes-modalities)"]
    PJES --> J7["Regras do Robô (pjes-rules)"]
    PJES --> J8["Conferência de Cotas (pjes-compliance)"]
    PJES --> J9["Saídas Dinâmicas (pjes-report / diaria-report)"]

    Pub --> B1["Boletins Internos (boletim)"]
    Pub --> B2["Escalas Públicas P1 (p1-public-scales)"]
    Pub --> B3["Modelos de Saída (report-settings)"]

    SST --> S1["Motoristas CNH (drivers)"]
    SST --> S2["Gestão de Frota (fleet)"]
    SST --> S3["Financeiro (financial)"]
    SST --> S4["Relatórios Gerais (general-reports)"]

    Master --> M1["Usuários & Permissões (master-users)"]
    Master --> M2["Integrações IA MCP (master-mcp)"]
    Master --> M3["Lixeira (master-trash)"]
    Master --> M4["Auditoria (master-audit)"]
    Master --> M5["Configurações & Backup R2 (settings)"]

    Publica --> EXT["Portal Coleta OPS & Permutas<br/>(/permutas/:token)"]
```

---

## 3. Catálogo de Telas e Funcionalidades

### Módulo 1 — Visão Geral
| Tela (`tabType`) | Componente | Funcionalidades Principais |
| :--- | :--- | :--- |
| **Dashboard** (`dashboard`) | `DashboardView.tsx` | Indicadores do efetivo orgânico, status operacionais, aniversariantes do mês, atalhos e importação inicial. |
| **Mapa de Força** (`force-map`) | `ForceMapView.tsx` | Raio-X diário do efetivo empregado e disponível considerando Ordinária, PJES, Diárias, Férias, Afastamentos e Efetivo Externo. |
| **Alertas do Sistema** (`system-alerts`) | `SystemAlertsView.tsx` | Central consolidada (RBAC-safe) com alertas de CNH/CCVE, viaturas em manutenção/óleo, conflitos e excesso de cotas PJES/Diárias no mês e saúde do backup Cloudflare R2. |

### Módulo 2 — P1 (Pessoal)
| Tela (`tabType`) | Componente | Funcionalidades Principais |
| :--- | :--- | :--- |
| **Painel P1** (`p1-dashboard`) | `P1DashboardView.tsx` | Consolidado estatístico de efetivo por posto/graduação, lotação e baixas/afastamentos. |
| **Pecúlio (RH)** (`p1-peculio`) | `PersonnelView.tsx` | CRUD completo do efetivo orgânico da 9ª CIPM, observações `status_obs`, CNH básica, busca e importação CSV. |
| **Plano de Férias** (`p1-vacations`) | `VacationPlanView.tsx` | Planejamento mensal/anual de férias integrado ao bloqueio automático do robô PJES/Diárias. |
| **Afastamentos** (`p1-absences`) | `AbsenceManagementView.tsx` | Licenças médicas, LTS, núpcias, luto e outros afastamentos com intervalo por data (`start_date` a `end_date`). |
| **Escalas Ordinárias** (`p1-roster`) | `OrdinaryScheduleView.tsx` | Gestão das escalas `OPERACIONAL`, `EXPEDIENTE` e `OFICIAIS`, blocos de serviço, horários e títulos específicos (base para bloqueios e grupos-alvo). |

### Módulo 3 — PJES & Diárias (OPS)
| Tela (`tabType`) | Componente | Funcionalidades Principais |
| :--- | :--- | :--- |
| **Grade PJES** (`pjes-grade`) | `PjesGradeView.tsx` | Planilha mensal interativa com seleção direta de modalidade, marcação de `X` vermelho para bloqueio manual/permuta (`schedule_blocks`), geração automática, diagnóstico do robô e limpeza seletiva por modalidade com confirmação dupla (`ClearGradeModal`). |
| **Central de Escala** (`pjes-central`) | `PjesCentralView.tsx` | Nova visão unificada PJES & Diárias (`CentralDayView` e `CentralMatrixView`) com seleção de modalidades, alertas de conflito e sincronização com a Grade. |
| **Voluntários & Cotas** (`pjes-volunteers`) | `PjesVolunteersView.tsx` | Controle independente de voluntariado e teto de cotas (PJES vs OPS/Diárias), incluindo **Importador de PDF do SEI (`PjesPdfImportModal`)** para leitura automática de declarações. |
| **Coleta OPS & Permutas** (`pjes-permutas`) | `PjesPermutasView.tsx` | Criação de campanhas mensais com link externo `/permutas/:token`, acompanhamento das declarações enviadas pela tropa, conciliação e aplicação direta na grade (`schedule_blocks` / `pjes_volunteers`). |
| **Portal Público Tropa** (`/permutas/:token`) | `PublicPermutaPage.tsx` | Página mobile-first sem necessidade de login onde o PM seleciona seu nome, declara se é voluntário OPS com cotas e marca em vermelho os dias permutados sobre sua escala ordinária pré-carregada. |
| **Efetivo Externo** (`pjes-external`) | `PjesExternalPersonnelView.tsx` | Cadastro isolado de policiais de outras OMEs (`external_personnel`) para concorrerem a PJES/Diárias sem poluir o Pecúlio orgânico; o robô só os escala quando não há orgânicos elegíveis. |
| **Modalidades** (`pjes-modalities`) | `PjesModalitiesView.tsx` | CRUD de modalidades PJES e Diárias, número de vagas, 3 modos de motorista (`0` não exige, `1` ao menos 1, `2` todos motoristas) e card de Prioridade/Exclusividade por grupo ou serviço da escala ordinária. |
| **Regras do Robô** (`pjes-rules`) | `PjesSchedulingRulesView.tsx` | Configuração de espaçamento (`distribute` vs `consecutive`), prioridade de folga da P1, preservação de motorista, proximidade PJES/Diária e pesos heurísticos. |
| **Conferência de Cotas** (`pjes-compliance`) | `PjesComplianceView.tsx` | Auditoria rápida de cotas consumidas vs limite declarado por policial em PJES e Diárias. |
| **Saídas de Escala** (`pjes-report` / `diaria-report`) | `PjesScaleOutputView.tsx` | Impressão/visualização dedicada por modalidade de PJES ou Diária aberta como aba dinâmica. |

### Módulo 4 — Publicações & BI
| Tela (`tabType`) | Componente | Funcionalidades Principais |
| :--- | :--- | :--- |
| **Boletins Internos** (`boletim`) | `BoletimManagementView.tsx` | Edição de BIs com subcoleção de seções, notas padronizadas e integração com o efetivo/escalas. |
| **Escalas Públicas P1** (`p1-public-scales`) | `P1ScalePublicView.tsx` | Formatação e exportação de escalas ordinárias prontas para divulgação pública/impressão. |
| **Modelos de Saída** (`report-settings`) | `ReportSettingsView.tsx` | Cabeçalhos, rodapés, assinaturas e parâmetros visuais dos relatórios de saída. |

### Módulo 5 — SS-TRANS & Relatórios
| Tela (`tabType`) | Componente | Funcionalidades Principais |
| :--- | :--- | :--- |
| **Motoristas (CNH)** (`drivers`) | `SSTransDriversView.tsx` | Alternância entre **Cards** e **Tabela**, filtros de validade de CNH e CCVE, designação em BI, **vínculo 1:N motorista ↔ viaturas** e **Importador Excel SSTRAN (`DriverExcelImportModal`)**. |
| **Gestão de Frota** (`fleet`) | `SSTransFleetView.tsx` | Gestão completa de locadoras (`rental_companies`), viaturas (`vehicles`), registros de KM/uso (`vehicle_logs`), notas de manutenção (`maintenance_notes`) e equipe de motoristas vinculados (`VehicleDetailModal`). |
| **Financeiro** (`financial`) | `FinancialReportView.tsx` | Apuração financeira de cotas PJES e Diárias consumidas no mês e exportação gerencial. |
| **Relatórios Gerais** (`general-reports`) | `GeneralReportsView.tsx` | Consolidações cruzadas de efetivo, escalas e frequência mensal. |

### Módulo 6 — Administração & Configurações
| Tela (`tabType`) | Componente | Funcionalidades Principais |
| :--- | :--- | :--- |
| **Usuários & Permissões** (`master-users`) | `MasterUsersView.tsx` | Emissão de convites (`user_invites`), edição granular de 22 permissões por aba (`none`/`view`/`edit`), promoção/rebaixamento de Masters e **blindagem do Master Principal**. |
| **Integrações IA (MCP)** (`master-mcp`) | `MasterMcpView.tsx` | Geração, renovação e revogação de tokens MCP individuais (`mcp_tokens`), **Modo Tropa** somente leitura para divulgação à tropa e cópia pronta de instruções para WhatsApp (Meta Muse / Antigravity). Conectado ao endpoint de 15 tools (inclui importação em lote). |
| **Lixeira** (`master-trash`) | `MasterTrashView.tsx` | Restauração ou exclusão definitiva de registros marcados com `deleted_at`. |
| **Auditoria** (`master-audit`) | `MasterAuditView.tsx` | Consulta à coleção imutável `audit_logs` (ações via web e MCP). |
| **Configurações** (`settings`) | `SettingsView.tsx` | Tema visual, ajustes operacionais, exportação/restauração JSON v2.1 com escolha via `BackupRestoreModeModal` (**Aditivo** ou **Limpo**) e card **`CloudflareBackupCard`** (backup automático/manual R2, listagem de snapshots diários/mensais e download/restauração para o Master Principal). |

---

## 4. Estrutura Real de Diretórios

```text
EscalasPjes-Web/
├── src/
│   ├── components/
│   │   ├── layout/          # Sidebar.tsx, TopBar.tsx, TabBar.tsx, navConfig.ts
│   │   ├── modals/          # ShiftModal.tsx, ClearGradeModal.tsx, MasterPinModal.tsx, etc.
│   │   ├── ui/              # Badges, PageHeader, StatCard, ToastContainer, ConfirmDialog
│   │   ├── views/
│   │   │   ├── fleet/       # VehicleDetailModal, notas de manutenção e logs
│   │   │   ├── master/      # UserPermissionsModal, McpTokenCreateModal, etc.
│   │   │   ├── p1/          # Subcomponentes de escalas ordinárias, férias e afastamentos
│   │   │   ├── pjes/        # central/, PjesPdfImportModal, painéis auxiliares
│   │   │   ├── settings/    # CloudflareBackupCard.tsx, backups e preferências
│   │   │   ├── sstrans/     # DriverExcelImportModal, cards de motoristas
│   │   │   └── *.tsx        # Views principais roteadas pelo ViewRouter (inclui SystemAlertsView)
│   │   └── ViewRouter.tsx   # Roteamento com React.lazy() + Suspense e code splitting
│   ├── context/             # AuthContext.tsx, FeedbackContext.tsx, TabContext.tsx, ThemeContext.tsx
│   ├── hooks/               # Hooks de domínio (usePersonnel, useSchedules, useRosters, etc.)
│   ├── lib/                 # firebase.ts (persistentLocalCache), feedback.ts, permissions.ts, logger.ts
│   ├── logic/               # pjesAlgorithm.ts, statusObsRules.ts, systemAlertsLogic.ts, conflictService.ts, exportadores
│   ├── services/            # Camada Firestore, memoryCache.ts, migrationService.ts, cloudBackupService.ts
│   ├── types/               # index.ts e normalizadores de domínio
│   └── App.tsx
├── mcp-server/              # Servidor MCP remoto na Vercel (15 tools, lote, Modo Tropa, write-through e rate limit)
├── cloudflare-backup-worker/# Worker Cloudflare R2 + Cron diário + verificação JWT RS256
├── docs/                    # MAPA_DO_SISTEMA.md, DATABASE_FIREBASE.md e ROADMAP_MELHORIAS.md
├── firestore.rules          # Segurança granular por aba + proteção Master Principal
└── firebase.json            # Configuração Hosting SPA + Firestore Rules
```
