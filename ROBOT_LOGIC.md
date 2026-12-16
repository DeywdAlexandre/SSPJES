# Lógica do Robô de Escala (PJES & Diárias)

Este documento descreve o funcionamento exato do motor automático de escalação em [`src/logic/pjesAlgorithm.ts`](src/logic/pjesAlgorithm.ts) (`runPjesGenerator`) e do verificador de conflitos em [`src/logic/conflictService.ts`](src/logic/conflictService.ts).

---

## 1. Visão Geral

O algoritmo opera de forma unificada para os modos **`PJES`** e **`DIARIAS`**, preenchendo dia a dia (`1..daysInMonth`) todas as modalidades selecionadas (`selectedModes`) respeitando os dias da semana (`days_mask`) ou dias específicos do mês (`specific_days`).

### Contagem de Cotas e Turnos
- **Modo `PJES`:**
  - Serviços com duração calculada `<= 1320` minutos (até 22h, ex.: turnos de 8h/12h) consomem **1 cota**.
  - Serviços com duração `> 1320` minutos (24h, inclusive virada de dia) consomem **2 cotas**.
  - Turnos com horário de início `>= 18:00` (`1080` minutos) contabilizam no contador de **turnos noturnos** (`personNightShiftCounts`) para nivelamento noturno.
- **Modo `DIARIAS`:** cada diária lançada consome **1 cota**, utilizando os campos separados `is_diaria_volunteer` e `diaria_quota_limit`.

### Prioridade Absoluta ao Efetivo Orgânico
Após filtrar os candidatos elegíveis para uma vaga (`candidates`), o robô verifica se há policiais orgânicos da 9ª CIPM disponíveis:
- Se houver pelo menos um orgânico elegível (`!c.is_external`), apenas o pool orgânico compete pela vaga.
- Policiais do **Efetivo Externo (outras OMEs)** só entram na disputa quando nenhum policial orgânico da casa estiver elegível para aquela vaga naquele dia.

---

## 2. Camada 1 — Filtros Rígidos (Hard Constraints)

Nenhum policial avança para a etapa de pontuação se violar qualquer uma das travas abaixo:

1. **Voluntariado e Teto de Cotas (Isolados por Modo):**
   - No modo `PJES`: exige `vol.is_volunteer` ativo e `personShiftCounts[id] + weight <= vol.quota_limit`.
   - No modo `DIARIAS`: exige `vol.is_diaria_volunteer` ativo e `personShiftCounts[id] + weight <= vol.diaria_quota_limit`.
2. **Bloqueio de Mês Inteiro:**
   - **Férias no mês (`p1_vacations`):** policial com registro para `month` e `year` vigentes é bloqueado integralmente.
   - **Observação de Efetivo (`personnel.status_obs` via [`src/logic/statusObsRules.ts`](src/logic/statusObsRules.ts)):** bloqueia integralmente o mês sempre que `status_obs` normalizado indicar impedimento (`INDISPONIVEL`, `LICENCA`, `LTS`, `PSIQUIATRICO`/`PSIQUIATRICA`, `AFASTAMENTO`, `AFASTADO`, `DECISAO JUDICIAL`, `BAIXADO`, `AGREGADO`, `CEDIDO` ou `FERIAS`), registrando o motivo exato no diagnóstico.
3. **Afastamentos Parciais (`p1_absences`):**
   - Verifica dia a dia se `dateIso >= start_date && (end_date === null || dateIso <= end_date)`, permitindo escalar o policial normalmente nos dias do mês fora do afastamento.
4. **Bloqueio Manual / Permutas (`schedule_blocks`):**
   - Se houver bloqueio para `${personId}-${day}` com `reason !== 'PERMUTA_SAI'` (ex.: `MANUAL` marcado com `X` vermelho ou `PERMUTA_ENTRA`), o dia é bloqueado tanto no robô quanto no `checkShiftConflict`.
5. **Grupo-Alvo Exclusivo (`target_group_mode === 'EXCLUSIVE'`):**
   - Verifica `matchesModalityTarget(person.id, modality)`:
     - Se `target_group !== 'ALL'`, exige que o policial participe do grupo na escala ordinária (`EXPEDIENTE`, `OPERACIONAL` ou `OFICIAIS`).
     - Se `target_service_titles` estiver preenchido, exige que o policial concorra a pelo menos um dos títulos de serviço selecionados na escala ordinária ativa (ex.: `GRADUADO DE OPERAÇÕES`).
6. **Duplicidade e Conflitos Cross-Mode / Ordinário (`checkShiftConflict`):**
   - Bloqueia se o policial já possui escala lançada naquele mesmo dia e modo (`resultSchedules[key]`).
   - Impede sobreposição com **Serviço Ordinário Operacional (24h)** no dia.
   - Impede sobreposição de horário com **Expediente** no dia (`!(end <= office.start || start >= office.end)`).
   - Impede choque de horário entre dois serviços de **PJES** ou entre **PJES e Diária** no mesmo dia (suportando turnos que viram a meia-noite).
7. **Regras de Motorista (`requires_driver: 0 | 1 | 2`):**
   - **`0` (Não exige motorista):** qualquer voluntário elegível pode ocupar a vaga.
   - **`1` (Pelo menos 1 motorista na equipe):** quando faltar apenas 1 vaga para fechar a modalidade (`slotsToFill === 1`) e ainda não houver nenhum motorista escalado (`!hasDriver`), não-motoristas (`is_driver !== 1`) são bloqueados.
   - **`2` (Todos devem ser motoristas):** todas as vagas da modalidade exigem `is_driver === 1` (ex.: escalas de moto ou viaturas individuais).
8. **Espaçamento no Modo Estrito (`isStrict === true`):**
   - Se `spacing_rule === 'distribute'`: impede escalar se já trabalhou na mesma modalidade/modo no dia anterior (`day - 1`).
   - Se `spacing_rule === 'consecutive'`: conta dias seguidos anteriores e bloqueia ao atingir `consecutive_max`.

---

## 3. Camada 2 — Modo de Recuperação (`relaxed`)

Se a busca estrita (`findCandidates(true)`) retornar `0` candidatos para preencher a vaga, o algoritmo executa uma segunda tentativa (`findCandidates(false)`):
- **O que é relaxado:** apenas a trava de espaçamento entre dias (`distribute` / `consecutive_max`).
- **O que permanece obrigatório:** cotas, férias, afastamentos, bloqueios manuais `X`, `EXCLUSIVE`, conflitos de horário (`checkShiftConflict`) e exigência de motorista (`1` e `2`).
- Candidatos selecionados no modo `relaxed` recebem penalidade de espaçamento (`weights.spacing_penalty`) na pontuação.

---

## 4. Camada 3 — Pontuação e Heurísticas (`DEFAULT_WEIGHTS`)

Os pesos padrão configuráveis em `robot_settings` (Regras do Robô) são:

| Código | Parâmetro | Peso Padrão | Objetivo |
| :--- | :--- | :---: | :--- |
| **H1** | `general_leveling` | `-100` | Penaliza cada escala já atribuída no mês para distribuir de forma justa |
| **H1.1** | `quota_hunger` | `+10` | Bônus por cada cota restante até atingir `quota_limit` / `diaria_quota_limit` |
| **H2** | `day_off_first` | `+500` | Prioriza PM que teve serviço ordinário em `day - 1` (1ª folga) |
| **H2** | `day_off_second` | `+500` | Prioriza PM na 2ª folga (`day - 2`) e aplica `-40%` desse peso na 1ª folga |
| **H2** | `consecutive_bonus` | `+300` | Bônus no modo `consecutive` quando escalado também em `day - 1` |
| **H2** | `spacing_penalty` | `-1000` | Penalidade aplicada somente no modo `relaxed` para quem trabalhou ontem |
| **H2.1** | `night_shift_penalty` | `-500` | Penaliza cada turno noturno (`>= 18:00`) já acumulado no mês |
| **H3** | `driver_required` | `+1000` | Bônus alto quando `driverMode === 1` e a equipe ainda precisa de motorista |
| **H3** | `driver_preservation` | `-500` | Se `force_driver_balance` ativo e `driverMode !== 2`, preserva CNH para outras vagas |
| **H3** | Desempate Motorista | `+10` | Pequeno bônus de desempate para motorista quando `driverMode === 0` |
| **H4** | `location_match` | `+1500` | Casamento de palavras-chave entre lotação do PM na P1 e nome da modalidade |
| **H5** | `proximity_match` | `±2500` | Quando há PJES e Diária no mesmo dia: `+2500` (`stick`) ou `-2500` (`avoid`) |
| **H6** | Prioridade Grupo-Alvo | `+2000` | Bônus fixo quando `target_group_mode === 'PRIORITY'` e o PM pertence ao grupo/serviço |

### Observação sobre Localidade (H4)
Os textos da lotação (`personnelAssignments`) e do nome da modalidade são normalizados sem acentos e em caixa alta, ignorando termos genéricos (`PARA`, `COMO`, `COM`, `FORUM`, `EXTRA`, `MINISTERIO`, `PUBLICO`, `POLICIA`, `EXP`, `OPER`, `OFIC`) e palavras com 3 letras ou menos. Qualquer palavra-chave em comum concede `location_match`.

---

## 5. Diagnóstico Automático (`stats.diagnostics`)

Ao término da geração, qualquer voluntário marcado como ativo com `quota_limit > 0` que terminar com **0 serviços atribuídos** recebe uma linha explicativa em `stats.diagnostics`:
- **Bloqueio de mês inteiro:** informa férias no mês ou `INDISPONÍVEL` em `status_obs`.
- **0 dias elegíveis:** soma e exibe os motivos exatos: oportunidades em afastamento, dias com bloqueio manual (`X`), vagas restritas por grupo/serviço exclusivo, conflitos de horário (com exemplo real retornado pelo `checkShiftConflict`) ou vagas restritas a motorista.
- **Superado na pontuação:** informa em quantas oportunidades foi elegível, sua lotação ordinária, se houve casamento de localidade e a menor diferença de pontos (`bestLossGap`) para o candidato vencedor.
