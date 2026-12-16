# Cloudflare Backup Worker — 9ª CIPM (`backup-9cipm`)

Worker em TypeScript na **Cloudflare Workers** conectado ao **Cloudflare R2** (`backups-9cipm`) responsável por gerar snapshots diários e mensais do **Cloud Firestore** (`cipm-c5bae`), comprimidos em `.json.gz` no formato **v2.1** (compatível com o restaurador em [`src/services/migrationService.ts`](../src/services/migrationService.ts)).

**Endpoint em Produção:** `https://backup-9cipm.deywd12.workers.dev`  
**Agendamento Automático (Cron):** `0 6 * * *` (todos os dias às **03:00** no horário de Recife, UTC-3)  
**Retenção Automática:** **30 snapshots diários** + **12 snapshots mensais**

---

## 1. Arquitetura e Arquivos

```text
cloudflare-backup-worker/
├── src/
│   ├── index.ts            # Rotas HTTP (/health, /backups, /backups/run, /backups/download) e handler scheduled
│   ├── firebaseAuth.ts     # Verificação JWT RS256 do Firebase Auth (Master Principal) + OAuth2 Google Service Account
│   ├── firestoreExport.ts  # Exportação paginada via Firestore REST API + decodificação de tipos Firestore
│   ├── backupRunner.ts     # Compressão gzip (CompressionStream), hash SHA-256, escrita R2 e rotação 30/12
│   └── types.ts            # Tipagens BackupEnv, BackupManifest, BackupListItem e BackupRunSummary
├── wrangler.jsonc          # Binding R2 (BACKUP_BUCKET), Cron Trigger e vars públicas
├── tsconfig.json
└── package.json
```

---

## 2. Rotas HTTP e Segurança

Todas as rotas administrativas exigem `Authorization: Bearer <Firebase ID Token>` válido emitido pelo projeto `cipm-c5bae`, assinatura RS256 validada contra as chaves públicas do Google e **e-mail autenticado igual a `PRIMARY_MASTER_EMAIL` (`deywd12@gmail.com`)** com `email_verified: true`.

| Método e Rota | Acesso | Descrição |
| :--- | :--- | :--- |
| `GET /health` | Público | Retorna status do serviço, agendamento e política de retenção (`30` diários / `12` mensais). |
| `GET /backups` | Master Principal | Lista os backups disponíveis em `daily/` e `monthly/` com data, tamanho compactado e contagem de documentos. |
| `POST /backups/run` | Master Principal | Dispara um backup sob demanda agora e atualiza o snapshot diário (e mensal, se aplicável). |
| `GET /backups/download?key=<chave>` | Master Principal | Faz streaming do objeto `.json.gz` do R2, descompacta para JSON v2.1 legível e retorna para download ou restauração na Web UI (`CloudflareBackupCard.tsx`). |

> **CORS Configurado (`ALLOWED_ORIGINS`):** `https://9cipm.web.app`, `https://cipm-c5bae.web.app` e `http://localhost:5173`.

---

## 3. O que Entra no Snapshot v2.1

O [`src/firestoreExport.ts`](src/firestoreExport.ts) exporta via Firestore REST API todas as **20 coleções** abaixo (com suas subcoleções aninhadas):

- `personnel`, `external_personnel`, `shift_types`, `schedules`, `pjes_volunteers`, `diaria_types`, `diaria_schedules`, `schedule_blocks`
- `p1_vacations`, `p1_absences`, `p1_rosters`
- `p1_boletins` (+ subcoleção `sections`)
- `permuta_campaigns` (+ subcoleção `submissions`)
- `vehicles`, `rental_companies`, `vehicle_logs`, `maintenance_notes`
- `robot_settings`
- `users`, `user_invites`

---

## 4. Política de Retenção e Chaves no R2

- **Diário (`daily/backup_9cipm_YYYY-MM-DD.json.gz`):** sobrescreve a cópia do dia em Recife e mantém os **30 arquivos mais recentes**.
- **Mensal (`monthly/backup_9cipm_YYYY-MM.json.gz`):** grava no dia `01` de cada mês (ou na primeira execução caso ainda não exista snapshot do mês corrente) e mantém os **12 arquivos mais recentes**.
- Cada objeto recebe metadados `sha256`, `totalDocuments`, `uncompressedBytes`, `compressedBytes`, `trigger` (`cron` ou `manual`) e `createdAt`.

---

## 5. Desenvolvimento, Secrets e Deploy

```bash
cd cloudflare-backup-worker
npm install

# Gerar tipos do Wrangler e validar TypeScript
npm run typecheck

# Enviar segredo da Service Account (somente uma vez ou ao rotacionar chave)
npx wrangler secret put FIREBASE_SERVICE_ACCOUNT_JSON

# Simular bundle sem publicar
npx wrangler deploy --dry-run

# Publicar Worker em produção
npx wrangler deploy

# Acompanhar logs em tempo real (incluindo execução do Cron)
npx wrangler tail
```

> Nunca salve o conteúdo de `FIREBASE_SERVICE_ACCOUNT_JSON` em `wrangler.jsonc` ou em arquivos versionados no Git; utilize sempre `wrangler secret put`.
