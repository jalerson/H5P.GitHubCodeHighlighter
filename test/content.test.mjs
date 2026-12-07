import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import vm from 'node:vm';
import {
  LIBRARIES_DIR,
  ROOT,
  buildContentParams,
  buildH5PJson,
  readExamplesManifest,
  readJson,
  readOwnLibrary,
  resolveDependencies
} from '../scripts/lib.mjs';

const manifest = readExamplesManifest();
const semantics = readJson(path.join(ROOT, 'semantics.json'));

function loadComponent() {
  const H5P = {
    jQuery: function jQuery() {},
    EventDispatcher: function EventDispatcher() {}
  };
  const context = vm.createContext({ H5P, URL });
  const script = readOwnLibrary().preloadedJs[0].path;
  vm.runInContext(readFileSync(path.join(ROOT, script), 'utf8'), context);
  return context.H5P.GitHubCodeHighlighter;
}

const Component = loadComponent();

test('every example has a unique id and valid self-contained GitHub URLs matching semantics regexes', () => {
  const pkg = readJson(path.join(ROOT, 'package.json'));
  const repoMatch = pkg.repository.url.match(/github\.com\/([^/]+\/[^/]+?)(?:\.git)?$/);
  const expectedRepo = repoMatch[1];
  const codeUrlPattern = new RegExp(semantics.find((f) => f.name === 'codeUrl').regexp.pattern);
  const repoUrlPattern = new RegExp(semantics.find((f) => f.name === 'codespacesRepoUrl').regexp.pattern);
  const ids = new Set();

  for (const example of manifest.examples) {
    assert.ok(!ids.has(example.id), `duplicate id: ${example.id}`);
    ids.add(example.id);
    assert.match(example.id, /^[\w-]+$/);
    assert.match(example.codeUrl, codeUrlPattern, example.id);

    const parsed = Component.parseGitHubCodeUrl(example.codeUrl);
    assert.ok(parsed, example.id);
    assert.equal(parsed.repository, expectedRepo, `${example.id} must reference ${expectedRepo}`);
    assert.ok(existsSync(path.join(ROOT, parsed.filePath)), `${example.id}: missing local file ${parsed.filePath}`);

    if (example.codespacesRepoUrl) {
      assert.match(example.codespacesRepoUrl, repoUrlPattern, example.id);
      const codespacesUrl = Component.buildCodespacesUrl(example.codespacesRepoUrl);
      assert.ok(codespacesUrl, example.id);
      assert.ok(codespacesUrl.includes(`/${expectedRepo}`), `${example.id} Codespaces URL must reference ${expectedRepo}`);
    }
  }
});

test('buildContentParams produces complete params for every example', () => {
  for (const example of manifest.examples) {
    const params = buildContentParams(example, { l10n: manifest.l10n });
    assert.equal(params.codeUrl, example.codeUrl);
    assert.equal(params.codespacesRepoUrl, example.codespacesRepoUrl || '');
    assert.ok(['above', 'below'].includes(params.display.buttonPosition));
    assert.ok(['default', 'nord'].includes(params.display.theme));
    assert.equal(params.l10n.openCodespacesLabel, manifest.l10n.openCodespacesLabel);
  }
});

test('translations mirror semantics.json', () => {
  const shape = (fields) => fields.map((field) => (field.fields
    ? shape(field.fields)
    : (field.options || []).filter((option) => typeof option === 'object').length));

  for (const file of ['.en.json', 'pt-br.json']) {
    const translation = readJson(path.join(ROOT, 'language', file)).semantics;
    assert.deepEqual(shape(translation), shape(semantics), file);
  }
});

test('library.json references existing files and matches package.json version', () => {
  const library = readOwnLibrary();
  const pkg = readJson(path.join(ROOT, 'package.json'));
  assert.equal(`${library.majorVersion}.${library.minorVersion}.${library.patchVersion}`, pkg.version);

  for (const entry of [...library.preloadedJs, ...library.preloadedCss]) {
    assert.ok(existsSync(path.join(ROOT, entry.path)), entry.path);
  }
});

test('dependencies resolve cleanly when installed', { skip: !existsSync(LIBRARIES_DIR) && 'run npm run setup' }, () => {
  const { folders, missing } = resolveDependencies({ includeEditor: true });
  assert.deepEqual(missing, []);
  assert.deepEqual(folders, ['CodeMirror-1.0']);

  const h5pJson = buildH5PJson(manifest.examples[0]);
  assert.equal(h5pJson.mainLibrary, 'H5P.GitHubCodeHighlighter');
  assert.deepEqual(
    h5pJson.preloadedDependencies.map((d) => `${d.machineName}-${d.majorVersion}.${d.minorVersion}`),
    ['H5P.GitHubCodeHighlighter-1.0', 'CodeMirror-1.0']
  );
});
