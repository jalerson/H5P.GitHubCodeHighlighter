#!/usr/bin/env node
// Builds an installable .h5p package: this library + its dependencies + one example as content.
// Upload it to Moodle/WordPress/Drupal to install the content type.
//
// Usage: node scripts/pack.mjs [--example=<id>] [--out=<file>]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import {
  LIBRARIES_DIR,
  ROOT,
  buildContentParams,
  buildH5PJson,
  findExample,
  libraryFolderName,
  listPackableFiles,
  ownLibraryFiles,
  readExamplesManifest,
  readOwnLibrary,
  resolveDependencies
} from './lib.mjs';
import { createZip } from './zip.mjs';

function argument(name) {
  const prefix = `--${name}=`;
  const found = process.argv.find((arg) => arg.startsWith(prefix));
  return found ? found.slice(prefix.length) : undefined;
}

const manifest = readExamplesManifest();
const exampleId = argument('example') || manifest.examples[0].id;
const example = findExample(exampleId, manifest);
if (!example) {
  console.error(`Exemplo "${exampleId}" não encontrado em examples/examples.json`);
  process.exit(1);
}

const { folders, missing } = resolveDependencies({ includeEditor: true });
if (missing.length) {
  console.error(`Bibliotecas ausentes: ${missing.join(', ')}. Execute: npm run setup`);
  process.exit(1);
}

const own = readOwnLibrary();
const version = `${own.majorVersion}.${own.minorVersion}.${own.patchVersion}`;
const outFile = path.resolve(ROOT, argument('out') || `dist/${own.machineName}-${version}.h5p`);

const json = (data) => Buffer.from(JSON.stringify(data, null, 2) + '\n');
const entries = [
  { name: 'h5p.json', data: json(buildH5PJson(example)) },
  {
    name: 'content/content.json',
    data: json(buildContentParams(example, { l10n: manifest.l10n }))
  }
];

const ownFolder = libraryFolderName(own);
for (const file of ownLibraryFiles()) {
  entries.push({ name: `${ownFolder}/${file}`, data: readFileSync(path.join(ROOT, file)) });
}

for (const folder of folders) {
  const dir = path.join(LIBRARIES_DIR, folder);
  for (const file of listPackableFiles(dir)) {
    entries.push({ name: `${folder}/${file}`, data: readFileSync(path.join(dir, file)) });
  }
}

mkdirSync(path.dirname(outFile), { recursive: true });
writeFileSync(outFile, createZip(entries));

console.log(`✓ ${path.relative(ROOT, outFile)} (${entries.length} arquivos)`);
console.log(`  conteúdo: ${example.title}`);
console.log(`  bibliotecas: ${[ownFolder, ...folders].join(', ')}`);
