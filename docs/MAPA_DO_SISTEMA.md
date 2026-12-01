# Mapa Completo do Sistema — ADM PMPE / EscalasPJES Web

Este documento apresenta uma visão completa da aplicação **ADM PMPE (EscalasPJES Web)**: seu propósito, mapa de navegação, funcionalidades tela a tela, regras de negócio, arquitetura técnica, fluxo de dados e roadmap de evolução.

---

## 1. Visão Geral do Aplicativo

O **ADM PMPE** é um sistema web de gestão administrativa e operacional voltado para unidades policiais militares (ex.: 9ª CIPM), integrando em um único ambiente:

- **Recursos Humanos e P1:** cadastro de efetivo (Pecúlio), plano anual de férias, controle de afastamentos médicos/administrativos e escalas ordinárias (Operacional, Expediente e Oficiais).
- **Escalas Extras (PJES) e Diárias:** planejamento mensal em grade matricial, validação automática de conflitos contra a escala da P1, controle de voluntários/cotas e um **Robô Gerador Heurístico** com pesos configuráveis.
- **Publicações e Boletim Interno (BI):** geração semi-automática do BI em 4 partes, formatação de escalas prontas para publicação e exportação em `.xlsx` (Excel).
- **Transportes (SS-TRANS) e Operações:** controle de motoristas/CNH, painel diário de Mapa de Força e apuração financeira consolidada.
- **Governança (Painel Master):** controle de acesso por módulo (RBAC), Lixeira lógica (*soft delete*) e trilha de auditoria.

### Stack Tecnológica

- **Frontend:** React 19 + TypeScript + Vite 7
- **Estilização:** Tailwind CSS v4 + Lucide Icons
- **Datas e Utilitários:** `date-fns`, `lodash`, `clsx`, `tailwind-merge`
- **Exportação:** `exceljs` + `file-saver` (download direto no navegador)
- **Persistência atual:** camada modular em [`src/services/`](../src/services/) via `localStorage` (pronta para troca direta para **Firebase Auth + Cloud Firestore** — ver [`docs/DATABASE_FIREBASE.md`](DATABASE_FIREBASE.md))
- **Hospedagem alvo:** Vercel (SPA com `vercel.json`)

### Modelo de Interface (Estilo IDE / VS Code)

A navegação foi projetada para produtividade de escritório:
1. **Activity Bar (barra lateral estreita à esquerda):** alterna entre os grandes módulos (`Dashboard`, `Publicações`, `PJES`, `P1`, `SS-TRANS`, `Mapa de Força`, `Relatórios`, `Admin Master` e `Configurações`).
2. **Sidebar Contextual:** exibe o menu e os subitens correspondentes ao módulo ativo na Activity Bar.
3. **Barra de Abas (`TabBar` + `TabContext`):** permite abrir múltiplas telas simultaneamente (ex.: Grade PJES + Pecúlio + Boletim Interno) sem perder o contexto.
4. **Barra de Período (`PeriodBar`):** define o mês de referência (`YYYY-MM`) compartilhado por todo o sistema.

---

## 2. Mapa Visual de Navegação

```mermaid
flowchart TD
    Auth["AuthProvider (AuthContext)"] -->|Sem sessao| Login["LoginScreen"]
    Auth -->|Autenticado| Shell["AppInner (SidebarLayout + PeriodBar + TabBar)"]
    Shell --> Router["ViewRouter (TabType)"]

    Router --> Dash["DASHBOARD"]
    Dash --> D1["dashboard - Visao Geral"]
    Dash --> D2["system-alerts - Alertas do Sistema"]

    Router --> P1["P1 - SESSAO DE PESSOAL"]
    P1 --> P1A["p1-dashboard - Dashboard P1"]
    P1 --> P1B["p1-peculio - Peculio RH"]
    P1 --> P1C["p1-vacations - Plano Anual de Ferias"]
    P1 --> P1D["p1-absences - Controle de Afastados"]
    P1 --> P1E["p1-roster - Escalas Ordinarias"]

    Router --> PJES["PJES E DIARIAS"]
    PJES --> PJ1["pjes-grade - Grade PJES e Diarias"]
    PJES --> PJ2["pjes-volunteers - Voluntarios e Cotas"]
    PJES --> PJ3["pjes-modalities - Modalidades e Regras"]
    PJES --> PJ4["pjes-rules - Regras de Escalamento"]
    PJES --> PJ5["pjes-compliance - Conferencia de Cotas"]
    PJES --> PJ6["pjes-report - Saida de Escala PJES"]
    PJES --> PJ7["diaria-report - Saida de Escala Diaria"]

    Router --> PUB["PUBLICACOES"]
    PUB --> PB1["p1-public-scales - Escalas Publicas P1"]
    PUB --> PB2["boletim - Boletins Internos BI"]
    PUB --> PB3["report-settings - Modelos e Config."]

    Router --> SST["SS-TRANS"]
    SST --> S1["drivers - Motoristas CNH"]
    SST --> S2["fleet - Gestao de Frota Em Dev"]

    Router --> FM["MAPA DE FORCA"]
    FM --> FM1["force-map - Painel Operacional Diario"]

    Router --> REP["RELATORIOS"]
    REP --> R1["general-reports - Relatorios Gerais"]
    REP --> R2["financial - Relatorio Financeiro"]

    Router --> MST["ADMIN. MASTER (is_master)"]
    MST --> M1["master-trash - Lixeira do Sistema"]
    MST --> M2["master-audit - Auditoria de Logs"]
    MST --> M3["master-users - Gerenciar Usuarios"]

    Router --> CFG["SISTEMA"]
    CFG --> C1["settings - Configuracoes, Robo e Backup"]
```

---

## 3. Catálogo de Módulos e Funcionalidades (Tela a Tela)

### 3.1 Dashboard Geral
- **Visão Geral ([`DashboardView.tsx`](../src/components/views/DashboardView.tsx)):** consolida total de efetivo, indicadores do mês selecionado (prontos, férias, afastados), atalhos rápidos para os módulos e entrada rápida para importação de efetivo via CSV.
- **Alertas do Sistema (`system-alerts`):** espaço reservado no roteador para futuros avisos críticos consolidados.

---

### 3.2 P1 — Sessão de Pessoal *(permissão de edição: `module_p1` ou `is_master`)*

| Tela | Arquivo | O que faz |
| :--- | :--- | :--- |
| **P1 Dashboard** | [`P1DashboardView.tsx`](../src/components/views/P1DashboardView.tsx) | Estatísticas em tempo real do mês selecionado: efetivo total, prontos para serviço, em férias e afastados, com distribuição visual. |
| **Pecúlio (RH)** | [`PersonnelView.tsx`](../src/components/views/PersonnelView.tsx) | Tabela mestre do efetivo com busca, ordenação por antiguidade/posto, edição inline (posto, matrícula, nome de guerra, nome completo, função/unidade), cálculo dinâmico do status no mês, exibição das atribuições na escala ordinária, importação de CSV ([`importService.ts`](../src/utils/importService.ts)) e envio para a Lixeira (*soft delete*). |
| **Plano de Férias** | [`VacationPlanView.tsx`](../src/components/views/VacationPlanView.tsx) | Grade anual de 12 meses para planejar e remover férias por policial com busca rápida e contador mensal. |
| **Afastados** | [`AbsenceManagementView.tsx`](../src/components/views/AbsenceManagementView.tsx) | Registro e edição de `LTS`, `RTS`, `LICENÇA`, `INDISPONÍVEL` e `OUTROS`, com status automático (`VIGENTE`, `PROGRAMADO`, `CONCLUÍDO`), contagem de dias restantes e flag de publicação em BI. |
| **Escalas Ordinárias** | [`OrdinaryScheduleView.tsx`](../src/components/views/OrdinaryScheduleView.tsx) | Montagem das escalas mensais em 3 abas (`OPERACIONAL`, `EXPEDIENTE`, `OFICIAIS`), geração automática de ciclos (`24x72`, `12x36`, `48x144`, `72x216`, Expediente), cópia da escala do mês anterior, verificação de férias/afastamentos e exportação para Excel ([`p1ExcelExport.ts`](../src/logic/p1ExcelExport.ts)). |

---

### 3.3 PJES & Diárias *(permissão de edição: `module_pjes` ou `is_master`)*

| Tela | Arquivo | O que faz |
| :--- | :--- | :--- |
| **Grade PJES** | [`PjesGradeView.tsx`](../src/components/views/PjesGradeView.tsx), [`GradeCell.tsx`](../src/components/views/GradeCell.tsx), [`DiariaSummary.tsx`](../src/components/views/DiariaSummary.tsx) | Matriz mensal (policiais × dias do mês) para lançar plantões PJES e Diárias com detecção instantânea de conflitos, destaque de vagas em déficit, limpeza do mês, resumo de cotas e acesso ao **Robô Gerador** ([`PjesGeneratorModal.tsx`](../src/components/views/PjesGeneratorModal.tsx)). |
| **Voluntários (Aptidão)** | [`PjesVolunteersView.tsx`](../src/components/views/PjesVolunteersView.tsx) | Controle mensal de quem é voluntário para PJES e/ou Diárias, definição do teto de cotas individual e indicador visual de aptidão cruzando férias e afastamentos do mês. |
| **Modalidades (Regras)** | [`PjesModalitiesView.tsx`](../src/components/views/PjesModalitiesView.tsx), [`ShiftTypeModal.tsx`](../src/components/ShiftTypeModal.tsx), [`DiariaTypeModal.tsx`](../src/components/DiariaTypeModal.tsx) | Cadastro e configuração das modalidades PJES e tipos de Diárias: nome, sigla, horário, cor, efetivo por turno, obrigatoriedade de motorista (CNH), máscara de dias da semana, dias específicos do mês, limite manual de cotas e valor unitário (Diárias). |
| **Regras de Escalamento** | [`PjesSchedulingRulesView.tsx`](../src/components/views/PjesSchedulingRulesView.tsx) | Configuração do comportamento do robô: prioridade de folga P1 (1ª, 2ª, última ou nenhuma), espaçamento (`distribute` ou `consecutive`), balanceamento de motoristas e proximidade entre Diária e PJES (`stick`, `avoid`, `none`). |
| **Conferência de Cotas** | [`PjesComplianceView.tsx`](../src/components/views/PjesComplianceView.tsx) | Auditoria comparativa entre a meta teórica/manual esperada de cada modalidade e o total efetivamente escalado no mês. |
| **Saídas de Escala (PJES/Diária)** | [`PjesScaleOutputView.tsx`](../src/components/views/PjesScaleOutputView.tsx) | Visualização formatada por modalidade para conferência, impressão/cópia e download em Excel (`.xlsx`) individual ou consolidado ([`excelExport.ts`](../src/logic/excelExport.ts)). |

> Para detalhes aprofundados das heurísticas de pontuação do algoritmo de escalonamento (`src/logic/pjesAlgorithm.ts`), consulte [`ROBOT_LOGIC.md`](../ROBOT_LOGIC.md).

---

### 3.4 Central de Publicações e Boletim Interno (BI)

| Tela | Arquivo | O que faz |
| :--- | :--- | :--- |
| **Boletins Internos** | [`BoletimManagementView.tsx`](../src/components/views/BoletimManagementView.tsx), [`BoletimOutputView.tsx`](../src/components/views/BoletimOutputView.tsx) | Criação e gestão de BIs (`RASCUNHO` / `PUBLICADO`) divididos nas 4 partes regulamentares. Possui automações em [`boletimLogic.ts`](../src/logic/boletimLogic.ts): **1ª Parte (Serviços Diários)** puxa automaticamente Oficial de Operações, Fiscalização PE Seguro, Graduado de Operações e Central de Operações (agrupando sexta, sábado e domingo nos BIs de sexta-feira); **3ª Parte (Administrativa)** importa férias (no dia 01) e afastamentos ainda não publicados e marca-os como publicados. Inclui cópia em HTML rico ([`copyUtils.ts`](../src/lib/copyUtils.ts)). |
| **Escalas Públicas P1** | [`P1ScalePublicView.tsx`](../src/components/views/P1ScalePublicView.tsx) | Formatação pronta para divulgação/publicação das escalas ordinárias da P1. |
| **Modelos / Config.** | [`ReportSettingsView.tsx`](../src/components/views/ReportSettingsView.tsx) | Customização de cabeçalhos, OME, comandante e textos padrão usados nas saídas de relatórios e escalas. |

---

### 3.5 SS-TRANS — Seção de Transportes *(permissão de edição: `module_sstran` ou `is_master`)*

| Tela | Arquivo | Status / O que faz |
| :--- | :--- | :--- |
| **Motoristas** | [`SSTransDriversView.tsx`](../src/components/views/SSTransDriversView.tsx) | Marcação de policiais habilitados como motoristas (`is_driver`), controle de número, categoria e validade da CNH (alimenta diretamente o requisito de motorista no Robô PJES). |
| **Gestão de Frota** | [`SSTransFleetView.tsx`](../src/components/views/SSTransFleetView.tsx) | **Em desenvolvimento.** A camada de dados (`vehicleService`, `vehicleLogService`, `maintenanceService`) já está estruturada em [`src/services/fleetService.ts`](../src/services/fleetService.ts). |

---

### 3.6 Mapa de Força e Relatórios

- **Mapa de Força ([`ForceMapView.tsx`](../src/components/views/ForceMapView.tsx)):** painel operacional por data selecionada que cruza simultaneamente o efetivo empregado na **Ordinária P1**, no **PJES** e em **Diárias**, dando visão imediata da tropa no terreno.
- **Relatório Financeiro ([`FinancialReportView.tsx`](../src/components/views/FinancialReportView.tsx)):** calcula o valor mensal a receber por policial somando cotas PJES (multiplicadas pelo valor unitário configurável em `robot_settings`) e Diárias (multiplicadas pelo valor de cada tipo), com exportação para `.xlsx`.
- **Relatórios Gerais ([`GeneralReportsView.tsx`](../src/components/views/GeneralReportsView.tsx)):** visão sintética de indicadores gerais de escalas.

---

### 3.7 Painel Admin Master *(visível apenas quando `roles.is_master === true`)*

- **Lixeira do Sistema ([`MasterTrashView.tsx`](../src/components/views/MasterTrashView.tsx)):** lista policiais e viaturas arquivados (`is_active: false`) com restauração individual ou em lote.
- **Auditoria de Logs ([`MasterAuditView.tsx`](../src/components/views/MasterAuditView.tsx)):** tabela de eventos críticos com inspeção lado a lado de `old_data` vs `new_data` em JSON e ação de rollback.
- **Gerenciar Usuários ([`MasterUsersView.tsx`](../src/components/views/MasterUsersView.tsx)):** cadastro, remoção e alternância de permissões modulares (`is_master`, `module_p1`, `module_pjes`, `module_sstran`).

---

### 3.8 Sistema / Configurações
- **Configurações ([`SettingsView.tsx`](../src/components/views/SettingsView.tsx)):** exibe o status do armazenamento web, embute o ajuste fino dos pesos do robô ([`RobotHeuristicsSettings.tsx`](../src/components/RobotHeuristicsSettings.tsx)) e oferece **Exportação/Restauração de Backup em `.json`** ([`backupService.ts`](../src/utils/backupService.ts)).

---

## 4. Arquitetura Técnica e Fluxo de Dados

```mermaid
flowchart LR
    UI["Views e Modais (src/components/views)"] --> Router["ViewRouter + TabContext"]
    App["App.tsx (Orquestrador + Memos P1/PJES)"] --> Router
    App --> Hooks["Custom Hooks (src/hooks/)"]
    UI --> Logic["Logica Pura (src/logic/)"]
    Hooks --> Services["Camada de Servicos (src/services/)"]
    UI --> Services
    Services --> Storage["storage.ts (localStorage agora / Firestore no futuro)"]
    Auth["AuthContext"] --> App
    Auth --> UI
```

### Mapa de Pastas e Responsabilidades

| Pasta / Arquivo | Papel na Arquitetura |
| :--- | :--- |
| [`src/App.tsx`](../src/App.tsx) | Orquestra hooks globais, calcula mapas memoizados (`personnelAssignments`, `ordinaryOperationalDays`, `ordinaryOfficeServices`) e envolve o app com `TabProvider` e `SidebarLayout`. |
| [`src/context/`](../src/context/) | `AuthContext.tsx` (autenticação e roles RBAC) e `TabContext.tsx` (gerenciamento de abas abertas). |
| [`src/hooks/`](../src/hooks/) | Estado e ações de domínio (`usePersonnel`, `useP1Management`, `useOrdinarySchedules`, `useShiftData`, `useSchedules`, `useDiariaData`, `useDiariaSchedules`, `useSSTrans`, `useNavigationState`). |
| [`src/services/`](../src/services/) | Acesso a dados modularizado por domínio (`storage`, `personnelService`, `pjesService`, `diariaService`, `p1Service`, `fleetService`, `systemService`). Ponto único a ser trocado pelo Firebase Firestore. |
| [`src/logic/`](../src/logic/) | Regras puras sem acoplamento de UI: `pjesAlgorithm.ts` (robô heurístico), `conflictService.ts` (validação de choques de horário), `quotaService.ts` (cálculo de cotas), `boletimLogic.ts` (regras do BI), `pjesReportLogic.ts`, `excelExport.ts` e `p1ExcelExport.ts`. |
| [`src/components/`](../src/components/) | Layout principal (`SidebarLayout`, `PeriodBar`, `TabBar`, `ViewRouter`), modais (`ShiftTypeModal`, `DiariaTypeModal`, `RobotHeuristicsSettings`, `CSVImporter`, `LoginScreen`) e todas as telas em `src/components/views/`. |
| [`src/types/index.ts`](../src/types/index.ts) | Interfaces TypeScript compartilhadas (`Person`, `ShiftType`, `DiariaType`, `MonthlyRoster`, `TabType`, `RobotWeights`, `SchedulingRules`) e tabela de antiguidade (`RANK_ORDER`). |
| [`src/utils/`](../src/utils/) | `backupService.ts` (export/import JSON web) e `importService.ts` (parser de CSV de efetivo em dois formatos). |
| [`docs/`](./) | Documentação técnica do projeto (`MAPA_DO_SISTEMA.md` e `DATABASE_FIREBASE.md`). |

---

## 5. Regras de Negócio Críticas

1. **Hierarquia Militar e Antiguidade (`RANK_ORDER` em `src/types/index.ts`):** ordenação automática de `CEL` (peso 1) até `SD` (peso 13), utilizada em listas de efetivo, relatórios e como critério de desempate do Robô PJES.
2. **Peso de Cota por Duração (`quotaService.ts`):** turnos com duração superior a 22 horas (`> 1320` minutos, ex.: plantão 24h) contabilizam **2 cotas**; demais turnos contabilizam **1 cota**.
3. **Detecção de Conflitos (`conflictService.ts`):** antes de alocar um policial em um dia, o sistema verifica 4 barreiras:
   - Serviço Ordinário Operacional (24h) no mesmo dia;
   - Sobreposição de horário com Expediente administrativo;
   - Sobreposição com outro plantão PJES no mesmo dia (incluindo turnos que viram a meia-noite);
   - Sobreposição com Diária lançada no mesmo dia.
4. **Publicação Única em BI (`p1Service.ts` / `boletimLogic.ts`):** férias e afastamentos guardam `published_in_bi_id` para não serem publicados em duplicidade em boletins futuros.
5. **Soft Delete (`is_active`):** excluir um policial ou viatura apenas marca `is_active = false`, preservando integridade histórica e permitindo recuperação no Painel Master.

---

## 6. Status Atual e Roadmap Recomendado

### Pronto no modo Web
- Todas as telas de P1, PJES, Diárias, Publicações/BI, Motoristas, Mapa de Força, Financeiro, Painel Master e Backup/Exportação Excel compilando e rodando 100% no navegador.

### Próximos passos naturais
1. **Integração com Firebase (Auth + Firestore):** seguir o roteiro em [`docs/DATABASE_FIREBASE.md`](DATABASE_FIREBASE.md), conectando `src/context/AuthContext.tsx` e os 6 arquivos de `src/services/`.
2. **Deploy contínuo na Vercel:** importar este repositório na Vercel e configurar as variáveis `VITE_FIREBASE_*` de `.env.example`.
3. **Implementar telas pendentes:** concluir a interface de **Gestão de Frota** (`SSTransFleetView.tsx`) consumindo `fleetService.ts` e o feed de **Alertas do Sistema** (`system-alerts`).
4. **Refatoração gradual de manutenibilidade (dívida técnica conhecida):**
   - Modularizar componentes extensos (`BoletimManagementView.tsx`, `PjesGradeView.tsx`, `OrdinaryScheduleView.tsx` e `SidebarLayout.tsx`) extraindo subcomponentes e hooks auxiliares.
   - Aplicar *code-splitting* (`React.lazy` / `manualChunks` no Vite) para reduzir o tamanho do bundle principal (~1,5 MB antes de gzip, ~444 KB gzipped).
