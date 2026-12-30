import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

const script = new URL('../scripts/setup-muse-connector.mjs', import.meta.url).pathname;

function run(dir, extra = []) {
  return execFileSync('node', [script, '--dir', dir, ...extra], { encoding: 'utf8' });
}

test('setup-muse-connector places registration files and is idempotent', () => {
  const dir = mkdtempSync(join(tmpdir(), 'timetree-muse-'));
  run(dir);
  const yaml = readFileSync(join(dir, 'connector.yaml'), 'utf8');
  assert.match(yaml, /id: "custom\.timetree"/);
  const doc = readFileSync(join(dir, 'CONNECTOR.md'), 'utf8');
  assert.ok(!doc.includes('__REPO_PATH__'), 'repo path placeholder must be replaced');
  assert.match(doc, /TIMETREE_READ_ONLY=true/);
  const second = run(dir);
  assert.match(second, /already in place/);
});

test('setup-muse-connector refuses to overwrite differing files without --force', () => {
  const dir = mkdtempSync(join(tmpdir(), 'timetree-muse-'));
  run(dir);
  writeFileSync(join(dir, 'connector.yaml'), 'id: "custom.other"\n');
  assert.throws(() => run(dir));
  run(dir, ['--force']);
  assert.match(readFileSync(join(dir, 'connector.yaml'), 'utf8'), /custom\.timetree/);
});
