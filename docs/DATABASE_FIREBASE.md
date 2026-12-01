# Estrutura do Banco de Dados e Migração para Cloud Firestore (Firebase)

Este documento descreve **como o banco de dados funcionava originalmente** (SQLite / PocketBase) e apresenta a **modelagem otimizada recomendada para o Cloud Firestore** (escopo de unidade única, ex.: 9ª CIPM), pronta para ser implementada no projeto web.

---

## 1. Visão Geral: Antes vs. Depois

Originalmente, o sistema utilizava um banco relacional (**SQLite** local com **19 tabelas**, posteriormente espelhado no **PocketBase**). No **Cloud Firestore** (NoSQL orientado a documentos e cobrado por operação de leitura/escrita), replicar tabelas relacionais 1:1 gera excesso de leituras no plano gratuito (*Spark Plan* — 50.000 leituras/dia) e obriga múltiplos JOINs no navegador.

### Principais otimizações adotadas nesta arquitetura

1. **Escala Ordinária em documento mensal único (`p1_rosters/{YYYY-MM}`):**
   - **Antes:** 3 tabelas relacionais (`p1_service_blocks` → `p1_roster_lines` → `p1_roster_assignments`) com consultas encadeadas e exclusão em cascata manual.
   - **Depois:** 1 documento por mês contendo o array `services` (blocos, linhas e designações embutidos). Carregar a escala inteira do mês custa **1 única leitura**.
2. **IDs determinísticos para evitar duplicatas e consultas extras:**
   - Em `schedules`, `diaria_schedules`, `pjes_volunteers` e `p1_vacations`, o ID do documento é composto pela chave de negócio (ex.: `${personnelId}_${YYYY-MM-DD}`). Isso permite `setDoc(..., { merge: true })` direto sem precisar buscar antes se o registro já existe.
3. **Configurações indexadas pela própria chave (`robot_settings/{key}`):**
   - Cada configuração (`pjes_quota_value`, `algorithm_weights`, `p1_bi_config`) usa a própria chave como Document ID.
4. **Saneamento do esquema legado:**
   - **Descartadas:** tabelas temporárias de debug do schema antigo (`temp_debug`, `test_col`).
   - **Padronizadas:** inconsistências de nomes em viaturas/deslocamentos (`mileage` vs `km`) foram unificadas conforme os contratos atuais em `src/services/fleetService.ts` (`km`, `fuel_level`, `departure_km`, `arrival_km`, `destination`).
5. **Soft Delete (`is_active`):**
   - `personnel` e `vehicles` usam `is_active: boolean` para suportar a **Lixeira do Sistema** (`MasterTrashView.tsx`) sem quebrar referências históricas em escalas ou boletins.

---

## 2. Diagrama de Entidades e Relacionamentos (Modelo Firestore)

```mermaid
erDiagram
    USERS {
        string uid PK
        string name
        string email
        boolean is_master
        boolean module_p1
        boolean module_pjes
        boolean module_sstran
    }

    PERSONNEL {
        string id PK
        string id_number
        string rank
        string war_name
        string full_name
        string role
        string current_status
        number is_volunteer
        number quota_limit
        number is_diaria_volunteer
        number diaria_quota_limit
        number is_driver
        boolean is_active
    }

    SHIFT_TYPES {
        string id PK
        string name
        string abbreviation
        string start_time
        string end_time
        string color
        number personnel_count
        number requires_driver
        string days_mask
        string specific_days
        number custom_quota_limit
    }

    SCHEDULES {
        string id PK "personnelId_YYYY-MM-DD"
        string personnel FK
        string date_iso
        string shift_code
    }

    PJES_VOLUNTEERS {
        string id PK "YYYY-MM_personnelId"
        string personnel FK
        string month_iso
        number is_volunteer
        number quota_limit
        number is_diaria_volunteer
        number diaria_quota_limit
    }

    DIARIA_TYPES {
        string id PK
        string name
        string abbreviation
        string color
        number value
        number personnel_count
        number requires_driver
        string days_mask
    }

    DIARIA_SCHEDULES {
        string id PK "personnelId_YYYY-MM-DD"
        string personnel FK
        string date_iso
        string diaria_type FK
    }

    P1_VACATIONS {
        string id PK "YYYY_M_personnelId"
        string personnel_id FK
        number year
        number month
        string published_in_bi_id FK
    }

    P1_ABSENCES {
        string id PK
        string personnel_id FK
        string type
        string start_date
        string end_date
        string observations
        string published_in_bi_id FK
    }

    P1_ROSTERS {
        string id PK "YYYY-MM"
        array services "ServiceBlock[] embutido"
    }

    P1_BOLETINS {
        string id PK
        number number
        number year
        string date_iso
        string status
    }

    P1_BOLETIN_SECTIONS {
        string id PK "subcolecao sections"
        number part_number
        string section_title
        string content
        number sort_order
    }

    VEHICLES {
        string id PK
        string prefix
        string plate
        string model
        string status
        number km
        string fuel_level
        boolean is_active
    }

    VEHICLE_LOGS {
        string id PK
        string vehicle_id FK
        string personnel_id FK
        string date_iso
        number departure_km
        number arrival_km
        string destination
    }

    MAINTENANCE_NOTES {
        string id PK
        string vehicle_id FK
        string date_iso
        string description
        number cost
        string workshop
    }

    ROBOT_SETTINGS {
        string key PK
        string value "JSON serializado ou valor"
    }

    AUDIT_LOGS {
        string id PK
        string collection_name
        string record_id
        string action
        string admin_id FK
        string created
    }

    PERSONNEL ||--o{ SCHEDULES : "alocado em"
    PERSONNEL ||--o{ PJES_VOLUNTEERS : "habilita cota em"
    PERSONNEL ||--o{ DIARIA_SCHEDULES : "recebe"
    DIARIA_TYPES ||--o{ DIARIA_SCHEDULES : "tipifica"
    PERSONNEL ||--o{ P1_VACATIONS : "goza"
    PERSONNEL ||--o{ P1_ABSENCES : "registra"
    P1_BOLETINS ||--o{ P1_VACATIONS : "publica"
    P1_BOLETINS ||--o{ P1_ABSENCES : "publica"
    P1_BOLETINS ||--|{ P1_BOLETIN_SECTIONS : "contem"
    VEHICLES ||--o{ VEHICLE_LOGS : "movimenta"
    PERSONNEL ||--o{ VEHICLE_LOGS : "conduz"
    VEHICLES ||--o{ MAINTENANCE_NOTES : "possui"
    USERS ||--o{ AUDIT_LOGS : "executa"
```

---

## 3. Tabela De → Para (Relacional → Firestore → Código Web)

| Origem (SQLite / PocketBase) | Coleção / Caminho no Firestore | Padrão do Document ID | Serviço Responsável |
| :--- | :--- | :--- | :--- |
| `users` | `users/{uid}` | UID do Firebase Auth | [`src/services/systemService.ts`](../src/services/systemService.ts) |
| `personnel` | `personnel/{id}` | Auto ID ou `p_...` | [`src/services/personnelService.ts`](../src/services/personnelService.ts) |
| `shift_types` | `shift_types/{id}` | Auto ID ou slug (`MP`, `RUR`, `OPS`) | [`src/services/pjesService.ts`](../src/services/pjesService.ts) |
| `schedules` | `schedules/{id}` | `${personnelId}_${YYYY-MM-DD}` | [`src/services/pjesService.ts`](../src/services/pjesService.ts) |
| `pjes_volunteers` | `pjes_volunteers/{id}` | `${YYYY-MM}_${personnelId}` | [`src/services/pjesService.ts`](../src/services/pjesService.ts) |
| `diaria_types` | `diaria_types/{id}` | Auto ID | [`src/services/diariaService.ts`](../src/services/diariaService.ts) |
| `diaria_schedules` | `diaria_schedules/{id}` | `${personnelId}_${YYYY-MM-DD}` | [`src/services/diariaService.ts`](../src/services/diariaService.ts) |
| `p1_vacations` | `p1_vacations/{id}` | `${year}_${month}_${personnelId}` | [`src/services/p1Service.ts`](../src/services/p1Service.ts) |
| `p1_absences` | `p1_absences/{id}` | Auto ID | [`src/services/p1Service.ts`](../src/services/p1Service.ts) |
| `p1_service_blocks` + `p1_roster_lines` + `p1_roster_assignments` | `p1_rosters/{YYYY-MM}` *(embutido)* | `${YYYY-MM}` (ex.: `2026-12`) | [`src/services/p1Service.ts`](../src/services/p1Service.ts) |
| `p1_boletins` | `p1_boletins/{id}` | Auto ID | [`src/services/p1Service.ts`](../src/services/p1Service.ts) |
| `p1_boletin_sections` | `p1_boletins/{biId}/sections/{secId}` *(subcoleção)* | `part_${partNumber}_${slug}` | [`src/services/p1Service.ts`](../src/services/p1Service.ts) |
| `vehicles` | `vehicles/{id}` | Auto ID | [`src/services/fleetService.ts`](../src/services/fleetService.ts) |
| `vehicle_logs` | `vehicle_logs/{id}` | Auto ID | [`src/services/fleetService.ts`](../src/services/fleetService.ts) |
| `maintenance_notes` | `maintenance_notes/{id}` | Auto ID | [`src/services/fleetService.ts`](../src/services/fleetService.ts) |
| `robot_settings` | `robot_settings/{key}` | A própria chave (`pjes_quota_value`, etc.) | [`src/services/systemService.ts`](../src/services/systemService.ts) |
| `audit_logs` | `audit_logs/{id}` | Auto ID | [`src/services/systemService.ts`](../src/services/systemService.ts) |
| `shift_targets` | *(Opcional futuro)* | `${shiftTypeId}_${YYYY-MM-DD}` | — |
| `temp_debug`, `test_col` | **Descartadas** (lixo de testes) | — | — |

---

## 4. Especificação Detalhada das Coleções no Firestore

> Todos os exemplos abaixo usam **dados fictícios** apenas para ilustrar tipos e estrutura.

### 4.1 `users/{uid}`
Armazena o perfil e as permissões modulares de cada usuário autenticado no Firebase Auth.

| Campo | Tipo | Obrigatório | Descrição |
| :--- | :--- | :--- | :--- |
| `name` | `string` | Sim | Nome de exibição do operador |
| `email` | `string` | Sim | E-mail cadastrado no Firebase Auth |
| `username` | `string` | Não | Identificador curto opcional |
| `is_master` | `boolean` | Sim | Acesso total + Painel Master |
| `module_p1` | `boolean` | Sim | Permissão de edição na P1 (Pecúlio, Férias, Afastamentos, Ordinária, BI) |
| `module_pjes` | `boolean` | Sim | Permissão de edição em PJES e Diárias |
| `module_sstran` | `boolean` | Sim | Permissão de edição em SS-TRANS (Motoristas e Viaturas) |
| `created` | `string` (ISO) | Sim | Data de criação |

```json
{
  "name": "Administrador Exemplo",
  "email": "admin@exemplo.local",
  "username": "admin_exemplo",
  "is_master": true,
  "module_p1": true,
  "module_pjes": true,
  "module_sstran": true,
  "created": "2026-12-01T12:00:00.000Z"
}
```

---

### 4.2 `personnel/{id}`
Cadastro mestre do efetivo (Pecúlio / RH).

| Campo | Tipo | Obrigatório | Descrição |
| :--- | :--- | :--- | :--- |
| `id_number` | `string` | Sim | Matrícula (validar unicidade na aplicação) |
| `rank` | `string` | Sim | Posto/Graduação (`SD`, `CB`, `3 SGT`, `CAP`, etc.) |
| `war_name` | `string` | Sim | Nome de guerra |
| `full_name` | `string` | Não | Nome completo |
| `role` | `string` | Não | Unidade / Função P1 (usado pelo robô para match de localidade) |
| `current_status` | `string` | Sim | Padrão: `"ATIVO"` |
| `status_start_date` | `string` | Não | Data inicial do status (`YYYY-MM-DD` ou `""`) |
| `status_end_date` | `string` | Não | Data final do status (`YYYY-MM-DD` ou `""`) |
| `status_obs` | `string` | Não | Observação de status |
| `is_volunteer` | `number` (`0\|1`) | Sim | Flag legada de voluntário PJES (mantida por compatibilidade com `Person`) |
| `quota_limit` | `number` | Sim | Limite padrão de cotas PJES |
| `is_diaria_volunteer` | `number` (`0\|1`) | Sim | Flag legada de voluntário de diárias |
| `diaria_quota_limit` | `number` | Sim | Limite padrão de diárias |
| `is_driver` | `number` (`0\|1`) | Sim | `1` se habilitado como motorista SS-TRANS |
| `cnh_number` | `string` | Não | Número da CNH |
| `cnh_category` | `string` | Não | Categoria (`AB`, `B`, `D`, etc.) |
| `cnh_validity` | `string` | Não | Validade (`YYYY-MM-DD`) |
| `is_active` | `boolean` | Sim | `true` ativo; `false` na Lixeira (Soft Delete) |

```json
{
  "id_number": "0001234",
  "rank": "SD",
  "war_name": "SILVA EXEMPLO",
  "full_name": "JOÃO DA SILVA EXEMPLO",
  "role": "GT SEDE",
  "current_status": "ATIVO",
  "status_start_date": "",
  "status_end_date": "",
  "status_obs": "",
  "is_volunteer": 0,
  "quota_limit": 0,
  "is_diaria_volunteer": 0,
  "diaria_quota_limit": 0,
  "is_driver": 1,
  "cnh_number": "00000000000",
  "cnh_category": "AB",
  "cnh_validity": "2029-05-20",
  "is_active": true
}
```

---

### 4.3 `shift_types/{id}`
Modalidades PJES e regras do algoritmo gerador.

| Campo | Tipo | Obrigatório | Descrição |
| :--- | :--- | :--- | :--- |
| `name` | `string` | Sim | Nome completo da modalidade |
| `abbreviation` | `string` | Sim | Sigla única exibida na grade (`MP`, `RUR`, `OPS`) |
| `start_time` | `string` | Sim | Horário de início (`HH:mm`) |
| `end_time` | `string` | Sim | Horário de término (`HH:mm`) |
| `color` | `string` | Sim | Cor hexadecimal (`#4ec9b0`) |
| `personnel_count` | `number` | Sim | Quantidade de vagas por dia |
| `requires_driver` | `number` (`0\|1`) | Sim | `1` se exige ao menos 1 motorista |
| `days_mask` | `string` | Sim | Dias da semana ativos (`0` dom ... `6` sáb), ex.: `"1,2,3,4,5"` |
| `specific_days` | `string` | Não | Dias específicos do mês separados por vírgula (ex.: `"1,15"`) |
| `custom_quota_limit` | `number` | Sim | Limite específico da modalidade (`0` = sem limite extra) |

```json
{
  "name": "MINISTÉRIO PÚBLICO",
  "abbreviation": "MP",
  "start_time": "07:00",
  "end_time": "19:00",
  "color": "#4ec9b0",
  "personnel_count": 1,
  "requires_driver": 0,
  "days_mask": "1,2,3,4,5",
  "specific_days": "",
  "custom_quota_limit": 0
}
```

---

### 4.4 `schedules/{personnelId}_{YYYY-MM-DD}`
Lançamentos da grade PJES. **Usar ID determinístico `${personnelId}_${dateIso}`** garante no máximo 1 plantão por policial/dia e permite `setDoc` direto sem query prévia.

| Campo | Tipo | Obrigatório | Descrição |
| :--- | :--- | :--- | :--- |
| `personnel` | `string` | Sim | ID do policial em `personnel` |
| `date_iso` | `string` | Sim | Data no formato `YYYY-MM-DD` |
| `shift_code` | `string` | Sim | Sigla em maiúsculas (ex.: `"MP"`, `"RUR"`) |

```json
{
  "personnel": "p_exemplo_01",
  "date_iso": "2026-12-05",
  "shift_code": "MP"
}
```

*Consulta mensal:* `where('date_iso', '>=', `${monthIso}-01`), where('date_iso', '<=', `${monthIso}-31`)`.

---

### 4.5 `pjes_volunteers/{YYYY-MM}_{personnelId}`
Habilitação mensal de voluntários e limites de cota (PJES e Diárias).

| Campo | Tipo | Obrigatório | Descrição |
| :--- | :--- | :--- | :--- |
| `personnel` | `string` | Sim | ID do policial |
| `month_iso` | `string` | Sim | Competência `YYYY-MM` |
| `is_volunteer` | `number` (`0\|1`) | Sim | Voluntário para PJES no mês |
| `quota_limit` | `number` | Sim | Teto mensal PJES (padrão `6`) |
| `is_diaria_volunteer` | `number` (`0\|1`) | Sim | Voluntário para Diárias no mês |
| `diaria_quota_limit` | `number` | Sim | Teto mensal de Diárias |

```json
{
  "personnel": "p_exemplo_01",
  "month_iso": "2026-12",
  "is_volunteer": 1,
  "quota_limit": 8,
  "is_diaria_volunteer": 0,
  "diaria_quota_limit": 0
}
```

---

### 4.6 `diaria_types/{id}` e `diaria_schedules/{personnelId}_{YYYY-MM-DD}`

**`diaria_types/{id}`**: mesmos campos de `shift_types`, acrescido de `value` (`number`, valor unitário em R$, padrão `180`).

**`diaria_schedules/{personnelId}_{YYYY-MM-DD}`**:

| Campo | Tipo | Obrigatório | Descrição |
| :--- | :--- | :--- | :--- |
| `personnel` | `string` | Sim | ID do policial |
| `date_iso` | `string` | Sim | Data `YYYY-MM-DD` |
| `diaria_type` | `string` | Sim | ID do tipo em `diaria_types` |

```json
{
  "personnel": "p_exemplo_01",
  "date_iso": "2026-12-10",
  "diaria_type": "dt_exemplo_op"
}
```

---

### 4.7 `p1_vacations/{YYYY}_{M}_{personnelId}` e `p1_absences/{id}`

**`p1_vacations/{YYYY}_{M}_{personnelId}`**:

| Campo | Tipo | Obrigatório | Descrição |
| :--- | :--- | :--- | :--- |
| `personnel_id` | `string` | Sim | ID do policial |
| `year` | `number` | Sim | Ano (ex.: `2026`) |
| `month` | `number` | Sim | Mês `1..12` |
| `published_in_bi_id` | `string` | Sim | `""` enquanto não publicado; ID do BI após publicação |

**`p1_absences/{id}`**:

| Campo | Tipo | Obrigatório | Descrição |
| :--- | :--- | :--- | :--- |
| `personnel_id` | `string` | Sim | ID do policial |
| `type` | `string` | Sim | `LTS`, `RTS`, `LICENÇA`, `INDISPONÍVEL`, `OUTROS` |
| `start_date` | `string` | Sim | Data início `YYYY-MM-DD` |
| `end_date` | `string` | Não | Data fim `YYYY-MM-DD` ou `""` |
| `observations` | `string` | Não | Observações |
| `published_in_bi_id` | `string` | Sim | `""` enquanto não publicado; ID do BI após publicação |

---

### 4.8 `p1_rosters/{YYYY-MM}` *(Escala Ordinária Unificada)*
Substitui as 3 tabelas relacionais (`p1_service_blocks`, `p1_roster_lines`, `p1_roster_assignments`) por **um único documento mensal**.

| Campo | Tipo | Descrição |
| :--- | :--- | :--- |
| `id` | `string` | `YYYY-MM` (Document ID) |
| `updated_at` | `string` | Timestamp ISO da última gravação |
| `services` | `ServiceBlock[]` | Array completo dos blocos de serviço do mês |

```json
{
  "id": "2026-12",
  "updated_at": "2026-12-01T13:00:00.000Z",
  "services": [
    {
      "id": "blk_01",
      "roster_id": "2026-12",
      "type": "OPERACIONAL",
      "title": "GT SEDE - PATRULHA",
      "shift_pattern": "24x72",
      "shift_time": "07h00 às 07h00",
      "sort_order": 0,
      "roster_lines": [
        {
          "id": "ln_01",
          "block_id": "blk_01",
          "days": "1,5,9,13,17,21,25,29",
          "assignments": [
            {
              "id": "asg_01",
              "line_id": "ln_01",
              "personnel_id": "p_exemplo_01",
              "role": "MOTORISTA",
              "sort_order": 0
            }
          ]
        }
      ]
    }
  ]
}
```

> **Observação:** como `p1_rosters/{YYYY-MM}` armazena os blocos inteiros, o limite de 1 MB por documento do Firestore suporta com folga dezenas de blocos e centenas de designações em um único mês (~30–60 KB típicos). Na leitura (`rosterService.getByMonth`), basta cruzar `personnel_id` com o cache em memória de `personnel` para montar o objeto `expand` esperado por `useOrdinarySchedules.ts`.

---

### 4.9 `p1_boletins/{id}` e subcoleção `sections/{sectionId}`

**`p1_boletins/{id}`**:
- `number` (`number`), `year` (`number`), `date_iso` (`string`), `status` (`"RASCUNHO" | "PUBLICADO"`).

**Subcoleção `p1_boletins/{biId}/sections/{sectionId}`**:
- Usar **subcoleção** em vez de campo texto gigante no documento pai evita bater o limite de 1 MB caso o boletim tenha muitas matérias ou texto extenso.
- Campos: `part_number` (`1..4`), `section_title` (`string`), `content` (`string`), `sort_order` (`number`).
- **Importante:** ao excluir um BI em `boletimService.delete(id)`, deletar primeiro os documentos da subcoleção `sections` em um `writeBatch`.

---

### 4.10 Frota SS-TRANS: `vehicles/{id}`, `vehicle_logs/{id}`, `maintenance_notes/{id}`

- **`vehicles/{id}`**: `prefix` (`string`), `plate` (`string`), `model` (`string`), `status` (`"DISPONIVEL" | "EM_USO" | "MANUTENCAO" | "BAIXADA"`), `km` (`number`), `fuel_level` (`string`), `is_active` (`boolean`).
- **`vehicle_logs/{id}`**: `vehicle_id` (`string`), `personnel_id` (`string`), `date_iso` (`string`), `departure_km` (`number`), `arrival_km` (`number`), `destination` (`string`), `observations` (`string`).
- **`maintenance_notes/{id}`**: `vehicle_id` (`string`), `date_iso` (`string`), `description` (`string`), `cost` (`number`), `workshop` (`string`).

---

### 4.11 `robot_settings/{key}` e `audit_logs/{id}`

- **`robot_settings/{key}`**: cada documento usa a chave como ID (`pjes_quota_value`, `algorithm_weights`, `p1_bi_config`) e armazena `{ value: <string JSON ou objeto direto> }`.
  > **Atenção:** em `BoletimManagementView.tsx` (`handleSaveBIConfig`), as imagens de brasão/logo são removidas antes de persistir para manter o documento leve. Caso queiram salvar logos futuramente na nuvem, use **Firebase Storage** e grave apenas a URL pública em `p1_bi_config`.
- **`audit_logs/{id}`**: `collection_name` (`string`), `record_id` (`string`), `action` (`"create" | "update" | "delete"`), `admin_id` (`string`), `old_data` (`map | null`), `new_data` (`map | null`), `created` (`string` ISO).

---

## 5. Índices Compostos Recomendados

No Cloud Firestore, consultas que filtram por mais de um campo (ou filtram por um campo e ordenam por outro diferente) exigem **índices compostos**. Abaixo está o bloco pronto de referência para criar via console do Firebase ou `firestore.indexes.json`:

```json
{
  "indexes": [
    {
      "collectionGroup": "p1_vacations",
      "queryScope": "COLLECTION",
      "fields": [
        { "fieldPath": "year", "order": "ASCENDING" },
        { "fieldPath": "month", "order": "ASCENDING" },
        { "fieldPath": "published_in_bi_id", "order": "ASCENDING" }
      ]
    },
    {
      "collectionGroup": "p1_boletins",
      "queryScope": "COLLECTION",
      "fields": [
        { "fieldPath": "year", "order": "DESCENDING" },
        { "fieldPath": "number", "order": "DESCENDING" }
      ]
    },
    {
      "collectionGroup": "sections",
      "queryScope": "COLLECTION",
      "fields": [
        { "fieldPath": "part_number", "order": "ASCENDING" },
        { "fieldPath": "sort_order", "order": "ASCENDING" }
      ]
    },
    {
      "collectionGroup": "vehicle_logs",
      "queryScope": "COLLECTION",
      "fields": [
        { "fieldPath": "vehicle_id", "order": "ASCENDING" },
        { "fieldPath": "date_iso", "order": "DESCENDING" }
      ]
    },
    {
      "collectionGroup": "maintenance_notes",
      "queryScope": "COLLECTION",
      "fields": [
        { "fieldPath": "vehicle_id", "order": "ASCENDING" },
        { "fieldPath": "date_iso", "order": "DESCENDING" }
      ]
    }
  ],
  "fieldOverrides": []
}
```

---

## 6. Matriz de Permissões (Base para Firestore Security Rules)

Todas as leituras exigem usuário autenticado (`request.auth != null`) e documento correspondente em `users/$(request.auth.uid)`.

| Coleção | Leitura (`read`) | Escrita (`create` / `update` / `delete`) |
| :--- | :--- | :--- |
| `users/{uid}` | Próprio usuário (`request.auth.uid == uid`) ou `is_master == true` | Somente `is_master == true` |
| `personnel` | Qualquer usuário autenticado | `is_master == true` ou `module_p1 == true` |
| `p1_vacations`, `p1_absences`, `p1_rosters`, `p1_boletins`, `sections` | Qualquer usuário autenticado | `is_master == true` ou `module_p1 == true` |
| `shift_types`, `schedules`, `pjes_volunteers`, `diaria_types`, `diaria_schedules` | Qualquer usuário autenticado | `is_master == true` ou `module_pjes == true` |
| `vehicles`, `vehicle_logs`, `maintenance_notes` | Qualquer usuário autenticado | `is_master == true` ou `module_sstran == true` |
| `robot_settings` | Qualquer usuário autenticado | `is_master == true`, `module_p1 == true` ou `module_pjes == true` |
| `audit_logs` | Somente `is_master == true` | `create` autenticado; `update`/`delete` bloqueados (imutável) |

---

## 7. Carga Inicial Mínima (Seed)

Ao subir o projeto Firebase do zero, basta criar estes documentos iniciais:

1. **Primeiro Administrador Master em `users/{UID_DO_AUTH}`:**
   - Criar o primeiro usuário no **Firebase Authentication** (E-mail/Senha), copiar o `UID` e criar o documento `users/{UID}` com `is_master: true`, `module_p1: true`, `module_pjes: true`, `module_sstran: true`.
2. **Modalidades padrão em `shift_types`:**
   - `MP` (*MINISTÉRIO PÚBLICO*, `07:00`–`19:00`, `days_mask: "1,2,3,4,5"`, `#4ec9b0`)
   - `RUR` (*RURAL*, `07:00`–`19:00`, `days_mask: "0,1,2,3,4,5,6"`, `#4ec9b0`)
   - `OPS` (*OPERACIONAL*, `07:00`–`19:00`, `days_mask: "0,1,2,3,4,5,6"`, `#4ec9b0`)
3. **Valor inicial da cota em `robot_settings/pjes_quota_value`:**
   - `{ "value": "200" }`

---

## 8. Roteiro de Implementação no Código

1. Instalar o SDK: `npm install firebase`.
2. Preencher `.env.local` (e as Environment Variables na Vercel) com as chaves `VITE_FIREBASE_*` listadas em [`.env.example`](../.env.example).
3. Criar `src/lib/firebase.ts` exportando `auth` (`getAuth(app)`) e `db` (`getFirestore(app)`).
4. Conectar [`src/context/AuthContext.tsx`](../src/context/AuthContext.tsx) ao `onAuthStateChanged` + leitura de `users/{uid}` para popular `roles`.
5. Substituir o `localStorage` pelo Firestore módulo a módulo em `src/services/` (sem alterar nenhum hook ou componente de tela):
   - `personnelService.ts` → `personnel`
   - `pjesService.ts` → `shift_types`, `schedules`, `pjes_volunteers`
   - `diariaService.ts` → `diaria_types`, `diaria_schedules`
   - `p1Service.ts` → `p1_vacations`, `p1_absences`, `p1_rosters`, `p1_boletins` + `sections`
   - `fleetService.ts` → `vehicles`, `vehicle_logs`, `maintenance_notes`
   - `systemService.ts` → `robot_settings`, `audit_logs`, `users`
6. **Dica para criação de usuários em `MasterUsersView.tsx`:** no SDK client do Firebase Auth, chamar `createUserWithEmailAndPassword` substitui a sessão do admin logado. Use uma **instância secundária de `initializeApp`** apenas para criar contas ou uma **Cloud Function** administrativa.
