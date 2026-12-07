# AGENTS.md

Guide for AI coding agents working in this repository.

## Overview

An **H5P library** (`H5P.GitHubCodeHighlighter`) that fetches source code directly from a public GitHub URL (`raw.githubusercontent.com`), renders it with syntax highlighting using `CodeMirror 1.0` (`H5P-CodeMirror`), displays a discreet header with the filename, a **Copy** button, and a **View on GitHub** link, highlights lines from `#L…` URL anchors and/or manual configuration, and optionally renders an **Open in GitHub Codespaces** button (`https://codespaces.new/<owner>/<repo>[/tree/<branch>]?quickstart=1`).

The repository is also a GitHub Codespaces template with a local H5P development player.

## Repository layout

```
library.json, semantics.json, icon.svg   ← H5P library files live at the repository ROOT
h5p-github-code-highlighter.js           ← component (IIFE attaching H5P.GitHubCodeHighlighter)
h5p-github-code-highlighter.css
language/.en.json, language/pt-br.json   ← semantics.json translations
dev/server.mjs, dev/public/              ← development player (h5p-standalone)
docs/player.png                          ← README screenshot of the rendered component
examples/examples.json + examples/<lang>/ ← self-contained sample files & manifest
scripts/lib.mjs                          ← shared helpers (dev server, packer, tests)
scripts/fetch-libraries.mjs              ← downloads CodeMirror 1.0 into .h5p-libraries/
scripts/dependencies.json                ← commit-pinned H5P dependencies
scripts/pack.mjs, scripts/zip.mjs        ← builds dist/*.h5p with zero npm dependencies
test/*.test.mjs                          ← node:test test suite
.devcontainer/devcontainer.json          ← Python 3.12 + Node 24 + Java 21 Codespaces template
.github/workflows/ci.yml                 ← tests, runnable examples, pack, and v* tag releases
```

Only files returned by `ownLibraryFiles()` in `scripts/lib.mjs` (`library.json`, `semantics.json`, `icon.svg`, `language/*.json`, and entries listed in `preloadedJs`/`preloadedCss`) are included in the H5P library/package. Any new library asset must be referenced in `library.json` or added to `ownLibraryFiles()`.

## Commands

```bash
npm install          # installs h5p-standalone (the only npm dependency)
npm run setup        # downloads CodeMirror 1.0 (H5P-CodeMirror) into .h5p-libraries/
npm run dev          # dev player at http://127.0.0.1:8080 (PORT/HOST configurable) with live reload
npm test             # required before completing any change
npm run pack         # outputs dist/H5P.GitHubCodeHighlighter-<version>.h5p
```

Requires Node.js ≥ 22.2 (uses `zlib.crc32`). No bundler or transpilation: library JS runs directly in the browser.

## Conventions

- **Language:** code, identifiers, docs (`README.md`, `AGENTS.md`), dev player UI, scripts, tests, `semantics.json`, and `language/.en.json` are in English. `language/pt-br.json` provides the Brazilian Portuguese H5P translation.
- **Library JS:** ES2015+ without ES modules (IIFE receiving `H5P.jQuery` and `H5P.EventDispatcher`), `'use strict'`, CSS classes prefixed with `h5p-gch-`. No external dependencies beyond `CodeMirror 1.0` and H5P core.
- **Semantics & translations:** whenever fields in `semantics.json` are added, removed, or reordered, update `language/.en.json` and `language/pt-br.json` with the exact same structure (verified by `test/content.test.mjs`) as well as `DEFAULTS` in `h5p-github-code-highlighter.js`.
- **H5P versioning:** backward-compatible fixes → `patchVersion`; new fields → `minorVersion` (which changes the `Machine.Name-major.minor` folder name; both dev server and packer derive it from `library.json`). Keep `package.json#version` in sync with `major.minor.patch`.
- **Codespaces button:** rendered only when `codespacesRepoUrl` is a valid GitHub repository URL; always appends `?quickstart=1` and opens with `target="_blank"`.

## Key technical notes

- Source code is fetched via `fetch()` from `https://raw.githubusercontent.com/...` — works only for **public** repositories and requires the LMS not to block `raw.githubusercontent.com` via `Content-Security-Policy` (`connect-src`).
- Copy uses `navigator.clipboard.writeText` with a `textarea` + `document.execCommand('copy')` fallback so it still works inside H5P iframes lacking `clipboard-write` permission policy.
- The Codespaces badge loads from `https://github.com/codespaces/badge.svg`; if blocked/offline, it falls back to a styled text button.
- `H5PStandalone` is no longer reachable as a global after the first player mounts, so `dev/public/player.js` captures the reference up front.
- Do not edit `.h5p-libraries/` (generated and gitignored). To upgrade a dependency, update its `ref` in `scripts/dependencies.json` and run `npm run setup -- --force`.
- The packer excludes dotfiles (except `language/.en.json` for our own library) and files outside the standard H5P extension whitelist (such as `LICENSE`).
