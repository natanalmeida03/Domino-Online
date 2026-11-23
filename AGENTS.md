# AGENTS.md

Instruções para agentes de IA (Claude Code, Codex, Copilot, Cursor etc.) que trabalham
neste repositório. Siga estas regras sempre. Quando algo não estiver coberto aqui, siga
o [CONTRIBUTING.md](CONTRIBUTING.md).

## Projeto

- **Dominó Online**: jogo de dominó multiplayer online em JavaScript.
- Runtime: **Node.js 24+**, gerenciador de pacotes **npm**.
- Repositório: `natanalmeida03/Domino-Online` (privado), branch padrão `main`.
- Idioma: documentação, comentários, mensagens de commit e PRs em **português**.
  Identificadores de código (variáveis, funções, arquivos) em **inglês**.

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

- **`build`**: `npm ci` → `npm run lint` → `npm test` → `npm run build`
  (cada script só roda se existir no `package.json`).
- **`pr-title`**: valida o título do PR no padrão Conventional Commits.

Antes de abrir ou atualizar um PR, rode localmente os mesmos scripts que existirem
(`npm run lint`, `npm test`, `npm run build`) e corrija as falhas. Não desative nem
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
3. Rode lint, testes e build localmente.
4. `git push -u origin tipo/descricao` e abra o PR com título convencional e template preenchido.
5. Aguarde o CI verde e a autorização do mantenedor para o squash merge.
