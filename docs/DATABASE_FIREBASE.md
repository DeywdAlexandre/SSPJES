# Arquitetura do Banco de Dados (Cloud Firestore & Cloud Storage R2)

Documentação completa do modelo de dados em produção no projeto **`cipm-c5bae`** (`southamerica-east1`, plano **Blaze**), alinhada 1:1 com [`firestore.rules`](../firestore.rules), [`src/lib/permissions.ts`](../src/lib/permissions.ts), [`src/services/migrationService.ts`](../src/services/migrationService.ts) e [`cloudflare-backup-worker/src/firestoreExport.ts`](../cloudflare-backup-worker/src/firestoreExport.ts).

**Última Revisão:** 16/12/2026

---

## 1. Visão Geral e Estratégia de Otimização

- **Motor Principal:** Cloud Firestore (NoSQL orientado a documentos) com acesso protegido por Firebase Authentication (Google Sign-In e E-mail/Senha) restrito a usuários convidados (`user_invites`).
- **Otimização de Leituras (Plano Blaze) & Travas Temporais:**
  - **Frontend:** cache persistente offline multi-aba (`persistentLocalCache` + `persistentMultipleTabManager` em [`src/lib/firebase.ts`](../src/lib/firebase.ts)), cache TTL em memória ([`src/services/memoryCache.ts`](../src/services/memoryCache.ts)), flags por aba (`getDomainReadFlags`) e **travas temporais** para não ler históricos de vários anos (`p1_vacations` com `year >= anoSelecionado - 1`, `p1_absences` abertas + janela ativa, `p1_boletins` com `limit(60)` e `maintenance_notes` abertas + `80` recentes).
  - **Servidor MCP:** cache TTL em memória ([`mcp-server/src/domain/ttlCache.ts`](../mcp-server/src/domain/ttlCache.ts)) com atualização **write-through** após escritas, trava mensal via range `FieldPath.documentId()` em `getPersonMonthScheduleSlice`, filtros temporais em férias/afastamentos, gravação em lote `applyBulkImport` (`db.batch()` até 400 ops) e rate limiter deslizante (HTTP `429`).
- **Backup Automático:** Worker na Cloudflare (`backup-9cipm`) realiza exportação completa diária às `03:00` (Recife) para o bucket **Cloudflare R2** `backups-9cipm` em formato `.json.gz` (versão `2.1`).

---

## 2. Diagrama de Entidade-Relacionamento (Coleções Reais)

```mermaid
erDiagram
    user_invites ||--o| users : "libera_primeiro_login"
    users ||--o{ mcp_tokens : "possui_integracao"

    personnel ||--o{ p1_vacations : "possui"
    personnel ||--o{ p1_absences : "afastamento"
    personnel ||--o{ schedules : "escalado_pjes"
    personnel ||--o{ diaria_schedules : "escalado_diaria"
    personnel ||--o{ schedule_blocks : "bloqueios_permutas"
    personnel ||--o| pjes_volunteers : "cotas_mes"
    personnel }o--o{ vehicles : "assigned_driver_ids"

    external_personnel ||--o{ schedules : "apoio_externo_pjes"
    external_personnel ||--o{ diaria_schedules : "apoio_externo_diaria"
    external_personnel ||--o| pjes_volunteers : "cotas_externo"

    shift_types ||--o{ schedules : "modalidade_pjes"
    diaria_types ||--o{ diaria_schedules : "modalidade_diaria"

    permuta_campaigns ||--o{ submissions : "coleta_publica"
    p1_boletins ||--o{ sections : "subcolecao"

    rental_companies ||--o{ vehicles : "fornece"
    vehicles ||--o{ vehicle_logs : "historico_km"
    vehicles ||--o{ maintenance_notes : "manutencao"
```

---

## 3. Catálogo Completo de Coleções (`firestore.rules`)

### A. Acesso, RBAC e Integrações
| Coleção | ID do Documento | Campos Principais | Observações |
| :--- | :--- | :--- | :--- |
| **`user_invites`** | E-mail em minúsculas | `email`, `full_name`, `is_master`, `permissions`, `module_p1`, `module_pjes`, `module_sstran`, `invited_by` | Lista fechada de acesso ao sistema; blindagem protege convite do Master Principal. |
| **`users`** | `uid` do Firebase Auth | `email`, `name`, `is_master`, `permissions` (mapa 22 chaves `none`/`view`/`edit`), flags legadas derivadas | Usuário só lê o próprio doc ou Master lê/edita todos (exceto Master Principal). |
| **`mcp_tokens`** | Aleatório / ID | `label`, `user_email`, `user_name`, `token_hash` (SHA-256), `token_preview`, `scopes`, `mode` (`operator` ou `tropa_read`), `active`, `usage_count`, `last_used_at` | Gerenciado apenas por Masters no painel Web; validado pelo MCP Server via Admin SDK. |
| **`audit_logs`** | Aleatório | `actor_email`, `action`, `target_collection`, `target_id`, `details`, `created_at` | Coleção **append-only** (criação autenticada, leitura Master, `update`/`delete` proibidos). |
| **`robot_settings`** | Chave fixa ou mensal | `value` (objeto `SchedulingRules` global legado ou `scheduling_rules_YYYY-MM` por mês) | Configurações do robô PJES/Diárias (herda do mês anterior ao abrir mês novo) e do sistema. |

### B. Efetivo (Orgânico e Externo) & P1
| Coleção | Campos Principais | Soft Delete | Observações |
| :--- | :--- | :---: | :--- |
| **`personnel`** | `id_number`, `rank`, `war_name`, `full_name`, `role`, `phone`, `birth_date`, `current_status`, `status_obs`, `is_driver`, `cnh_number`, `cnh_category`, `cnh_validity`, `driver_bi_designation`, `ccve_status`, `ccve_validity`, `is_active`, `deleted_at` | Sim | Efetivo orgânico exclusivo da 9ª CIPM (Pecúlio + SS-TRANS Motoristas). |
| **`external_personnel`** | `id_number`, `rank`, `war_name`, `full_name`, `ome_origin`, `phone`, `is_driver`, `is_active`, `deleted_at` | Sim | Policiais de outras OMEs isolados do Pecúlio para escalas PJES/Diárias. |
| **`p1_vacations`** | `personnel_id`, `month`, `year`, `days`, `obs` | Não | Bloqueia o mês inteiro no robô PJES/Diárias e contabiliza no Mapa de Força. |
| **`p1_absences`** | `personnel_id`, `type`, `start_date` (ISO), `end_date` (ISO ou `null`), `obs` | Não | Suporta bloqueio exato por intervalo de dias dentro do mês. |
| **`p1_rosters`** | `month_year`, `type` (`OPERACIONAL`/`EXPEDIENTE`/`OFICIAIS`), `services[]` (`title`, `roster_lines[]` com `assignments[]`) | Não | Define lotação, dias de ordinária e títulos usados em `target_service_titles`. |
| **`p1_boletins`** | `number`, `date`, `title`, `status`, `created_at` | Não | Possui subcoleção **`sections/{sectionId}`** para partes do BI. |

### C. PJES, Diárias & Coleta Externa
| Coleção | Campos Principais | Soft Delete | Observações |
| :--- | :--- | :---: | :--- |
| **`shift_types`** | `month_iso` (`YYYY-MM`, legado `2026-12`), `name`, `abbreviation`, `start_time`, `end_time`, `personnel_count`, `days_mask`, `specific_days`, `requires_driver` (`0 \| 1 \| 2`), `target_group_mode`, `target_group`, `target_service_titles[]`, `deleted_at` | Sim | Modalidades PJES vinculadas ao mês (com clonagem seletiva entre meses e datas específicas obrigatórias). |
| **`diaria_types`** | Mesma estrutura mensal (`month_iso`), horários, vagas, valor, motorista (`0 \| 1 \| 2`) e grupo-alvo | Sim | Modalidades de Diárias (OPS) vinculadas ao mês. |
| **`schedules`** | `month_year`, `personnel_id`, `day`, `shift_abbrev` (ou mapa `${personnel_id}-${day}`) | Não | Escalas PJES mensais lançadas manualmente, pelo robô ou via MCP. |
| **`diaria_schedules`** | `month_year`, `personnel_id`, `day`, `diaria_type_id` | Não | Escalas mensais de Diárias. |
| **`schedule_blocks`** | `month_year`, `personnel_id`, `day`, `reason` (`MANUAL` / `PERMUTA_ENTRA` / `PERMUTA_SAI`), `note`, `updated_by` | Não | Bloqueios `X` na grade PJES/Diárias e permutas coletadas da tropa. |
| **`pjes_volunteers`** | `month_year`, `personnel_id`, `is_volunteer`, `quota_limit`, `is_diaria_volunteer`, `diaria_quota_limit` | Não | Isolamento entre voluntariado PJES e OPS/Diárias no mês. |
| **`permuta_campaigns`** | `token`, `month_year`, `title`, `active`, `expires_at`, `created_by` | Não | Campanhas do link público `/permutas/:token`. Contém subcoleção **`submissions/{personnelId}`** para respostas individuais (permutas e voluntariado OPS/cotas). |

### D. Frota (SS-TRANS)
| Coleção | Campos Principais | Soft Delete | Observações |
| :--- | :--- | :---: | :--- |
| **`rental_companies`** | `name`, `cnpj`, `contact`, `phone`, `contract_number` | Não | Locadoras de viaturas. |
| **`vehicles`** | `prefix`, `plate`, `model`, `brand`, `year`, `status` (`DISPONIVEL` / `EM_USO` / `MANUTENCAO` / `BAIXADA`), `km_current`, `rental_company_id`, `assigned_driver_ids[]`, `deleted_at` | Sim | Relação 1:N entre viaturas e motoristas habilitados no módulo SS-TRANS. |
| **`vehicle_logs`** | `vehicle_id`, `driver_id`, `km_start`, `km_end`, `fuel_liters`, `date`, `obs` | Não | Histórico de deslocamento, KM e abastecimento. |
| **`maintenance_notes`** | `vehicle_id`, `title`, `description`, `priority`, `resolved`, `created_at` | Não | Ordens de serviço e ocorrências mecânicas da viatura. |

---

## 4. Modelo de Segurança (`firestore.rules`) e RBAC

1. **Bloqueio Padrão (Default Deny):** toda coleção fora do catálogo recebe `allow read, write: if false;`.
2. **Hierarquia Master:**
   - **Master Principal (`deywd12@gmail.com`):** possui controle irrestrito e é **blindado diretamente nas regras do Firestore** — nenhum Master secundário pode alterar, rebaixar, revogar ou excluir seu documento em `users` ou `user_invites`.
   - **Master Secundário (`is_master: true`):** gerencia operadores comuns, usuários e tokens MCP sem risco de remover o Master Principal.
3. **RBAC Granular por Aba (`src/lib/permissions.ts`):**
   - 22 chaves de permissão com níveis `none`, `view` ou `edit`:
     - Visão Geral: `dashboard`, `force-map`
     - P1: `p1-dashboard`, `p1-peculio`, `p1-vacations`, `p1-absences`, `p1-roster`
     - PJES: `pjes-grade` *(cobre também `pjes-central`)*, `pjes-volunteers` *(cobre também `pjes-external`)*, `pjes-permutas`, `pjes-modalities`, `pjes-rules`, `pjes-compliance`, `pjes-outputs`
     - Publicações: `boletim`, `p1-public-scales`, `report-settings`
     - SS-TRANS & Relatórios: `drivers`, `fleet`, `financial`, `general-reports`
     - Sistema: `settings`
   - As abas administrativas (`master-users`, `master-mcp`, `master-trash`, `master-audit`) são exclusivas para `is_master: true`.
4. **Coleta Pública sem Login (`/permutas/:token`):** `permuta_campaigns` e `submissions` aceitam leitura/escrita controlada em `firestore.rules` apenas quando a campanha possui token válido e status ativo, preservando as demais coleções administrativas bloqueadas ao público.

---

## 5. Estratégia de Backup & Restauração (v2.1 + Cloudflare R2)

- **Exportação Automática (Cloudflare Worker):** exporta 20 coleções principais (incluindo subcoleções `p1_boletins/*/sections` e `permuta_campaigns/*/submissions`, além de `users` e `user_invites`) em snapshot JSON v2.1 comprimido com gzip (`.json.gz`), com retenção automática de **30 backups diários** e **12 backups mensais**.
- **Exportação Manual via Interface (`migrationService.ts` v2.1):** exporta as coleções operacionais + subcoleções diretamente pelo navegador do administrador.
- **Modos de Restauração (`importFirestoreSnapshot` + `BackupRestoreModeModal.tsx`):**
  - **Modo Aditivo (`merge`, padrão/recomendado):** grava e atualiza os registros do snapshot com `{ merge: true }`, preservando qualquer escala ou cadastro criado depois do backup.
  - **Modo Limpo (`replace`, destrutivo — exige digitar `LIMPAR`):** executa *upsert-then-prune* nas 18 coleções operacionais (incluindo subcoleções `sections` e `submissions`), removendo registros criados após o snapshot para espelhar exatamente o estado daquele backup.
  - **Proteção de Credenciais:** em **ambos os modos**, `users`, `user_invites`, `mcp_tokens` e `audit_logs` nunca são removidos nem sobrescritos pelo restaurador web, e `memoryCache.ts` é limpo ao término.
