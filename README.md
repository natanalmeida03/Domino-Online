# Dominó Online

Jogo de dominó multiplayer online feito em JavaScript.

> 🚧 Projeto em desenvolvimento.

## Sumário

- [Sobre](#sobre)
- [Tecnologias](#tecnologias)
- [Como rodar](#como-rodar)
- [Fluxo de trabalho](#fluxo-de-trabalho)
- [Contribuindo](#contribuindo)
- [Licença](#licença)

## Sobre

<!-- Descreva aqui o objetivo do jogo, as regras suportadas e as principais funcionalidades. -->

## Tecnologias

- [Next.js 16](https://nextjs.org/) (App Router) + React 19
- TypeScript
- Tailwind CSS 4
- [Supabase](https://supabase.com/) (Auth, Postgres e Realtime)
- Vitest + Testing Library
- Node.js 24+

## Como rodar

```bash
# Clonar o repositório
git clone https://github.com/natanalmeida03/Domino-Online.git
cd Domino-Online

# Instalar dependências
npm install

# Configurar variáveis de ambiente
cp .env.example .env.local
# Preencha NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY e SUPABASE_SECRET_KEY

# Rodar em desenvolvimento (http://localhost:3000)
npm run dev
```

### Supabase

1. Crie um projeto em [supabase.com/dashboard](https://supabase.com/dashboard).
2. Em **Project Settings → API Keys**, copie a URL do projeto, a chave **publishable** e a
   chave **secret**.
3. Cole os valores no `.env.local`. A chave secreta (`SUPABASE_SECRET_KEY`) é usada só no
   servidor, em [`src/lib/supabase/admin.ts`](src/lib/supabase/admin.ts); nunca a exponha
   com o prefixo `NEXT_PUBLIC_`.
4. Ative o login anônimo em **Authentication → Sign In / Providers → Allow anonymous
   sign-ins**. Em **Authentication → Rate Limits**, confira o limite de logins anônimos
   por hora por IP.
5. Aplique as migrations (veja abaixo).

O app abre mesmo sem o `.env.local`, mas os recursos do Supabase ficam desativados.

#### Autenticação

O jogador só informa o nome na tela inicial. Ao clicar em **Jogar online**, **Criar mesa** ou
**Entrar com código**, a Server Function [`startGuestSession`](src/app/_actions/guest-session.ts)
valida o nome, cria (ou reaproveita) uma sessão anônima do Supabase e grava o nome nos
metadados do usuário e na tabela `profiles`.

Os clientes só **leem** dados (com RLS). Toda escrita passa por Server Functions que validam
a ação antes de gravar com o cliente administrativo.

#### Migrations e tipos

Toda mudança de schema entra por migration versionada em `supabase/migrations/`; não altere
o banco pelo painel. A Supabase CLI já vem nas dependências de desenvolvimento.

```bash
# Uma vez: entrar na CLI e vincular o projeto (o ref está na URL do painel)
npx supabase login
npx supabase link --project-ref <ref-do-projeto>

# Criar uma migration nova
npx supabase migration new nome_da_mudanca

# Aplicar as migrations pendentes no projeto vinculado
npx supabase db push

# Regenerar os tipos em src/lib/supabase/database.types.ts
npm run db:types
```

Os clientes de `src/lib/supabase/` são tipados com o `Database` gerado; rode
`npm run db:types` depois de cada migration e versione o arquivo gerado.

Os testes de RLS ficam em `supabase/tests/`. Cada arquivo roda dentro de uma transação e
desfaz tudo no fim, então pode ser executado no projeto da nuvem (pelo SQL Editor do painel ou
com `psql`); qualquer falha interrompe com uma exceção.

A limpeza de mesas roda no próprio banco pelo `pg_cron` (job `limpeza-de-mesas`, a cada 15
minutos, criado pela migration `abandon_and_cleanup`): apaga mesas sem atividade há 2 horas,
mesas encerradas há mais de 1 dia e usuários anônimos sem mesa e sem uso há 30 dias.

### Scripts

| Comando              | O que faz                          |
| -------------------- | ---------------------------------- |
| `npm run dev`        | Servidor de desenvolvimento        |
| `npm run build`      | Build de produção                  |
| `npm start`          | Servidor de produção (após build)  |
| `npm run lint`       | ESLint                             |
| `npm run typecheck`  | Checagem de tipos                  |
| `npm test`           | Testes                             |
| `npm run test:watch` | Testes em modo watch               |
| `npm run db:types`   | Gera os tipos do banco (Supabase)  |

## Fluxo de trabalho

- A branch `main` é protegida: toda alteração entra por Pull Request com o CI passando.
- Crie branches a partir da `main` seguindo o padrão `tipo/descricao-curta`
  (ex.: `feat/sala-de-jogo`, `fix/contagem-de-pontos`).
- As mensagens de commit seguem o [Conventional Commits](https://www.conventionalcommits.org/pt-br/).

Detalhes em [CONTRIBUTING.md](CONTRIBUTING.md).

## Contribuindo

Leia o [guia de contribuição](CONTRIBUTING.md) e o [código de conduta](CODE_OF_CONDUCT.md).
Para relatar vulnerabilidades, veja a [política de segurança](SECURITY.md).

## Licença

Distribuído sob a licença MIT. Veja [LICENSE](LICENSE).
