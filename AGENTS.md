# AGENTS.md

Instruções para agentes de IA (Claude Code, Codex, Copilot, Cursor etc.) que trabalham
neste repositório. Siga estas regras sempre. Quando algo não estiver coberto aqui, siga
o [CONTRIBUTING.md](CONTRIBUTING.md).

## Projeto

- **Dominó Online**: jogo de dominó multiplayer online.
- Stack: **Next.js 16** (App Router, `src/`), **React 19**, **TypeScript**, **Tailwind CSS 4**,
  **Supabase** (Auth, Postgres e Realtime, só na nuvem) e **Vitest** para testes.
- Runtime: **Node.js 24+**, gerenciador de pacotes **npm**.
- Repositório: `natanalmeida03/Domino-Online` (privado), branch padrão `main`.
- Idioma: documentação, comentários, mensagens de commit e PRs em **português**.
  Identificadores de código (variáveis, funções, arquivos) em **inglês**.

### Estrutura

| Caminho                     | Conteúdo                                                        |
| --------------------------- | --------------------------------------------------------------- |
| `src/app/`                  | Rotas, layouts e páginas (App Router)                            |
| `src/lib/supabase/client.ts`| Cliente do Supabase para Client Components                       |
| `src/lib/supabase/server.ts`| Cliente do Supabase para Server Components, Server Functions e Route Handlers |
| `src/lib/supabase/proxy.ts` | Renovação da sessão usada pelo `src/proxy.ts`                    |
| `src/lib/supabase/admin.ts` | Cliente administrativo (chave secreta, `server-only`)            |
| `src/lib/supabase/database.types.ts` | Tipos do banco gerados por `npm run db:types`           |
| `supabase/migrations/`      | Migrations versionadas do banco                                   |
| `src/proxy.ts`              | Proxy do Next 16 (antigo `middleware.ts`)                        |
| `*.test.ts(x)` em `src/`    | Testes do Vitest, ao lado do código testado                      |

### Scripts

| Comando              | O que faz                         |
| -------------------- | --------------------------------- |
| `npm run dev`        | Servidor de desenvolvimento       |
| `npm run build`      | Build de produção                 |
| `npm run lint`       | ESLint                            |
| `npm run typecheck`  | Gera os tipos do Next e roda `tsc --noEmit` |
| `npm test`           | Testes do Vitest (uma execução)   |
| `npm run test:watch` | Testes em modo watch              |
| `npm run db:types`   | Gera os tipos do banco a partir do projeto vinculado |

### Regras do Next.js e do Supabase

- Esta versão do Next.js tem mudanças incompatíveis com versões antigas. Antes de usar uma API,
  consulte `node_modules/next/dist/docs/`. Exemplos: o middleware agora é `src/proxy.ts`, e
  `cookies()`/`headers()` são assíncronos. `cacheComponents` está ativo no `next.config.ts`.
- Use sempre os clientes de `src/lib/supabase/`. Não crie clientes do Supabase direto nos componentes.
- No servidor, crie um cliente novo a cada requisição. Para checar o usuário, use
  `supabase.auth.getClaims()` (ou `getUser()`), nunca `getSession()`.
- Apenas a chave **publishable** fica no front (`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`). A chave
  secreta/`service_role` nunca vai para o cliente nem para variáveis `NEXT_PUBLIC_*`.
- Toda tabela nova precisa de **Row Level Security** habilitada, com policies explícitas.
- A lógica do jogo (peças, jogadas, pontuação) deve ser feita em funções puras e testadas com o Vitest.

## Regras de Git (obrigatórias)

### Branch `main` protegida

- **Nunca** faça commit ou push direto na `main`. Toda mudança entra por Pull Request.
- **Nunca** use `git push --force` na `main` nem tente apagá-la.
- Não use o bypass de administrador para contornar a proteção.
- Antes de começar, atualize a base: `git checkout main && git pull`.

### Nomes de branch

Formato `tipo/descricao-curta`, em kebab-case:

| Prefixo     | Uso                                    |
| ----------- | -------------------------------------- |
| `feat/`     | Nova funcionalidade                    |
| `fix/`      | Correção de bug                        |
| `docs/`     | Documentação                           |
| `refactor/` | Refatoração sem mudar comportamento    |
| `test/`     | Testes                                 |
| `chore/`    | Manutenção, configuração, dependências |
| `ci/`       | Pipelines e automações                 |

### Mensagens de commit — Conventional Commits

```
tipo(escopo opcional): descrição curta no imperativo, em minúsculas e sem ponto final

Corpo opcional explicando o porquê.
```

- Tipos: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`.
- Mudança incompatível: `feat!: ...` ou rodapé `BREAKING CHANGE: ...`.
- Commits pequenos e focados: um assunto por commit.
- Exemplos: `feat(sala): permite criar sala privada com código`, `fix(placar): corrige soma de pontos na batida`.

### Pull Requests

- Um PR por assunto, aberto contra a `main`.
- **O título do PR precisa seguir o Conventional Commits**: o check `pr-title` reprova o PR se não seguir.
- Preencha o template [.github/pull_request_template.md](.github/pull_request_template.md):
  descrição, tipo de mudança, como testar e checklist.
- Vincule a issue relacionada com `Closes #N` quando houver.
- Para o merge ser liberado:
  - os checks `build` e `pr-title` precisam estar verdes;
  - a branch precisa estar atualizada com a `main`;
  - todas as conversas de revisão precisam estar resolvidas.
- O merge é **somente por squash** (merge commit e rebase estão desativados). A branch
  é apagada automaticamente após o merge.
- O histórico da `main` é linear: atualize sua branch com `git rebase main` em vez de merge.
- **Não faça merge de PR sem autorização explícita do mantenedor.**

## Estilo de código

Definido no [.editorconfig](.editorconfig) e no [.gitattributes](.gitattributes):

- Codificação UTF-8, indentação de **2 espaços**.
- Quebras de linha **LF** (exceto `.bat`, `.cmd` e `.ps1`, que usam CRLF).
- Linha final em branco no fim do arquivo e sem espaços sobrando no fim das linhas
  (exceto em Markdown).

## CI ([.github/workflows/ci.yml](.github/workflows/ci.yml))

Roda em todo PR e em todo push para a `main`:

- **`build`**: `npm ci` → `npm run lint` → `npm run typecheck` → `npm test` → `npm run build`
  (cada script só roda se existir no `package.json`).
- **`pr-title`**: valida o título do PR no padrão Conventional Commits.

Antes de abrir ou atualizar um PR, rode localmente `npm run lint`, `npm run typecheck`,
`npm test` e `npm run build`, e corrija as falhas. Não desative nem
enfraqueça checks para fazer o CI passar.

## Dependências

- O Dependabot abre PRs semanais para npm (`chore(deps): ...`) e GitHub Actions (`ci: ...`).
- Ao adicionar dependências, use `npm install` e versione o `package-lock.json`.
- Prefira bibliotecas mantidas e amplamente usadas; evite dependências para tarefas triviais.

## Segurança

- Nunca versione segredos: `.env` e `.env.*` estão no `.gitignore`. Documente variáveis
  novas no `.env.example`, sem valores reais.
- Vulnerabilidades seguem o [SECURITY.md](SECURITY.md): nada de issues públicas.

## Issues

- Use os formulários: **🐞 Relatar bug** (título `fix: ...`) ou **✨ Sugerir funcionalidade**
  (título `feat: ...`). Issues em branco estão desativadas.

## Documentação

- Atualize o [README.md](README.md) quando mudar a instalação, os scripts ou o uso.
- Mudanças nestas regras devem ser refletidas no `AGENTS.md` e no `CONTRIBUTING.md` no mesmo PR.

## Resumo rápido para agentes

1. `git checkout main && git pull && git checkout -b tipo/descricao`
2. Implemente com commits no padrão Conventional Commits.
3. Rode lint, typecheck, testes e build localmente.
4. `git push -u origin tipo/descricao` e abra o PR com título convencional e template preenchido.
5. Aguarde o CI verde e a autorização do mantenedor para o squash merge.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
