# AGENTS.md

Guia para agentes de IA que trabalham neste repositório.

## O que é

Uma **biblioteca H5P** (`H5P.GitHubCodeHighlighter`) que busca o código-fonte diretamente de uma URL pública do GitHub (`raw.githubusercontent.com`), exibe-o com *syntax highlighting* usando `CodeMirror 1.0` (`H5P-CodeMirror`), inclui um cabeçalho discreto com nome do arquivo, botão **Copiar** e link **Ver no GitHub**, destaca linhas a partir de âncoras `#L…` e/ou configuração manual e, opcionalmente, exibe um botão **Open in GitHub Codespaces** (`https://codespaces.new/<owner>/<repo>?quickstart=1`).

O objetivo é manter o código em um único lugar (o repositório GitHub), sem duplicar o código dentro do `content.json` do H5P.

## Estrutura

```
library.json, semantics.json, icon.svg   ← a biblioteca H5P fica na RAIZ do repositório
h5p-github-code-highlighter.js           ← componente (IIFE em H5P.GitHubCodeHighlighter)
h5p-github-code-highlighter.css
language/.en.json, language/pt-br.json   ← traduções de semantics.json
dev/server.mjs, dev/public/              ← player de desenvolvimento (h5p-standalone)
examples/examples.json                   ← exemplos apontando para URLs reais no GitHub
scripts/lib.mjs                          ← helpers compartilhados (servidor, pack, testes)
scripts/fetch-libraries.mjs              ← baixa CodeMirror 1.0 para .h5p-libraries/
scripts/dependencies.json                ← dependências fixadas por commit
scripts/pack.mjs, scripts/zip.mjs        ← gera dist/*.h5p (sem dependências npm)
test/*.test.mjs                          ← node:test
.devcontainer/devcontainer.json          ← Node 24 com player H5P
.github/workflows/ci.yml                 ← testes, pack e release em tags v*
```

Só entram no pacote/biblioteca os arquivos devolvidos por `ownLibraryFiles()` em `scripts/lib.mjs`
(`library.json`, `semantics.json`, `icon.svg`, `language/*.json` e os `preloadedJs`/`preloadedCss`).
Arquivos novos da biblioteca precisam constar em `library.json` ou nessa função.

## Comandos

```bash
npm install          # instala h5p-standalone (única dependência)
npm run setup        # baixa CodeMirror 1.0 (H5P-CodeMirror) em .h5p-libraries/
npm run dev          # player em http://127.0.0.1:8080 (PORT/HOST configuráveis); recarga automática
npm test             # obrigatório antes de concluir qualquer mudança
npm run pack         # dist/H5P.GitHubCodeHighlighter-<versão>.h5p
```

Node.js ≥ 22.2 (usa `zlib.crc32`). Sem bundler, sem transpilação: o JS da biblioteca roda direto no navegador.

## Convenções

- **Idioma:** código, identificadores, `semantics.json` e `.en.json` em inglês. README, exemplos,
  mensagens de scripts e textos do player em português (pt-BR).
- **JS da biblioteca:** ES2015+ sem módulos (IIFE recebendo `H5P.jQuery` e `H5P.EventDispatcher`),
  `'use strict'`, classes CSS com prefixo `h5p-gch-`. Não usar dependências externas além de `CodeMirror 1.0` e do H5P core.
- **Semantics:** ao adicionar/remover/reordenar campos em `semantics.json`, atualize
  `language/.en.json` e `language/pt-br.json` com a mesma estrutura (há teste para isso) e os
  `DEFAULTS` no JS.
- **Versionamento H5P:** mudanças compatíveis → `patchVersion`; novos campos → `minorVersion`
  (o nome da pasta `Machine.Name-major.minor` muda; o player e o pack já derivam isso de `library.json`).
  Mantenha `package.json#version` igual a `major.minor.patch`.
- **Codespaces:** o botão só é exibido quando `codespacesRepoUrl` for preenchida com uma URL válida de repositório do GitHub, sempre com `quickstart=1` fixo e `target="_blank"`.

## Pontos de atenção

- O componente lê o arquivo via `fetch()` em `https://raw.githubusercontent.com/...` — funciona apenas para repositórios **públicos** e requer que o LMS/Moodle não bloqueie `raw.githubusercontent.com` via `Content-Security-Policy` (`connect-src`).
- O botão de copiar usa `navigator.clipboard.writeText` com fallback via `textarea` + `execCommand('copy')` para funcionar mesmo dentro de iframes H5P sem a *Permissions-Policy* `clipboard-write`.
- O badge do Codespaces vem de `https://github.com/codespaces/badge.svg`; se falhar, o JS troca por um botão de texto.
- `H5PStandalone` deixa de existir como global depois que o primeiro player carrega; por isso `dev/public/player.js` guarda a referência antes.
- Não edite `.h5p-libraries/` (gerado e ignorado pelo git). Para atualizar uma dependência, mude o `ref` em `scripts/dependencies.json` e rode `npm run setup -- --force`.
- O pack exclui dotfiles (exceto `language/.en.json`, que é da própria biblioteca) e arquivos com extensões fora da whitelist padrão do H5P (ex.: `LICENSE`).
