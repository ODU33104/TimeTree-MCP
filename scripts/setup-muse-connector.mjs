#!/usr/bin/env node
// Place the Muse custom-connector registration files (connector.yaml +
// CONNECTOR.md) so Muse can discover this server via connector search.
// Without these files, scheduled checks cannot find the connector and fail
// silently. Idempotent: identical files are left alone; differing existing
// files are not overwritten unless --force is given.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const force = args.includes('--force');
const dirIndex = args.indexOf('--dir');
const targetDir = resolve(
  dirIndex >= 0 && args[dirIndex + 1]
    ? args[dirIndex + 1].replace(/^~(?=\/|$)/, homedir())
    : join(homedir(), 'workspace', 'custom-connectors', 'custom.timetree'),
);

const files = ['connector.yaml', 'CONNECTOR.md'];
mkdirSync(targetDir, { recursive: true });

let changed = 0;
for (const name of files) {
  const template = readFileSync(join(repoRoot, 'templates', 'muse', name), 'utf8');
  const content = template.replaceAll('__REPO_PATH__', repoRoot);
  const dest = join(targetDir, name);
  if (existsSync(dest)) {
    const current = readFileSync(dest, 'utf8');
    if (current === content) {
      console.log(`unchanged: ${dest}`);
      continue;
    }
    if (!force) {
      console.error(
        `exists and differs: ${dest}\n` +
          'Refusing to overwrite. Re-run with --force to replace it with the template.',
      );
      process.exitCode = 1;
      continue;
    }
  }
  writeFileSync(dest, content);
  changed += 1;
  console.log(`written: ${dest}`);
}

if (!process.exitCode) {
  console.log(
    changed === 0
      ? 'Muse connector registration already in place.'
      : 'Muse connector registration placed. Verify with muse.connector_search ("TimeTree").',
  );
}
