#!/usr/bin/env node
// Downloads the H5P libraries listed in scripts/dependencies.json into .h5p-libraries/.
// Usage: node scripts/fetch-libraries.mjs [--force]
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { LIBRARIES_DIR, ROOT, libraryFolderName, readJson } from './lib.mjs';

const force = process.argv.includes('--force');
const { libraries } = readJson(path.join(ROOT, 'scripts', 'dependencies.json'));
const MARKER = '.source.json';

mkdirSync(LIBRARIES_DIR, { recursive: true });

function listFolders() {
  return existsSync(LIBRARIES_DIR) ? readdirSync(LIBRARIES_DIR) : [];
}

function isUpToDate(dependency) {
  for (const folder of listFolders()) {
    const marker = path.join(LIBRARIES_DIR, folder, MARKER);
    if (existsSync(marker)) {
      const source = JSON.parse(readFileSync(marker, 'utf8'));
      if (source.repository === dependency.repository && source.ref === dependency.ref) {
        return folder;
      }
    }
  }
  return null;
}

async function fetchLibrary(dependency) {
  const current = isUpToDate(dependency);
  if (current && !force) {
    console.log(`✓ ${current} (${dependency.repository}@${dependency.ref.slice(0, 7)}) is already up to date`);
    return;
  }

  const url = `https://codeload.github.com/${dependency.repository}/tar.gz/${dependency.ref}`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to download ${url}: HTTP ${response.status}`);
  }

  const workDir = mkdtempSync(path.join(tmpdir(), 'h5p-lib-'));
  try {
    const archive = path.join(workDir, 'archive.tar.gz');
    const extractDir = path.join(workDir, 'extracted');
    mkdirSync(extractDir);
    writeFileSync(archive, Buffer.from(await response.arrayBuffer()));
    execFileSync('tar', ['-xzf', archive, '-C', extractDir, '--strip-components=1']);

    const library = readJson(path.join(extractDir, 'library.json'));
    const folder = libraryFolderName(library);
    const target = path.join(LIBRARIES_DIR, folder);
    rmSync(target, { recursive: true, force: true });
    writeFileSync(path.join(extractDir, MARKER), JSON.stringify(dependency, null, 2) + '\n');
    renameSync(extractDir, target);
    console.log(`↓ ${folder} ${library.majorVersion}.${library.minorVersion}.${library.patchVersion} (${dependency.repository}@${dependency.ref.slice(0, 7)})`);
  }
  finally {
    rmSync(workDir, { recursive: true, force: true });
  }
}

try {
  for (const dependency of libraries) {
    await fetchLibrary(dependency);
  }
  console.log(`Libraries in ${path.relative(ROOT, LIBRARIES_DIR)}/`);
}
catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
