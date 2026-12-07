# H5P.GitHubCodeHighlighter

[![Open in GitHub Codespaces](https://github.com/codespaces/badge.svg)](https://codespaces.new/jalerson/H5P.GitHubCodeHighlighter?quickstart=1)

An **H5P** content type (`H5P.GitHubCodeHighlighter`) that fetches a source file directly from a public **GitHub** URL, renders it with syntax highlighting via **CodeMirror** (`H5P-CodeMirror`), and optionally shows an **Open in GitHub Codespaces** button pointing to a template repository.

![H5P.GitHubCodeHighlighter rendered in the development player](docs/player.png)

The goal is to keep source code in **one single place** (its GitHub repository), without duplicating code inside H5P content files.

This repository is also a **GitHub Codespaces template**: clicking the badge above launches a ready-to-use environment with Node.js 24, Python 3.12, and Java 21 that installs dependencies and starts the H5P development player automatically.

---

## Features

- **Single source of truth on GitHub:** accepts standard GitHub file URLs (`https://github.com/<owner>/<repo>/blob/<ref>/<path>`), `/raw/` URLs, and direct `raw.githubusercontent.com` URLs, fetching the file straight from the browser with no backend or API token.
- **Automatic line highlighting from the URL:** GitHub line anchors such as `#L21`, `#L21-L22`, or `#L21C1-L22C20` highlight those lines automatically and can be combined with the manual `highlightLines` option.
- **Automatic language detection:** resolves the CodeMirror syntax mode from the filename/extension, with an optional manual override.
- **Discreet header bar:** shows the filename, detected language badge, a **Copy** button (with iframe-safe fallback), and a **View on GitHub** link.
- **Optional GitHub Codespaces button:** when a template repository URL is provided, displays an **Open in GitHub Codespaces** button pointing to `https://codespaces.new/<owner>/<repo>[/tree/<branch>]?quickstart=1` (opening in a new tab). When omitted, no button is rendered.
- **CodeMirror display options:** button position (`below`/`above`), color theme (`default` light or `nord` dark), max height, line numbers, automatic line wrapping, code folding gutter, tab size, highlight lines, and language override.
- **Localization:** includes English (`en`) and Brazilian Portuguese (`pt-br`) UI translations.

---

## Content parameters (`semantics.json`)

| Field | Required | Description |
|---|---|---|
| **GitHub code URL** (`codeUrl`) | Yes | Public GitHub file URL (`github.com/.../blob/...`, `github.com/.../raw/...`, or `raw.githubusercontent.com/...`). Supports `#L10` and `#L10-L20` anchors. |
| **GitHub Codespaces template repository URL** (`codespacesRepoUrl`) | No | Template repository URL (e.g. `https://github.com/jalerson/H5P.GitHubCodeHighlighter` or with `/tree/<branch>`). Leave empty to hide the button. |
| **Display options** (`display`) | No | Button position (`below`/`above`), color theme (`default`/`nord`), max height (`maxHeight`), line numbers (`lineNumbers`), line wrapping (`lineWrapping`), fold gutter (`foldGutter`), tab size (`tabSize`), highlight lines (`highlightLines`), and language override (`language`). |
| **User interface texts** (`l10n`) | No | Translatable UI labels (Codespaces button, Copy/Copied, View on GitHub, loading and error messages). |

---

## Known limitations

- **Public repositories only:** browser-side `fetch()` requests to `raw.githubusercontent.com` are unauthenticated; private repositories return `404`.
- **Network & LMS CSP:** the learner's browser must be able to reach `https://raw.githubusercontent.com`. If your LMS (e.g. Moodle) enforces a strict `Content-Security-Policy`, allow `https://raw.githubusercontent.com` in `connect-src`.
- **CDN cache:** `raw.githubusercontent.com` serves files with `cache-control: max-age=300` (~5 minutes).
- **Mutability vs. pinning:** pointing to `blob/main/...` automatically reflects edits made on GitHub; to pin an immutable snapshot, use a commit SHA or tag in the URL.

---

## Run in the browser

### In GitHub Codespaces

1. Click the **Open in GitHub Codespaces** badge at the top of this README.
2. Wait for the container setup (`npm ci && npm run setup`).
3. The H5P development player opens automatically on port **8080** (*Ports* tab → *H5P Dev Player*).

### Locally

Requires Node.js ≥ 22.2.

```bash
git clone https://github.com/jalerson/H5P.GitHubCodeHighlighter.git
cd H5P.GitHubCodeHighlighter
npm install
npm run setup   # downloads CodeMirror 1.0 (H5P-CodeMirror) into .h5p-libraries/
npm run dev     # http://127.0.0.1:8080  (set PORT=xxxx for another port)
```

The player uses [h5p-standalone](https://github.com/tunapanda/h5p-standalone) and builds each example on the fly from [`examples/examples.json`](examples/examples.json). Use `#all` in the URL to view all examples together.

---

## Examples

| Example | File | Run command |
|---|---|---|
| Python | [`examples/python/word_counter.py`](examples/python/word_counter.py) | `python examples/python/word_counter.py` |
| JavaScript | [`examples/javascript/requests.js`](examples/javascript/requests.js) | `node examples/javascript/requests.js` |
| CSS | [`examples/css/style.css`](examples/css/style.css) | *(used by the HTML example)* |
| Java | [`examples/java/Main.java`](examples/java/Main.java) | `java examples/java/Main.java` |
| HTML | [`examples/html/index.html`](examples/html/index.html) | `python -m http.server 8000 --directory examples` → open `/html/` |

---

## Install in Moodle (or another H5P platform)

```bash
npm run pack                                 # outputs dist/H5P.GitHubCodeHighlighter-<version>.h5p
npm run pack -- --example=javascript-nord    # pack with a different example as sample content
```

Upload the `.h5p` file to Moodle's Content Bank (or *Site administration → H5P → Manage H5P content types*). The package bundles `H5P.GitHubCodeHighlighter` and its only dependency (`CodeMirror 1.0`). Every `v*` tag publishes the `.h5p` package as a GitHub Release via GitHub Actions.

---

## Scripts

| Command | Description |
|---|---|
| `npm run setup` | Downloads `CodeMirror 1.0` pinned in [`scripts/dependencies.json`](scripts/dependencies.json). |
| `npm run dev` | Starts the development player with live reload. |
| `npm test` | Runs `node:test` unit tests for URL parsing, line highlights, language detection, content params, translations, and ZIP packing. |
| `npm run pack` | Builds an installable `.h5p` package in `dist/`. |

---

## Credits & License

MIT © Jalerson Lima. Built on [H5P-CodeMirror](https://github.com/DegrangeM/H5P-CodeMirror) (Mathieu Degrange / Marijn Haverbeke, MIT) and inspired by [H5P.CodeHighlighterGitHubCodespaces](https://github.com/jalerson/H5P.CodeHighlighterGitHubCodespaces).
