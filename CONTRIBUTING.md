# Guia de contribuição

Obrigado pelo interesse em contribuir com o Dominó Online!

## Fluxo

1. Atualize a `main`: `git checkout main && git pull`.
2. Crie uma branch: `git checkout -b tipo/descricao-curta`.
3. Faça commits pequenos e focados.
4. Envie a branch: `git push -u origin tipo/descricao-curta`.
5. Abra um Pull Request para a `main` preenchendo o template.
6. Aguarde o CI passar e a revisão antes do merge.

A `main` é protegida: não é possível enviar commits direto para ela.

## Nomes de branch

| Prefixo     | Uso                                   |
| ----------- | ------------------------------------- |
| `feat/`     | Nova funcionalidade                   |
| `fix/`      | Correção de bug                       |
| `docs/`     | Documentação                          |
| `refactor/` | Refatoração sem mudar comportamento   |
| `test/`     | Testes                                |
| `chore/`    | Manutenção, configuração, dependências |

## Mensagens de commit

Seguimos o [Conventional Commits](https://www.conventionalcommits.org/pt-br/):

```
tipo(escopo opcional): descrição curta no imperativo

Corpo opcional explicando o porquê da mudança.
```

Tipos: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`.

Exemplos:

```
feat(sala): permite criar sala privada com código
fix(placar): corrige soma de pontos na batida
docs: adiciona instruções de instalação
```

Mudanças incompatíveis usam `!` ou o rodapé `BREAKING CHANGE:`.

## Pull Requests

- Um PR por assunto.
- Descreva o que mudou e como testar.
- Vincule a issue relacionada (`Closes #123`).
- Prefira **Squash and merge** para manter o histórico da `main` limpo.

## Estilo de código

O projeto usa [EditorConfig](https://editorconfig.org/). Instale o plugin do seu editor
para aplicar automaticamente indentação de 2 espaços, UTF-8 e quebras de linha LF.
