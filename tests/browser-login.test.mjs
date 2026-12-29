import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startBrowserLogin } from '../.test-dist/onboarding/browser-login.js';
import { loadSession } from '../.test-dist/credentials/session-store.js';

/** Mock only TimeTree traffic; loopback requests go through the real fetch. */
function mockTimeTree(originalFetch, { signinOk = true } = {}) {
  return async (url, options = {}) => {
    const target = String(url);
    if (!target.includes('timetreeapp.com')) return originalFetch(url, options);
    if (target.includes('/auth/email/signin')) {
      if (!signinOk) {
        return new Response('{}', { status: 401, headers: { 'content-type': 'application/json' } });
      }
      return new Response('{}', {
        status: 200,
        headers: { 'content-type': 'application/json', 'set-cookie': '_session_id=browser-cookie; Path=/' },
      });
    }
    return new Response('<meta name="csrf-token" content="csrf-3">', {
      status: 200,
      headers: { 'content-type': 'text/html' },
    });
  };
}

async function tempSessionFile() {
  const dir = await mkdtemp(join(tmpdir(), 'timetree-browser-login-'));
  return join(dir, 'session.json');
}

test('browser login serves a form, signs in, and saves only the session', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = mockTimeTree(originalFetch);
  const sessionFile = await tempSessionFile();
  const handle = await startBrowserLogin({ sessionFile });
  try {
    const form = await originalFetch(handle.url);
    assert.equal(form.status, 200);
    assert.match(await form.text(), /TimeTree ログイン/);

    const token = new URL(handle.url).searchParams.get('token');
    const origin = new URL(handle.url).origin;
    const submitted = await originalFetch(`${origin}/login?token=${token}`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ email: 'someone@example.com', password: 'secret' }),
    });
    assert.equal(submitted.status, 200);
    assert.match(await submitted.text(), /ログイン完了/);

    assert.equal(await handle.done, sessionFile);
    const saved = await loadSession(sessionFile);
    assert.equal(saved.sessionCookie, 'browser-cookie');
  } finally {
    handle.close();
    globalThis.fetch = originalFetch;
  }
});

test('browser login rejects requests without the one-time token', async () => {
  const handle = await startBrowserLogin({ sessionFile: await tempSessionFile() });
  try {
    const origin = new URL(handle.url).origin;
    const response = await fetch(`${origin}/`);
    assert.equal(response.status, 403);
  } finally {
    handle.close();
  }
});

test('a failed sign-in re-renders the form and saves nothing', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = mockTimeTree(originalFetch, { signinOk: false });
  const sessionFile = await tempSessionFile();
  const handle = await startBrowserLogin({ sessionFile });
  try {
    const token = new URL(handle.url).searchParams.get('token');
    const origin = new URL(handle.url).origin;
    const submitted = await originalFetch(`${origin}/login?token=${token}`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ email: 'someone@example.com', password: 'wrong' }),
    });
    assert.equal(submitted.status, 401);
    assert.match(await submitted.text(), /ログインできませんでした/);
    assert.equal(await loadSession(sessionFile), null);
  } finally {
    handle.close();
    globalThis.fetch = originalFetch;
  }
});
