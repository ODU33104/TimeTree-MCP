import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { webcrypto } from 'node:crypto';
import {
  completeRemoteLogin,
  decryptLoginCode,
  startRemoteLogin,
} from '../.test-dist/onboarding/remote-login.js';
import { loadSession } from '../.test-dist/credentials/session-store.js';

const subtle = webcrypto.subtle;
const b64url = (buf) => Buffer.from(buf).toString('base64url');

/** Mimics the login page: hybrid AES-GCM + RSA-OAEP encryption in the browser. */
async function makeCode(pageHtml, { email = 'someone@example.com', password = 'secret', exp }) {
  const publicKeyBase64 = pageHtml.match(/const PUBLIC_KEY = "([^"]+)"/)[1];
  const publicKey = await subtle.importKey(
    'spki', Buffer.from(publicKeyBase64, 'base64'),
    { name: 'RSA-OAEP', hash: 'SHA-256' }, false, ['encrypt', 'wrapKey']
  );
  const aesKey = await subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt']);
  const iv = webcrypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await subtle.encrypt(
    { name: 'AES-GCM', iv }, aesKey,
    new TextEncoder().encode(JSON.stringify({ email, password, exp }))
  );
  const wrapped = await subtle.wrapKey('raw', aesKey, publicKey, { name: 'RSA-OAEP' });
  return b64url(new TextEncoder().encode(JSON.stringify({
    v: 1, k: b64url(wrapped), iv: b64url(iv), ct: b64url(ciphertext),
  })));
}

function mockTimeTree(originalFetch) {
  return async (url, options = {}) => {
    const target = String(url);
    if (!target.includes('timetreeapp.com')) return originalFetch(url, options);
    if (target.includes('/auth/email/signin')) {
      return new Response('{}', {
        status: 200,
        headers: { 'content-type': 'application/json', 'set-cookie': '_session_id=remote-cookie; Path=/' },
      });
    }
    return new Response('<meta name="csrf-token" content="csrf-4">', {
      status: 200,
      headers: { 'content-type': 'text/html' },
    });
  };
}

async function tempSessionFile() {
  const dir = await mkdtemp(join(tmpdir(), 'timetree-remote-login-'));
  return join(dir, 'session.json');
}

test('remote login: page encrypts, code decrypts, session is saved, key is burned', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = mockTimeTree(originalFetch);
  const sessionFile = await tempSessionFile();
  try {
    const init = await startRemoteLogin({ sessionFile });
    const pageHtml = await readFile(init.pageFile, 'utf8');
    assert.match(pageHtml, /TimeTree ログイン/);
    assert.doesNotMatch(pageHtml, /PRIVATE KEY/);
    assert.equal((await stat(init.pendingFile)).mode & 0o077, 0);

    const code = await makeCode(pageHtml, { exp: Date.parse(init.expiresAt) });
    assert.doesNotMatch(code, /secret|someone/);

    const savedTo = await completeRemoteLogin(code, { sessionFile });
    assert.equal(savedTo, sessionFile);
    assert.equal((await loadSession(sessionFile)).sessionCookie, 'remote-cookie');
    await assert.rejects(stat(init.pendingFile), /ENOENT/);
    await assert.rejects(stat(init.pageFile), /ENOENT/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('remote login rejects an expired code and still burns the key', async () => {
  const sessionFile = await tempSessionFile();
  const init = await startRemoteLogin({ sessionFile });
  const pageHtml = await readFile(init.pageFile, 'utf8');
  const code = await makeCode(pageHtml, { exp: Date.now() - 1000 });
  await assert.rejects(completeRemoteLogin(code, { sessionFile }), /expired/);
  await assert.rejects(stat(init.pendingFile), /ENOENT/);
  assert.equal(await loadSession(sessionFile), null);
});

test('remote login rejects a tampered code', async () => {
  const sessionFile = await tempSessionFile();
  const init = await startRemoteLogin({ sessionFile });
  const pageHtml = await readFile(init.pageFile, 'utf8');
  const code = await makeCode(pageHtml, { exp: Date.parse(init.expiresAt) });
  const tampered = code.slice(0, -4) + (code.endsWith('AAAA') ? 'BBBB' : 'AAAA');
  await assert.rejects(completeRemoteLogin(tampered, { sessionFile }), /Invalid login code|expired/);
});

test('decryptLoginCode round-trips and rejects garbage', async () => {
  const sessionFile = await tempSessionFile();
  const init = await startRemoteLogin({ sessionFile });
  const pending = JSON.parse(await readFile(init.pendingFile, 'utf8'));
  const pageHtml = await readFile(init.pageFile, 'utf8');
  const exp = Date.parse(init.expiresAt);
  const code = await makeCode(pageHtml, { exp });
  assert.deepEqual(decryptLoginCode(code, pending.privateKeyPem), {
    email: 'someone@example.com', password: 'secret', exp,
  });
  assert.throws(() => decryptLoginCode('not-a-code', pending.privateKeyPem), /Invalid login code/);
});

test('remote login page carries the logo, responsive layout, and strict CSP', async () => {
  const { remoteLoginPage } = await import('../.test-dist/onboarding/remote-login.js');
  const html = remoteLoginPage('AAAA', '2026-12-29T06:08:00.000Z');
  assert.match(html, /class="logo"/);
  assert.match(html, /aria-label="TimeTree MCP"/);
  assert.match(html, /@media \(max-width:30rem\)/);
  assert.match(html, /prefers-color-scheme:dark/);
  assert.match(html, /Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'"/);
  assert.doesNotMatch(html, /https?:\/\//);
});
