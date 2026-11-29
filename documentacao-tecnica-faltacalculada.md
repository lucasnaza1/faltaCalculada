# faltaCalculada — Documentação Técnica e Investigação "Failed to fetch"

> Documento para handoff com o arquiteto: estado atual do app, modelo de dados,
> integração com Supabase (auth + persistência) **e o diagnóstico do erro
> "Failed to fetch"** com evidências e opções de correção.

Data da análise: 2026-11-27
Repositório analisado: `falta_calculada/`

---

## 1. Visão geral do produto

Aplicativo **PWA mobile-first** para controle de faltas por matéria no ensino
superior brasileiro.

- **Regra central:** frequência mínima de 75% (configurável) → pode faltar até
  25% da carga horária. `limite = floor(carga_horaria × (1 − frequência_mínima))`.
- **Unidade da falta:** 1 horário (1h de carga) = 1 falta.
- **Público:** uso pessoal (a usuária + parceiro(a)), acessado pelo celular.
- **Fluxo principal:** abrir o app e registrar uma falta em até 2 toques.

---

## 2. Stack e versões

| Camada | Tecnologia | Versão |
|---|---|---|
| Framework | Next.js (App Router, Turbopack) | 16.4.1 |
| UI | React | 19.3.0 |
| Linguagem | TypeScript | ^5 |
| Estilo | Tailwind CSS | ^4 |
| Ícones | lucide-react | ^1.57.0 |
| Animação | motion | ^14.2.0 |
| Backend/Auth | Supabase (`@supabase/ssr`, `@supabase/supabase-js`) | ^0.12.7 / ^2.118.0 |
| Datas | date-fns | ^4.4.0 |
| Formulários | react-hook-form + zod + @hookform/resolvers | ^7.90 / ^4.6 / ^5.9 |

Instalação: `npm install` · Dev: `npm run dev` · Build: `npm run build` · Lint: `npm run lint`.

---

## 3. Arquitetura atual

```
app/
  layout.tsx            Root layout (ThemeProvider + AppShell, script anti-flash de tema)
  page.tsx              Home (dashboard: aulas de hoje, matérias por risco)
  entrar/page.tsx       Login/cadastro (e-mail + senha via Supabase Auth)
  materias/page.tsx     CRUD de matérias + horários semanais
  registrar/page.tsx    Registro de faltas por dia/horário
  calendario/page.tsx   Calendário mensal + eventos (feriado, cancelamento, reposição...)
  configuracoes/page.tsx  Tema, convite de parceiro(a), logout
  manifest.ts           Manifest PWA
components/
  AppShell.tsx          Orquestra providers + BottomNav + AuthGate
  BottomNav.tsx         Navegação inferior (Início/Registrar/Calendário/Matérias/Ajustes)
  Modal.tsx, SubjectCard.tsx, PartnerSwitch.tsx
lib/
  store.tsx             Estado local (localStorage) via useSyncExternalStore
  sync.tsx              SyncProvider: compartilha o documento com Supabase
  supabase.ts           Cliente Supabase (browser singleton) + credenciais
  useAppData.ts         Hook: dados visíveis (meus ou do parceiro)
  useToday.ts           Data de "hoje" no cliente
  calc.ts               Motor de cálculo (limite, frequência, risco)
  types.ts              Modelo de dados (AppData, Semester, Subject, ...)
  dates.ts, holidays.ts Feriados nacionais (Páscoa via Meeus/Jones/Butcher)
  seed.ts               Documento inicial (semestre vazio)
  theme.tsx             Tema claro/escuro
scripts/verify-calc.ts  Script de verificação do cálculo
```

### 3.1 Fluxo de estado e dados

1. **Store local** (`lib/store.tsx`): o `localStorage` (chave `falta-calculada:v1`) é a
   fonte externa de verdade, lida via `useSyncExternalStore`. Toda mutação
   persiste no `localStorage` e notifica listeners.
2. **Sync** (`lib/sync.tsx`): `SyncProvider` mantém a sessão Supabase e
   sincroniza o **documento inteiro** (`AppData` como JSONB) por usuário:
   - **Pull** ao logar / ao focar a janela (adota o documento da nuvem se ele
     for "igual ou mais completo" que o local, medido por um *peso*
     = nº de matérias + faltas + eventos).
   - **Push** com _debounce_ de 1,5s após mutações locais.
   - **Primeiro login** com `localStorage` populado e nuvem vazia → sobe o local.
   - **Poll do parceiro** a cada 60s + no foco, alimentando o modo leitura.
3. **AppData compartilhado**: `useAppData()` decide entre os dados próprios e os
   do parceiro (quando em modo leitura, mutações são bloqueadas).

### 3.2 Autenticação (já existente)

- Login/cadastro **e-mail + senha** com Supabase Auth ([app/entrar/page.tsx](falta_calculada/app/entrar/page.tsx)).
- `AuthGate` em [components/AppShell.tsx](falta_calculada/components/AppShell.tsx): sem sessão → redireciona para `/entrar`.
- Sessão persistida pelo cliente Supabase (cookie/localStorage).
- Vinculação de casal por **código de convite** de 6 caracteres (`pair_invites` +
  RPC `accept_invite`), consumida em [app/configuracoes/page.tsx](falta_calculada/app/configuracoes/page.tsx).

### 3.3 Modelo de dados do documento (`lib/types.ts`)

O documento é único (1 linha por usuário no banco), estruturado como:

```
AppData
  version: number
  settings: { minAttendance, alertThreshold, justifiedCounts }
  activeSemesterId: string
  semesters: Semester[]
    id, name, startDate, endDate, archived
    subjects: Subject[]
      id, name, color, workloadHours, professor?, slots[], absences[]
        ScheduleSlot: { id, weekday(0-6), start "HH:MM", end "HH:MM" }
        Absence:      { id, date "YYYY-MM-DD", classesCount, justified, note? }
    events: CalendarEvent[]
      { id, type, date, endDate?, subjectId?, classesCount?, note? }
      type ∈ HOLIDAY | CANCELLED | EXTRA_CLASS | REPLACEMENT | STRIKE | SCHEDULE_CHANGE
```

> Observação: as aulas previstas **não são persistidas** — são calculadas sob
> demanda a partir de `slots` + `events` + feriados (`lib/calc.ts`).

### 3.4 Modelo no Supabase (backend remoto)

Não há arquivos de schema/SQL versionados no repositório — as tabelas e policies
foram criadas **manualmente no painel do Supabase**. Pelo uso no código, o schema
esperado é:

| Objeto | Colunas usadas | Uso |
|---|---|---|
| `app_data` | `user_id`, `data` (JSONB), `updated_at` | Documento `AppData` por usuário |
| `profiles` | `user_id`, `display_name` | Nome exibido ao parceiro |
| `couples` | `user_a`, `user_b` | Vínculo do casal |
| `pair_invites` | `code`, `created_by`, `used`, `expires_at`, `created_at` | Convite de vínculo |
| RPC `accept_invite(p_code)` | retorna `boolean` | Aceita convite e cria o vínculo |

Segurança pressuposta: **RLS habilitado** em todas as tabelas, filtrando por
`auth.uid()` (o comentário em [lib/supabase.ts](falta_calculada/lib/supabase.ts)
diz explicitamente: "todo acesso é filtrado por RLS no banco; sem service_role aqui").

---

## 4. Investigação do erro "**Failed to fetch**"

### 4.1 O que a mensagem significa

`Failed to fetch` é o `TypeError` lançado pelo `fetch()` do navegador quando a
requisição **não chega a completar** — tipicamente:

- falha de **DNS** (host inexistente),
- rede offline / bloqueio por firewall ou extensão (adblock, Brave Shields),
- projeto Supabase **pausado ou excluído**.

O `@supabase/supabase-js` propaga esse mesmo texto; em
[app/entrar/page.tsx](falta_calculada/app/entrar/page.tsx) a função `traduzErro()`
não traduz esse caso, então o usuário vê literalmente **"Failed to fetch"**.
Em `lib/sync.tsx`, o erro é engolido e vira `status = "error"` (badge "sync falhou").

### 4.2 Credenciais em uso

O cliente aponta para o projeto configurado em
[lib/supabase.ts](falta_calculada/lib/supabase.ts):

- `SUPABASE_URL` = `https://ezczzqiibkltmvjypjgq.supabase.co`
  (fallback embutido; **não há `.env.local` no repositório**)
- anon key embutida (JWT válido até ~2036, `iat` ~out/2026 — não está expirada).

### 4.3 Evidências coletadas (diagnóstico)

| Teste | Resultado |
|---|---|
| `Invoke-WebRequest https://ezczzqiibkltmvjypjgq.supabase.co/rest/v1/` | **ERRO: O nome remoto não pôde ser resolvido** |
| DNS `ezczzqiibkltmvjypjgq.supabase.co` via Google `8.8.8.8` | **NXDOMAIN** ("o nome DNS não existe") |
| DNS via Cloudflare DoH `1.1.1.1` | **Status 3 (NXDOMAIN)** |
| DNS `supabase.co` via `8.8.8.8` | resolve (76.76.21.21) ✅ |
| `google.com` (resolver padrão) | resolve ✅ |
| TCP 443 para `supabase.co` | conecta ✅ |
| IP público / internet geral | OK ✅ |

### 4.4 Causa-raiz (conclusão)

> **O hostname do projeto Supabase não existe mais no DNS (NXDOMAIN), tanto no
> resolver local quanto em resolvedores públicos.**
>
> Ou seja, o projeto `ezczzqiibkltmvjypjgq` **foi excluído (ou renomeado)** — não
> se trata apenas de um projeto pausado por inatividade (um projeto pausado ainda
> resolve o DNS e retorna erro HTTP; aqui o DNS simplesmente não resolve).
>
> Como toda a camada de auth/sync depende desse host, **qualquer `fetch` para o
> Supabase falha na resolução do nome**, e o navegador reporta exatamente
> **"Failed to fetch"** — tanto no login quanto no sync em segundo plano.
>
> A internet, o DNS e a conectividade do usuário estão normais. Não é problema de
> rede local, CORS nem de código do app.

### 4.5 Plano de correção

**Ação primária (obrigatória):**
1. No painel Supabase, verificar se o projeto ainda existe. Se foi excluído,
   **criar um novo projeto** (ou restaurar, se houver _backup_).
2. **Recriar o schema** (seções 3.4): tabelas `app_data`, `profiles`, `couples`,
   `pair_invites`, a função RPC `accept_invite` e **as policies de RLS**.
3. Atualizar `URL` e `anon key`:
   - **Recomendado:** criar `.env.local` com
     `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_ANON_KEY`
     (e configurar as mesmas variáveis no ambiente de deploy).
   - Remover (ou atualizar) o **fallback embutido** em
     [lib/supabase.ts](falta_calculada/lib/supabase.ts) — manter credenciais
     hardcoded apontando para um host morto foi justamente o que mascarou o
     problema.
4. Revalidar: login, push/pull do documento, convite de parceiro.

**Ações de robustez (recomendadas):**
- Versionar o **schema + policies em migrações** (ex.: `supabase/migrations/*.sql`)
  para que o backend seja reproduzível — hoje ele só existe no painel.
- Tratar o erro de rede de forma explícita na UI (mensagem amigável +
  retry) em vez de exibir "Failed to fetch" cru.
- Adicionar _health check_ do Supabase no boot para detectar cedo host
  inacessível/pausado.

**Checagens secundárias (caso o erro persista _depois_ de corrigir a URL):**
- Extensão/adblock bloqueando `*.supabase.co` (testar em janela anônima).
- Variáveis de ambiente do deploy apontando para URL antiga.
- CORS/redirect URLs de auth não cadastradas no projeto novo.

---

## 5. Estado atual vs. o que o arquiteto precisa decidir

### 5.1 Já implementado hoje

- ✅ PWA instalável (manifest + ícones + tema).
- ✅ Cálculo de faltas/limite/frequência/risco (`lib/calc.ts`) com feriados nacionais.
- ✅ CRUD de matérias + grade semanal.
- ✅ Registro de faltas por horário/dia (com desfazer).
- ✅ Calendário com eventos (feriado, cancelamento, reposição, greve, etc.).
- ✅ Tema claro/escuro.
- ✅ **Auth e-mail+senha** com Supabase Auth.
- ✅ **Persistência por usuário** (documento JSONB) + vínculo de casal com modo leitura.

### 5.2 Limitações / pontos de atenção para a discussão

| Tema | Situação atual | Ponto para o arquiteto |
|---|---|---|
| **Persistência** | 1 documento JSONB por usuário (todo o `AppData`) | Escalar para tabelas normalizadas? Conflitos de merge? |
| **Sync** | Pull/push "last-write-wins" + heurística de "maior peso" | Resolver conflitos (offline em 2 dispositivos)? |
| **Offline-first** | Funciona offline só no `localStorage`; push falha silencioso | Fila de mutações? Sincronização confiável? |
| **Auth** | Só e-mail+senha; confirmação de e-mail opcional | Magic link / OAuth? Recuperação de senha? |
| **Schema** | Criado à mão no painel, sem migrações | Versionar schema e policies |
| **Segurança** | Depende 100% de RLS (não versionada) | Auditar/versionar policies |
| **Segredos** | Anon key no código (fallback) | Mover para env; nunca hardcode |
| **Multi-dispositivo** | Sem histórico/versionamento | Considerar `updated_at`, _ETag_/rev ou CRDT |

### 5.3 Perguntas a levar para a reunião

1. **Backend:** manter Supabase ou migrar (Node/Express + Prisma + Postgres)?
2. **Modelo:** normalizar (tabelas `semesters/subjects/absences/events`) ou
   manter documento JSONB (mais simples para 2 pessoas)?
3. **Auth:** apenas e-mail+senha basta, ou incluir OAuth (Google) e magic link?
4. **Vínculo casal:** o modelo `couples`/`pair_invites` é definitivo?
5. **Conflitos/offline:** o cenário "edição nos dois celulares sem rede" precisa
   de merge real (CRDT) ou "último escreveu vence" é aceitável?
6. **Schema como código:** adotar migrações versionadas + CI?
7. **Observabilidade:** health check e alerta de projeto pausado/excluído?

---

## 6. Anexo — chaves e configuração sensível

- **URL Supabase atual (morta):** `https://ezczzqiibkltmvjypjgq.supabase.co`
- **Chave:** `anon` (pública, protegida por RLS) — presente como fallback em
  [lib/supabase.ts](falta_calculada/lib/supabase.ts). Deve ser **substituída**
  pela do novo projeto e preferencialmente movida para variável de ambiente.
- **Variáveis esperadas:** `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
