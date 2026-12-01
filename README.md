# EscalasPJES Web — ADM PMPE

Versão Web (React + TypeScript + Vite + Tailwind CSS v4) preparada para hospedagem na **Vercel** e integração futura com **Firebase (Auth + Firestore)**.

> Toda a casca desktop anterior (Tauri v2, Rust, SQLite local e PocketBase) foi removida desta cópia. Enquanto o Firebase não estiver conectado, o sistema persiste os dados localmente no navegador via `localStorage` com exportação/importação de backup em JSON.

---

## Documentação do Projeto

- **[Mapa Completo do Sistema](docs/MAPA_DO_SISTEMA.md)** — Visão geral, mapa de navegação, catálogo tela a tela, arquitetura e regras de negócio.
- **[Banco de Dados (Firebase Firestore)](docs/DATABASE_FIREBASE.md)** — Diagrama ER, mapeamento De → Para, índices compostos e matriz de permissões RBAC.
- **[Lógica do Robô PJES](ROBOT_LOGIC.md)** — Funcionamento detalhado das heurísticas e sistema de pontuação do algoritmo de escalonamento.

---

## Como rodar localmente

```bash
npm install
npm run dev
```

Para validar tipos e build de produção:

```bash
npx tsc --noEmit
npm run build
```

---

## Como publicar em um novo repositório GitHub + Vercel

1. **GitHub:** Crie um repositório vazio na sua conta e conecte esta pasta:
   ```bash
   git add .
   git commit -m "chore: initial clean web setup for Vercel and Firebase"
   git branch -M main
   git remote add origin <URL_DO_SEU_NOVO_REPOSITORIO>
   git push -u origin main
   ```
2. **Vercel:** Importe o repositório na Vercel (Framework Preset: **Vite**). O arquivo `vercel.json` já está configurado para SPA (`rewrites -> /index.html`).

---

## Onde conectar o Firebase (para o próximo desenvolvedor)

> **Guia completo do Banco de Dados:** consulte [`docs/DATABASE_FIREBASE.md`](docs/DATABASE_FIREBASE.md) para ver o diagrama ER, o mapeamento completo De → Para (SQLite/PocketBase → Cloud Firestore), índices compostos necessários e matriz de permissões RBAC.

1. Copie `.env.example` para `.env.local` e preencha as credenciais do projeto Firebase (`VITE_FIREBASE_*`). Na Vercel, cadastre as mesmas variáveis em **Project Settings > Environment Variables**.
2. Instale o SDK oficial:
   ```bash
   npm install firebase
   ```
3. Crie `src/lib/firebase.ts` inicializando `app`, `auth` (`getAuth`) e `db` (`getFirestore`).
4. Substitua os pontos de integração isolados por domínio:
   - **Autenticação:** [`src/context/AuthContext.tsx`](src/context/AuthContext.tsx) (`onAuthStateChanged`, `signInWithEmailAndPassword`, `signOut`)
   - **Efetivo (RH/Pecúlio):** [`src/services/personnelService.ts`](src/services/personnelService.ts)
   - **PJES (Modalidades, Escalas, Voluntários):** [`src/services/pjesService.ts`](src/services/pjesService.ts)
   - **Diárias e Financeiro:** [`src/services/diariaService.ts`](src/services/diariaService.ts)
   - **P1 (Férias, Afastamentos, Ordinárias, BI):** [`src/services/p1Service.ts`](src/services/p1Service.ts)
   - **SS-TRANS (Viaturas e Manutenção):** [`src/services/fleetService.ts`](src/services/fleetService.ts)
   - **Configurações, Auditoria e Usuários:** [`src/services/systemService.ts`](src/services/systemService.ts)

---

## Módulos incluídos

- **P1 — Sessão de Pessoal:** Dashboard, Pecúlio (RH), Plano Anual de Férias, Controle de Afastamentos, Escalas Ordinárias e Mapa de Força.
- **PJES:** Grade de escalas extras, controle de voluntários/cotas, regras do robô heurístico (`ROBOT_LOGIC.md`) e relatórios.
- **Diárias & Financeiro:** Gestão de tipos, grade de diárias e apuração consolidada.
- **Boletim Interno (BI) & Publicações:** Editor de seções com geração automática e exportação para Excel (`.xlsx`).
- **SS-TRANS:** Cadastro de motoristas (CNH) e gestão de frota.
- **Admin Master:** Lixeira (soft delete), Auditoria e Gestão de Usuários.
