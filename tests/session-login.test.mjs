import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, stat, writeFile, chmod } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadSession, storeSession, clearSession } from '../.test-dist/credentials/session-store.js';
import { TimeTreeAuthManager } from '../.test-dist/client/auth.js';

async function tempSessionPath() {
  const dir = await mkdtemp(join(tmpdir(), 'timetree-session-'));
  return join(dir, 'nested', 'session.json');
}

test('storeSession writes a mode-600 file that loadSession reads back', async () => {
  const path = await tempSessionPath();
  await storeSession('cookie-value', path);
  assert.equal((await stat(path)).mode & 0o777, 0o600);
  const saved = await loadSession(path);
  assert.equal(saved.sessionCookie, 'cookie-value');
  assert.ok(saved.updatedAt);
  const raw = await readFile(path, 'utf8');
  assert.ok(!raw.includes('password'));
});

test('loadSession returns null when no session file exists', async () => {
  const path = await tempSessionPath();
  assert.equal(await loadSession(path), null);
});

test('loadSession rejects a world-readable session file', async () => {
  const path = await tempSessionPath();
  await storeSession('cookie-value', path);
  await chmod(path, 0o644);
  await assert.rejects(() => loadSession(path), /Unsafe session file permissions/);
});

test('clearSession removes the file and tolerates a missing one', async () => {
  const path = await tempSessionPath();
  await storeSession('cookie-value', path);
  await clearSession(path);
  assert.equal(await loadSession(path), null);
  await clearSession(path);
});

test('authenticate reuses a saved session without a password', async () => {
  const calls = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, options = {}) => {
    calls.push({ url: String(url), cookie: options.headers?.Cookie });
    if (String(url).endsWith('/api/v1/user')) {
      return new Response(JSON.stringify({ user: { id: 1 } }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }
    return new Response('<meta name="csrf-token" content="csrf-1">', {
      status: 200,
      headers: { 'content-type': 'text/html' },
    });
  };
  try {
    const auth = new TimeTreeAuthManager({ sessionCookie: 'saved-cookie' });
    await auth.authenticate();
    assert.equal(auth.isAuthenticated(), true);
    assert.equal(auth.getSessionCookie(), 'saved-cookie');
    assert.equal(auth.getCsrfToken(), 'csrf-1');
    assert.ok(calls.every((call) => call.cookie === '_session_id=saved-cookie'));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('an expired saved session fails with re-login guidance', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response(JSON.stringify({ error: { code: 1 } }), {
      status: 401,
      headers: { 'content-type': 'application/json' },
    });
  try {
    const auth = new TimeTreeAuthManager({ sessionCookie: 'stale-cookie' });
    await assert.rejects(() => auth.authenticate(), /session has expired.*login/);
    assert.equal(auth.isAuthenticated(), false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('password sign-in persists the session only when opted in', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if (String(url).includes('/auth/email/signin')) {
      return new Response('{}', {
        status: 200,
        headers: { 'content-type': 'application/json', 'set-cookie': '_session_id=fresh-cookie; Path=/' },
      });
    }
    return new Response('<meta name="csrf-token" content="csrf-2">', {
      status: 200,
      headers: { 'content-type': 'text/html' },
    });
  };
  try {
    const persisted = [];
    const auth = new TimeTreeAuthManager({
      email: 'someone@example.com',
      password: 'secret',
      onSessionCookie: async (cookie) => persisted.push(cookie),
    });
    await auth.authenticate();
    assert.deepEqual(persisted, ['fresh-cookie']);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
