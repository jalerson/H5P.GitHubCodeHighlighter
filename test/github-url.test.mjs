import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import vm from 'node:vm';
import { LIBRARIES_DIR, ROOT, readOwnLibrary } from '../scripts/lib.mjs';

/** Loads the component in a sandbox with a minimal H5P stub. */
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
const {
  parseGitHubLineAnchor,
  parseGitHubCodeUrl,
  mergeHighlightLines,
  buildCodespacesUrl,
  resolveLanguageMode,
  stripSingleTrailingNewline
} = Component;

test('parseGitHubCodeUrl converts standard github.com blob URLs to raw URLs', () => {
  const parsed = parseGitHubCodeUrl(
    'https://github.com/jalerson/H5P.CodeHighlighterGitHubCodespaces/blob/main/examples/python/contador_palavras.py'
  );
  assert.deepEqual({ ...parsed }, {
    owner: 'jalerson',
    repo: 'H5P.CodeHighlighterGitHubCodespaces',
    repository: 'jalerson/H5P.CodeHighlighterGitHubCodespaces',
    fileName: 'contador_palavras.py',
    filePath: 'examples/python/contador_palavras.py',
    rawUrl: 'https://raw.githubusercontent.com/jalerson/H5P.CodeHighlighterGitHubCodespaces/main/examples/python/contador_palavras.py',
    viewUrl: 'https://github.com/jalerson/H5P.CodeHighlighterGitHubCodespaces/blob/main/examples/python/contador_palavras.py',
    anchorHighlightLines: ''
  });
});

test('parseGitHubCodeUrl preserves #L line anchors and strips query strings from rawUrl', () => {
  const parsed = parseGitHubCodeUrl(
    'https://github.com/jalerson/H5P.CodeHighlighterGitHubCodespaces/blob/main/examples/python/contador_palavras.py?plain=1#L21-L22'
  );
  assert.equal(
    parsed.rawUrl,
    'https://raw.githubusercontent.com/jalerson/H5P.CodeHighlighterGitHubCodespaces/main/examples/python/contador_palavras.py'
  );
  assert.equal(
    parsed.viewUrl,
    'https://github.com/jalerson/H5P.CodeHighlighterGitHubCodespaces/blob/main/examples/python/contador_palavras.py#L21-L22'
  );
  assert.equal(parsed.anchorHighlightLines, '21-22');
});

test('parseGitHubCodeUrl supports raw.githubusercontent.com and refs/heads URLs', () => {
  const direct = parseGitHubCodeUrl(
    'https://raw.githubusercontent.com/jalerson/repo/main/src/index.html#L4'
  );
  assert.equal(direct.rawUrl, 'https://raw.githubusercontent.com/jalerson/repo/main/src/index.html');
  assert.equal(direct.viewUrl, 'https://github.com/jalerson/repo/blob/main/src/index.html#L4');
  assert.equal(direct.fileName, 'index.html');
  assert.equal(direct.anchorHighlightLines, '4');

  const refsHeads = parseGitHubCodeUrl(
    'https://raw.githubusercontent.com/jalerson/repo/refs/heads/main/src/app.js'
  );
  assert.equal(refsHeads.rawUrl, 'https://raw.githubusercontent.com/jalerson/repo/refs/heads/main/src/app.js');
  assert.equal(refsHeads.viewUrl, 'https://github.com/jalerson/repo/blob/main/src/app.js');
  assert.equal(refsHeads.fileName, 'app.js');
});

test('parseGitHubCodeUrl supports github.com /raw/ URLs and HTML-encoded ampersands', () => {
  const parsed = parseGitHubCodeUrl(
    'https://github.com/owner/repo/raw/refs/heads/main/dir/Main.java?a=1&amp;b=2#L3-L8'
  );
  assert.equal(parsed.rawUrl, 'https://raw.githubusercontent.com/owner/repo/refs/heads/main/dir/Main.java');
  assert.equal(parsed.viewUrl, 'https://github.com/owner/repo/blob/main/dir/Main.java#L3-L8');
  assert.equal(parsed.anchorHighlightLines, '3-8');
});

test('parseGitHubCodeUrl rejects invalid, non-HTTPS, non-GitHub, or traversal URLs', () => {
  const invalid = [
    '',
    'not a url',
    'http://github.com/owner/repo/blob/main/file.py',
    'https://gitlab.com/owner/repo/blob/main/file.py',
    'https://github.com/owner/repo',
    'https://github.com/owner/repo/tree/main/dir',
    'https://github.com/owner/repo/blob/main',
    'https://github.com/owner/repo/blob/main/../secret.py',
    'https://github.com/owner/repo/blob/main/%2e%2e/secret.py',
    'https://raw.githubusercontent.com/owner/repo/main',
    'https://raw.githubusercontent.com/owner/repo/refs/heads/main'
  ];
  for (const input of invalid) {
    assert.equal(parseGitHubCodeUrl(input), null, input);
  }
});

test('parseGitHubLineAnchor parses single lines, ranges, column anchors, and reversed ranges', () => {
  assert.equal(parseGitHubLineAnchor('#L21'), '21');
  assert.equal(parseGitHubLineAnchor('#L21-L22'), '21-22');
  assert.equal(parseGitHubLineAnchor('#L21C4-L25C12'), '21-25');
  assert.equal(parseGitHubLineAnchor('#L15C2'), '15');
  assert.equal(parseGitHubLineAnchor('#L30-L10'), '10-30');
  assert.equal(parseGitHubLineAnchor('#readme'), '');
  assert.equal(parseGitHubLineAnchor('#L0'), '');
  assert.equal(parseGitHubLineAnchor(''), '');
});

test('mergeHighlightLines merges anchor and manual ranges without duplicates', () => {
  assert.equal(mergeHighlightLines('21-22', '1, 3, 21-22, 5-8'), '21-22,1,3,5-8');
  assert.equal(mergeHighlightLines('', '1,3,invalid,5-7'), '1,3,5-7');
  assert.equal(mergeHighlightLines('10', ''), '10');
  assert.equal(mergeHighlightLines('', ''), '');
});

test('buildCodespacesUrl builds quickstart=1 URLs and handles optional/invalid inputs', () => {
  assert.equal(
    buildCodespacesUrl('https://github.com/jalerson/H5P.CodeHighlighterGitHubCodespaces'),
    'https://codespaces.new/jalerson/H5P.CodeHighlighterGitHubCodespaces?quickstart=1'
  );
  assert.equal(
    buildCodespacesUrl(' https://www.github.com/owner/repo.git/ '),
    'https://codespaces.new/owner/repo?quickstart=1'
  );
  assert.equal(
    buildCodespacesUrl('https://github.com/owner/repo/tree/feature/x y'),
    'https://codespaces.new/owner/repo/tree/feature/x%20y?quickstart=1'
  );
  for (const invalid of [
    '',
    '   ',
    'owner/repo',
    'http://github.com/owner/repo',
    'https://gitlab.com/owner/repo',
    'https://github.com/owner',
    'https://github.com/owner/repo/issues',
    'https://github.com/owner/repo/blob/main/file.py',
    'https://github.com/owner/repo/tree/',
    'https://github.com/owner/repo/tree/..'
  ]) {
    assert.equal(buildCodespacesUrl(invalid), null, invalid);
  }
});

test('stripSingleTrailingNewline strips only one trailing newline', () => {
  assert.equal(stripSingleTrailingNewline('a\nb\n'), 'a\nb');
  assert.equal(stripSingleTrailingNewline('a\r\nb\r\n'), 'a\r\nb');
  assert.equal(stripSingleTrailingNewline('a\nb\n\n'), 'a\nb\n');
  assert.equal(stripSingleTrailingNewline('a'), 'a');
});

test('resolveLanguageMode detects languages via CodeMirror mode/meta.js', {
  skip: !existsSync(path.join(LIBRARIES_DIR, 'CodeMirror-1.0', 'mode', 'meta.js')) && 'execute npm run setup'
}, () => {
  const cmSandbox = { CodeMirror: {} };
  const ctx = vm.createContext(cmSandbox);
  vm.runInContext(
    readFileSync(path.join(LIBRARIES_DIR, 'CodeMirror-1.0', 'mode', 'meta.js'), 'utf8'),
    ctx
  );

  const cm = ctx.CodeMirror;
  assert.equal(resolveLanguageMode('', 'contador_palavras.py', cm).name, 'Python');
  assert.equal(resolveLanguageMode('', 'requisicoes.js', cm).name, 'JavaScript');
  assert.equal(resolveLanguageMode('', 'Main.java', cm).name, 'Java');
  assert.equal(resolveLanguageMode('', 'index.html', cm).name, 'HTML');
  assert.equal(resolveLanguageMode('', 'style.css', cm).name, 'CSS');
  assert.equal(resolveLanguageMode('python', 'unknown_file', cm).name, 'Python');
  assert.equal(resolveLanguageMode('.ts', 'unknown_file', cm).name, 'TypeScript');
  assert.equal(resolveLanguageMode('c++', 'unknown_file', cm).name, 'C++');
  assert.equal(resolveLanguageMode('', 'file_without_extension', cm), null);
});
