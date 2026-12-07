#!/usr/bin/env node
// Dev server: plays the component with h5p-standalone, building each example's
// H5P content on the fly from examples/examples.json. Reloads the page on changes.
//
// Usage: node dev/server.mjs   (PORT=8080 HOST=127.0.0.1 by default)
import { createReadStream, existsSync, statSync, watch } from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {
  LIBRARIES_DIR,
  ROOT,
  buildContentParams,
  buildH5PJson,
  findExample,
  libraryFolderName,
  ownLibraryFiles,
  readExamplesManifest,
  readOwnLibrary,
  resolveDependencies
} from '../scripts/lib.mjs';

const PORT = Number(process.env.PORT || 8080);
const HOST = process.env.HOST || '127.0.0.1';
const PUBLIC_DIR = path.join(ROOT, 'dev', 'public');
const STANDALONE_DIR = path.join(ROOT, 'node_modules', 'h5p-standalone', 'dist');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf'
};

/** Resolves `relative` inside `baseDir`, refusing path traversal. */
function safeJoin(baseDir, relative) {
  const target = path.resolve(baseDir, '.' + path.posix.normalize('/' + relative));
  return target === baseDir || target.startsWith(baseDir + path.sep) ? target : null;
}

function sendFile(res, file) {
  if (!file || !existsSync(file) || !statSync(file).isFile()) {
    return sendError(res, 404, 'Not found');
  }
  res.writeHead(200, {
    'Content-Type': MIME_TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream',
    'Cache-Control': 'no-store'
  });
  createReadStream(file).pipe(res);
}

function sendJson(res, data) {
  res.writeHead(200, { 'Content-Type': MIME_TYPES['.json'], 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data, null, 2));
}

function sendError(res, status, message) {
  res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end(message);
}

// --- Live reload (Server-Sent Events) ---------------------------------------
const reloadClients = new Set();
let reloadTimer;

function notifyReload(reason) {
  clearTimeout(reloadTimer);
  reloadTimer = setTimeout(() => {
    console.log(`↻ ${reason}`);
    for (const client of reloadClients) {
      client.write('event: reload\ndata: {}\n\n');
    }
  }, 150);
}

const IGNORED = /^(node_modules|\.git|dist|\.h5p-libraries)(\/|$)/;
try {
  watch(ROOT, { recursive: true }, (_event, filename) => {
    const file = (filename || '').split(path.sep).join('/');
    if (file && !IGNORED.test(file)) {
      notifyReload(file);
    }
  });
}
catch (error) {
  console.warn(`Live reload desativado: ${error.message}`);
}

// --- Routes ------------------------------------------------------------------
function handle(req, res) {
  const { pathname } = new URL(req.url, 'http://localhost');
  const route = decodeURIComponent(pathname);

  if (route === '/' || route === '/index.html') {
    return sendFile(res, path.join(PUBLIC_DIR, 'index.html'));
  }

  if (route.startsWith('/public/')) {
    return sendFile(res, safeJoin(PUBLIC_DIR, route.slice('/public/'.length)));
  }

  if (route.startsWith('/h5p-standalone/')) {
    return sendFile(res, safeJoin(STANDALONE_DIR, route.slice('/h5p-standalone/'.length)));
  }

  if (route === '/events') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-store',
      Connection: 'keep-alive'
    });
    res.write('retry: 1000\n\n');
    reloadClients.add(res);
    req.on('close', () => reloadClients.delete(res));
    return undefined;
  }

  if (route === '/api/examples') {
    const manifest = readExamplesManifest();
    const { missing } = resolveDependencies();
    return sendJson(res, {
      library: readOwnLibrary(),
      missingLibraries: missing,
      examples: manifest.examples.map(({ id, title, tag, codeUrl, codespacesRepoUrl }) => ({
        id,
        title,
        tag: tag || '',
        codeUrl,
        codespacesRepoUrl: codespacesRepoUrl || ''
      }))
    });
  }

  // /content/<id>/h5p.json and /content/<id>/content/content.json
  const contentMatch = route.match(/^\/content\/([\w-]+)\/(h5p\.json|content\/content\.json)$/);
  if (contentMatch) {
    const manifest = readExamplesManifest();
    const example = findExample(contentMatch[1], manifest);
    if (!example) {
      return sendError(res, 404, `Exemplo "${contentMatch[1]}" não encontrado`);
    }
    try {
      return sendJson(res, contentMatch[2] === 'h5p.json'
        ? buildH5PJson(example)
        : buildContentParams(example, { l10n: manifest.l10n }));
    }
    catch (error) {
      return sendError(res, 500, error.message);
    }
  }

  // /libraries/<Machine.Name-x.y>/<file>
  const libraryMatch = route.match(/^\/libraries\/([^/]+)\/(.+)$/);
  if (libraryMatch) {
    const [, folder, file] = libraryMatch;
    if (folder === libraryFolderName(readOwnLibrary())) {
      // The component itself is served straight from the repository root.
      return ownLibraryFiles().includes(file) ? sendFile(res, path.join(ROOT, file)) : sendError(res, 404, 'Not found');
    }
    return sendFile(res, safeJoin(LIBRARIES_DIR, `${folder}/${file}`));
  }

  return sendError(res, 404, 'Not found');
}

const server = http.createServer((req, res) => {
  try {
    handle(req, res);
  }
  catch (error) {
    console.error(error);
    sendError(res, 500, error.message);
  }
});

server.listen(PORT, HOST, () => {
  const { missing } = resolveDependencies();
  if (missing.length) {
    console.warn(`⚠ Bibliotecas ausentes: ${missing.join(', ')}. Execute: npm run setup`);
  }
  if (!existsSync(STANDALONE_DIR)) {
    console.warn('⚠ h5p-standalone não encontrado. Execute: npm install');
  }
  console.log(`Player H5P em http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}`);
});
