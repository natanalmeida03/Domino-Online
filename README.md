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
# Preencha NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY

# Rodar em desenvolvimento (http://localhost:3000)
npm run dev
```

### Supabase

1. Crie um projeto em [supabase.com/dashboard](https://supabase.com/dashboard).
2. Em **Project Settings → API Keys**, copie a URL do projeto e a chave **publishable**.
3. Cole os valores no `.env.local`.

O app abre mesmo sem o `.env.local`, mas os recursos do Supabase ficam desativados.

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
