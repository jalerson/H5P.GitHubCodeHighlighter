# H5P.GitHubCodeHighlighter

Tipo de conteúdo **H5P** que busca um arquivo de código-fonte diretamente de uma URL pública do **GitHub**, renderiza-o com *syntax highlighting* via **CodeMirror** (`H5P-CodeMirror`) e, opcionalmente, exibe um botão **Open in GitHub Codespaces** apontando para um repositório modelo.

O objetivo é manter o código em **um único lugar** (o repositório no GitHub), sem duplicar o código dentro do conteúdo H5P.

---

## Recursos

- **Fonte única no GitHub:** aceita URLs padrão (`https://github.com/<dono>/<repo>/blob/<ref>/<arquivo>`) e URLs `raw.githubusercontent.com`, buscando o código direto do navegador sem backend ou token.
- **Destaque automático de linhas pela URL:** âncoras do GitHub como `#L21` ou `#L21-L22` (inclusive com coluna, `#L21C1-L22C20`) destacam as linhas automaticamente e podem ser combinadas com o campo manual `highlightLines`.
- **Detecção automática de linguagem:** identifica o modo do CodeMirror pelo nome/extensão do arquivo, com opção de sobrescrever manualmente.
- **Cabeçalho discreto:** exibe o nome do arquivo, botão **Copiar** (com fallback para iframes) e link **Ver no GitHub**.
- **GitHub Codespaces opcional:** se a URL de um repositório modelo for informada, exibe o botão **Open in GitHub Codespaces** apontando para `https://codespaces.new/<dono>/<repo>[/tree/<branch>]?quickstart=1` (em nova aba). Quando omitida, o botão não aparece.
- **Opções de exibição (CodeMirror):** posição do botão (acima/abaixo), tema claro (`default`) ou escuro (`nord`), altura máxima, números de linha, quebra automática de linha, recolhimento de blocos (*fold gutter*), tamanho da tabulação, destaque de linhas e sobrescrita de linguagem.
- **Tradução:** interface em inglês (`en`) e português do Brasil (`pt-br`).

---

## Campos do componente (`semantics.json`)

| Campo | Obrigatório | Descrição |
|---|---|---|
| **URL do código no GitHub** (`codeUrl`) | Sim | URL do arquivo no GitHub (`github.com/.../blob/...` ou `raw.githubusercontent.com/...`). Suporta `#L10` e `#L10-L20`. |
| **URL do repositório modelo do GitHub Codespaces** (`codespacesRepoUrl`) | Não | URL do repositório modelo (ex.: `https://github.com/jalerson/H5P.CodeHighlighterGitHubCodespaces` ou com `/tree/<branch>`). Se vazio, o botão não é exibido. |
| **Opções de exibição** (`display`) | Não | Posição do botão (`below`/`above`), tema (`default`/`nord`), altura máxima (`maxHeight`), números de linha (`lineNumbers`), quebra de linha (`lineWrapping`), recolher blocos (`foldGutter`), tamanho da tabulação (`tabSize`), destaque de linhas (`highlightLines`) e linguagem (`language`). |
| **Textos da interface** (`l10n`) | Não | Rótulos traduzíveis da interface (botão Codespaces, copiar, ver no GitHub, carregamento e erros). |

---

## Limitações conhecidas

- **Repositórios públicos apenas:** o `fetch()` no navegador consulta `raw.githubusercontent.com` sem autenticação; repositórios privados retornam `404`.
- **Rede e CSP:** o navegador do estudante precisa acessar `https://raw.githubusercontent.com`. Se o LMS (ex.: Moodle) aplicar um header `Content-Security-Policy` restritivo, libere `https://raw.githubusercontent.com` em `connect-src`.
- **Cache:** o CDN do `raw.githubusercontent.com` usa `cache-control: max-age=300` (~5 minutos).
- **Estabilidade do link:** apontar para `blob/main/...` reflete edições automaticamente; para fixar uma versão imutável, use um *commit SHA* ou *tag* na URL.

---

## Testar localmente

Requer Node.js ≥ 22.2.

```bash
git clone https://github.com/jalerson/H5P.GitHubCodeHighlighter.git
cd H5P.GitHubCodeHighlighter
npm install
npm run setup   # baixa CodeMirror 1.0 (H5P-CodeMirror) em .h5p-libraries/
npm run dev     # http://127.0.0.1:8080  (use PORT=xxxx para outra porta)
```

O player usa o [h5p-standalone](https://github.com/tunapanda/h5p-standalone) e carrega os exemplos declarados em [`examples/examples.json`](examples/examples.json). Use `#todos` na URL para visualizar todos os exemplos de uma vez.

---

## Instalar no Moodle (ou outra plataforma H5P)

```bash
npm run pack                                 # gera dist/H5P.GitHubCodeHighlighter-<versão>.h5p
npm run pack -- --example=javascript-nord    # usa outro exemplo como conteúdo do pacote
```

Envie o arquivo `.h5p` ao banco de conteúdo do Moodle (ou em *Administração do site → H5P → Gerenciar tipos de conteúdo H5P*). O pacote inclui `H5P.GitHubCodeHighlighter` e sua única dependência (`CodeMirror 1.0`). Cada tag `v*` publica o pacote como *release* pelo GitHub Actions.

---

## Scripts

| Comando | O que faz |
|---|---|
| `npm run setup` | Baixa `CodeMirror 1.0` fixado em [`scripts/dependencies.json`](scripts/dependencies.json). |
| `npm run dev` | Sobe o player de desenvolvimento com recarga automática. |
| `npm test` | Testes (`node:test`) de parsing de URLs, highlight de linhas, idioma, conteúdo, traduções e ZIP. |
| `npm run pack` | Gera o pacote `.h5p` instalável em `dist/`. |

---

## Créditos e licença

MIT © Jalerson Lima. Baseado em [H5P-CodeMirror](https://github.com/DegrangeM/H5P-CodeMirror) (Mathieu Degrange / Marijn Haverbeke, MIT) e inspirado em [H5P.CodeHighlighterGitHubCodespaces](https://github.com/jalerson/H5P.CodeHighlighterGitHubCodespaces).
