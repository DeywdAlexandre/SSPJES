# Roadmap de Melhorias & Registro de Auditoria — 9ª CIPM

Documento de acompanhamento das melhorias levantadas na auditoria geral de **16/12/2026**, registrando o que já está **em produção** e o que ficará **pausado/planejado** para os próximos ciclos.

---

## 1. Entregas Concluídas e em Produção (16/12/2026)

### A. Documentação Atualizada (`commit 7cf9f33`)
- Atualização integral de [`README.md`](../README.md), [`ROBOT_LOGIC.md`](../ROBOT_LOGIC.md), [`docs/MAPA_DO_SISTEMA.md`](MAPA_DO_SISTEMA.md), [`docs/DATABASE_FIREBASE.md`](DATABASE_FIREBASE.md) e [`mcp-server/README.md`](../mcp-server/README.md).
- Criação de [`cloudflare-backup-worker/README.md`](../cloudflare-backup-worker/README.md).

### B. Fase 1 — Confiabilidade e Restauração de Backup Dual (`commit 80533b6`)
- **Bloqueio por `status_obs` no Robô Web alinhado ao MCP:**
  - Criado [`src/logic/statusObsRules.ts`](../src/logic/statusObsRules.ts) e integrado a [`src/logic/pjesAlgorithm.ts`](../src/logic/pjesAlgorithm.ts).
  - Termos bloqueados automaticamente: `INDISPONIVEL`, `LICENCA`, `LTS`, `PSIQUIATRICO(A)`, `AFASTAMENTO`, `AFASTADO`, `DECISAO JUDICIAL`, `BAIXADO`, `AGREGADO`, `CEDIDO` e `FERIAS`, com exibição do motivo exato no diagnóstico do robô.
- **Restauração de Backup com Escolha Clara (Aditiva vs. Limpa):**
  - Criado [`src/components/views/settings/BackupRestoreModeModal.tsx`](../src/components/views/settings/BackupRestoreModeModal.tsx) integrado ao [`CloudflareBackupCard.tsx`](../src/components/views/settings/CloudflareBackupCard.tsx) e [`SettingsView.tsx`](../src/components/views/SettingsView.tsx).
  - Suporte aos modos `merge` (Aditivo/Seguro) e `replace` (Limpo/Espelho Exato com digitação de confirmação `LIMPAR` e execução segura *upsert-then-prune*) em [`src/services/migrationService.ts`](../src/services/migrationService.ts) e [`src/utils/backupService.ts`](../src/utils/backupService.ts).
  - Em ambos os modos, `users`, `user_invites`, `mcp_tokens` e `audit_logs` nunca são removidos ou sobrescritos.

### C. Fase 2 — Travas Temporais, Cache Persistente e Otimização de Bundle (`commit 80533b6`)
- **Travas Temporais & Otimização no MCP Server:**
  - Range mensal por `FieldPath.documentId()` (`${pid}_${YYYY-MM}-01`..`-31`) em `getPersonMonthScheduleSlice` ([`mcp-server/src/domain/firestoreData.ts`](../mcp-server/src/domain/firestoreData.ts)).
  - Travas temporais opcionais em `getVacations(year)` e `getAbsences(activeSinceIso)`.
  - Cache em memória **write-through** nas mutações mensais + log estruturado JSON `mcp_request` em [`mcp-server/src/httpHandler.ts`](../mcp-server/src/httpHandler.ts).
- **Travas Temporais & Cache no Frontend Web:**
  - Janela temporal em [`src/services/p1Service.ts`](../src/services/p1Service.ts) e [`src/hooks/useP1Management.ts`](../src/hooks/useP1Management.ts): férias (`year >= anoSelecionado - 1`), afastamentos (abertos + janela ativa), boletins (`limit(60)`).
  - Cache em memória + janela para manutenção (`abertas + 80 recentes`) em [`src/services/fleetService.ts`](../src/services/fleetService.ts).
  - Cache persistente offline multi-aba (`persistentLocalCache` + `persistentMultipleTabManager`) em [`src/lib/firebase.ts`](../src/lib/firebase.ts).
- **Bundle e Dependências:**
  - Remoção de `lodash` e `@types/lodash` (dependência morta).
  - Separação de vendors em [`vite.config.ts`](../vite.config.ts) (`manualChunks`) e `React.lazy()` + `<Suspense>` em [`src/components/ViewRouter.tsx`](../src/components/ViewRouter.tsx).
  - **Ganho medido:** chunk principal `index-*.js` reduzido de **3.077 kB (`876 kB` gzip)** para **208,3 kB (`58,6 kB` gzip)**.

### D. Importação em Lote no MCP (`commit 16431f7`)
- Criada a 15ª ferramenta MCP **`importar_lancamentos_em_lote`** ([`mcp-server/src/tools/bulkTools.ts`](../mcp-server/src/tools/bulkTools.ts) + `applyBulkImport` em `firestoreData.ts`).
- Aceita até **250 lançamentos por chamada** (`PJES`, `DIARIA`, `BLOQUEIO_X`), grava em `db.batch()` (chunks de 400), gera **1 único `audit_log` consolidado** e, por padrão (`permitir_conflitos_e_excesso_cota: true`), grava mesmo quando há conflitos ou estouro de cota retornando `alertas_de_conflito` para conferência no site.

### E. Otimização de Performance e Fluidez da Grade PJES (`PjesGradeView`)
- **Updates otimistas com rollback:** [`useSchedules.ts`](../src/hooks/useSchedules.ts), [`useDiariaSchedules.ts`](../src/hooks/useDiariaSchedules.ts) e [`useScheduleBlocks.ts`](../src/hooks/useScheduleBlocks.ts) passam a refletir cliques/digitações instantaneamente (`0 ms`) com reversão automática em caso de erro de rede.
- **DOM leve + `React.memo` na célula ([`GradeCell.tsx`](../src/components/views/GradeCell.tsx)):** substituídos ~3.100 `<input list>` + `<select>` ativos por células estáticas ultraleves com montagem de `<input>`/`<select>` apenas sob demanda (ao clicar/focar ou passar o mouse), removendo também `useAuth()` por célula.
- **Pré-cálculos O(K) e callbacks estáveis ([`PjesGradeView.tsx`](../src/components/views/PjesGradeView.tsx), [`PjesTotalsSection.tsx`](../src/components/views/pjes/PjesTotalsSection.tsx), [`DiariaSummary.tsx`](../src/components/views/DiariaSummary.tsx)):** contagens mensais, dias de fim de semana, readiness do efetivo e metas por modalidade pré-computadas em `useMemo`, além de remoção do `animate-pulse` contínuo na GPU e memoização das tabelas de resumo.

---

## 2. Backlog Pausado — O que Fazer Quando Retomarmos

> **Status:** Pausado a pedido em 16/12/2026 até nova solicitação.

### Fase 3 — Experiência do Usuário (UX), Central de Alertas e Higiene de Código
1. **Sistema Global de Toast + Modal de Confirmação:**
   - Criar `ToastContext` e `ConfirmDialog` global para substituir progressivamente os ~**81 `alert()`** e ~**28 `confirm()`** nativos ainda presentes em `src/`.
2. **Ativar de Verdade a Aba "Alertas do Sistema" (`system-alerts`):**
   - Decisão já aprovada pelo usuário: transformar o placeholder de [`ViewRouter.tsx`](../src/components/ViewRouter.tsx#L192-L198) em painel real exibindo:
     - CNHs e CCVEs vencidos ou vencendo nos próximos 30 dias;
     - Viaturas em manutenção pendente ou troca de óleo próxima;
     - Cotas excedidas e conflitos pós-importação no mês;
     - Status do último backup automático na Cloudflare R2.
3. **Limpeza de Código:**
   - Revisar e limpar os ~**39 `console.log()`** em `src/`.
   - Auditar os ~**47 `TODO`/`FIXME`** espalhados no projeto (resolver ou transformar em itens rastreados).

### Fase 4 — Suíte de Testes Automatizados (Vitest + CI)
1. Instalar e configurar **Vitest** com scripts `npm test` / `npm run test:watch` em [`package.json`](../package.json).
2. Cobrir com testes unitários:
   - [`src/logic/pjesAlgorithm.ts`](../src/logic/pjesAlgorithm.ts) (`requires_driver 0|1|2`, `status_obs`, `PRIORITY`/`EXCLUSIVE`, orgânico vs externo, férias/afastamentos, `schedule_blocks`);
   - [`src/logic/statusObsRules.ts`](../src/logic/statusObsRules.ts) e [`src/logic/conflictService.ts`](../src/logic/conflictService.ts);
   - [`src/lib/permissions.ts`](../src/lib/permissions.ts);
   - Regras e tools do `mcp-server/` (incluindo `importar_lancamentos_em_lote` e Modo Tropa) e `cloudflare-backup-worker/`.
3. Configurar GitHub Actions rodando `tsc --noEmit`, `vitest run` e `vite build` em PRs/push.

### Fase 5 — Modularização dos "Arquivos Deus" (Por Último, Protegida pelos Testes)
Fatiar em hooks e subcomponentes os maiores arquivos (> 600 linhas) identificados na varredura:
- **Bloco A (PJES):** `PjesPermutasView.tsx` (~1.098L), `PjesPdfImportModal.tsx` (~770L), `PjesGradeView.tsx` (~693L), `CentralDayView.tsx` (~690L).
- **Bloco B (SS-TRANS & Serviços):** `DriverExcelImportModal.tsx` (~1.091L), `VehicleDetailModal.tsx` (~761L), `migrationService.ts` (~797L).
- **Bloco C (MCP Server):** `mcp-server/src/domain/firestoreData.ts` (~1.338L), `mcp-server/src/tools/writeTools.ts` (~781L).

---

## 3. Decisões de Regra de Negócio já Definidas (16/12/2026)

- **`status_obs` no robô:** lista alinhada ao MCP aprovada como suficiente (sem termos extras por hora).
- **Aba `system-alerts`:** **ativar de verdade** na Fase 3 (não remover).
- **Restauração de Backup:** manter as duas opções (**Aditiva** e **Limpa**) com explicação clara na interface (já entregue).
- **Permissões RBAC (`permissions.ts`):** manter `pjes-central` herdando `pjes-grade` e `pjes-external` herdando `pjes-volunteers`.
