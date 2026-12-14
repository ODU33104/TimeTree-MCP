// The remote Worker's MCP endpoint and GitHub sign-in, run under Node with fake KV, a fake
// OAuth library and stubbed fetch. Fictional credentials only; no network is used.
import test from 'node:test';
import assert from 'node:assert/strict';
import { handleMcpRequest, SESSION_KEY } from '../.test-dist/remote/mcp-handler.js';
import { registerRemoteTools } from '../.test-dist/remote/tools.js';
import { createAuthHandler, isAllowedGithubUser, isAllowedGrant } from '../.test-dist/remote/github-auth.js';
import { registerTools } from '../.test-dist/tools/index.js';
import { isToolAllowed } from '../.test-dist/utils/tool-access.js';

const FAKE_EMAIL = 'fake-user@example.com';
const FAKE_PASSWORD = 'fake-password-123';

function fakeKv(initial = {}) {
  const store = new Map(Object.entries(initial));
  return {
    store,
    puts: [],
    async get(key) { return store.get(key) ?? null; },
    async put(key, value, options) { this.puts.push({ key, value, options }); store.set(key, value); },
    async delete(key) { store.delete(key); },
  };
}

/** Stub TimeTree: sign-in sets a session cookie, the home page has a CSRF token, one calendar. */
function stubTimeTree(t, { rejectCookie } = {}) {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, options = {}) => {
    const href = String(url);
    calls.push({ href, method: options.method ?? 'GET', cookie: options.headers?.Cookie, redirect: options.redirect });
    if (href.endsWith('/api/v1/auth/email/signin')) {
      const body = JSON.parse(options.body);
      assert.equal(body.uid, FAKE_EMAIL);
      return new Response('{}', { headers: { 'set-cookie': '_session_id=fresh-session; path=/', 'content-type': 'application/json' } });
    }
    if (href === 'https://timetreeapp.com/') {
      return new Response('<meta name="csrf-token" content="fresh-csrf">', { headers: { 'content-type': 'text/html' } });
    }
    if (href.startsWith('https://timetreeapp.com/api/v1/calendars')) {
      if (rejectCookie && options.headers?.Cookie === `_session_id=${rejectCookie}`) {
        return new Response('{"error":{"code":1}}', { status: 401, headers: { 'content-type': 'application/json' } });
      }
      return new Response(JSON.stringify({ calendars: [{ id: 1, name: 'cal', deactivated_at: null }], chunk: false, since: 0 }), {
        headers: { 'content-type': 'application/json' },
      });
    }
    return new Response('not found', { status: 404 });
  });
  return calls;
}

function mcpRequest(method, params = {}, headers = {}) {
  const body = JSON.stringify({ jsonrpc: '2.0', id: 1, method, params });
  return new Request('https://timetree-mcp.example.workers.dev/mcp', {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...headers },
    body,
  });
}

const baseEnv = (kv, extra = {}) => ({ OAUTH_KV: kv, TIMETREE_EMAIL: FAKE_EMAIL, TIMETREE_PASSWORD: FAKE_PASSWORD, ...extra });

test('remote tools are the stdio tools minus the local-only ones', () => {
  const client = {};
  const remote = registerRemoteTools(client).map((tool) => tool.name);
  const stdio = registerTools(client).map((tool) => tool.name);
  const localOnly = stdio.filter((name) => !remote.includes(name)).sort();
  assert.deepEqual(localOnly, [
    'check_connection', 'connect_google_calendar', 'disconnect_google_calendar', 'export_calendar_bridge_ics',
    'get_google_calendar_events', 'google_connection_status', 'list_google_calendars',
    'preview_calendar_bridge', 'preview_google_calendar_bridge',
  ]);
  assert.ok(remote.every((name) => stdio.includes(name)));
});

test('tools/list is read-only by default and lists writes only when allowed', async (t) => {
  stubTimeTree(t);
  const list = async (env) => (await (await handleMcpRequest(mcpRequest('tools/list'), env)).json()).result.tools.map((tool) => tool.name);
  const readOnly = await list(baseEnv(fakeKv()));
  assert.ok(readOnly.includes('list_calendars'));
  assert.ok(!readOnly.includes('create_event'));
  assert.ok(readOnly.every((name) => isToolAllowed(name, true)));
  const writable = await list(baseEnv(fakeKv(), { TIMETREE_ALLOW_WRITES: 'true' }));
  assert.ok(writable.includes('create_event'));
  assert.equal(writable.length, registerRemoteTools({}).length);
});

test('a write tool call is refused in read-only mode without calling TimeTree', async (t) => {
  const calls = stubTimeTree(t);
  const response = await handleMcpRequest(mcpRequest('tools/call', { name: 'delete_event', arguments: { calendar_id: '1', event_id: 'x' } }), baseEnv(fakeKv()));
  const body = await response.json();
  assert.equal(body.result.isError, true);
  assert.match(body.result.content[0].text, /read-only/);
  assert.equal(calls.length, 0);
});

test('list_calendars signs in once, saves the session, and reuses it on the next request', async (t) => {
  const calls = stubTimeTree(t);
  const kv = fakeKv();
  const call = () => handleMcpRequest(mcpRequest('tools/call', { name: 'list_calendars', arguments: {} }), baseEnv(kv));

  const first = await (await call()).json();
  assert.equal(first.result.isError, undefined, JSON.stringify(first));
  assert.equal(calls.filter((c) => c.href.endsWith('/signin')).length, 1);
  assert.deepEqual(JSON.parse(kv.store.get(SESSION_KEY)), { cookie: 'fresh-session', csrfToken: 'fresh-csrf' });
  assert.ok(kv.puts[0].options.expirationTtl > 0);
  assert.ok(calls.every((c) => c.redirect === undefined || c.redirect === 'manual'));

  await call();
  assert.equal(calls.filter((c) => c.href.endsWith('/signin')).length, 1, 'second request must reuse the saved session');
  assert.equal(kv.puts.length, 1, 'an unchanged session is not written again');
  assert.equal(JSON.stringify(first).includes(FAKE_PASSWORD), false);
});

test('a stale saved session is replaced after one sign-in', async (t) => {
  const calls = stubTimeTree(t, { rejectCookie: 'stale' });
  const kv = fakeKv({ [SESSION_KEY]: JSON.stringify({ cookie: 'stale', csrfToken: 'old' }) });
  const body = await (await handleMcpRequest(mcpRequest('tools/call', { name: 'list_calendars', arguments: {} }), baseEnv(kv))).json();
  assert.equal(body.result.isError, undefined, JSON.stringify(body));
  assert.equal(calls.filter((c) => c.href.endsWith('/signin')).length, 1);
  assert.equal(JSON.parse(kv.store.get(SESSION_KEY)).cookie, 'fresh-session');
});

test('browser origins outside the allowlist, oversized bodies and missing secrets are refused', async (t) => {
  stubTimeTree(t);
  const kv = fakeKv();
  assert.equal((await handleMcpRequest(mcpRequest('tools/list', {}, { origin: 'https://evil.example' }), baseEnv(kv))).status, 403);
  assert.equal((await handleMcpRequest(mcpRequest('tools/list', {}, { origin: 'https://claude.ai' }), baseEnv(kv))).status, 200);
  assert.equal((await handleMcpRequest(mcpRequest('tools/list', {}, { origin: 'https://chatgpt.com' }), baseEnv(kv))).status, 200);
  assert.equal((await handleMcpRequest(mcpRequest('tools/list', {}, { origin: 'https://chatgpt.com.evil.example' }), baseEnv(kv))).status, 403);
  assert.equal((await handleMcpRequest(mcpRequest('tools/list', {}, { 'content-length': String(2 * 1024 * 1024) }), baseEnv(kv))).status, 413);
  const missing = await handleMcpRequest(mcpRequest('tools/list'), { OAUTH_KV: kv });
  assert.equal(missing.status, 500);
  assert.doesNotMatch(await missing.text(), /fake/);
});

test('isAllowedGithubUser matches one login (any case) or one numeric ID, and nothing when unset', () => {
  assert.equal(isAllowedGithubUser('ODU33104', { login: 'odu33104', id: 5 }), true);
  assert.equal(isAllowedGithubUser('ODU33104', { login: 'someone-else', id: 5 }), false);
  assert.equal(isAllowedGithubUser('12345', { login: 'x', id: 12345 }), true);
  assert.equal(isAllowedGithubUser('12345', { login: '12345', id: 6 }), false);
  assert.equal(isAllowedGithubUser('', { login: '', id: 0 }), false);
  assert.equal(isAllowedGithubUser(undefined, { login: 'a', id: 1 }), false);
});

class FakeAuthorizationError extends Error {}
class FakeCimdFetchError extends Error {}

function fakeOAuth() {
  const completed = [];
  const original = { redirectUri: 'https://claude.ai/api/mcp/auth_callback', state: 'st', scope: [] };
  return {
    completed,
    helpers: {
      finishUpstream: async () => ({ request: original, data: { verifier: 'verifier-1' }, headers: new Headers() }),
      completeAuthorization: async (options) => { completed.push(options); return { redirectTo: 'https://claude.ai/api/mcp/auth_callback?code=abc&state=st' }; },
    },
  };
}

const lib = {
  AuthorizationError: FakeAuthorizationError,
  CimdFetchError: FakeCimdFetchError,
  authorizationErrorRedirect: (request, code) => `${request.redirectUri}?error=${code}&state=${request.state}`,
};

function stubGithub(t, user) {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, options = {}) => {
    calls.push({ url: String(url), options });
    if (String(url) === 'https://github.com/login/oauth/access_token') {
      return Response.json({ access_token: 'gho_fake', token_type: 'bearer' });
    }
    if (String(url) === 'https://api.github.com/user') return Response.json(user);
    return new Response('no', { status: 404 });
  });
  return calls;
}

const authEnv = (helpers) => ({
  OAUTH_PROVIDER: helpers,
  GITHUB_CLIENT_ID: 'client-id',
  GITHUB_CLIENT_SECRET: 'client-secret',
  ALLOWED_GITHUB_LOGIN: 'ODU33104',
});

test('the GitHub callback completes authorization only for the allowed account', async (t) => {
  const handler = createAuthHandler(lib);
  const callbackUrl = 'https://timetree-mcp.example.workers.dev/callback?code=c1&state=s1';

  const ok = fakeOAuth();
  const githubCalls = stubGithub(t, { login: 'odu33104', id: 42 });
  const allowed = await handler.fetch(new Request(callbackUrl), authEnv(ok.helpers));
  assert.equal(allowed.status, 302);
  assert.match(allowed.headers.get('location'), /code=abc/);
  assert.equal(ok.completed.length, 1);
  assert.equal(ok.completed[0].userId, '42');
  assert.deepEqual(ok.completed[0].props, { githubLogin: 'odu33104', githubId: 42 });
  const exchange = new URLSearchParams(githubCalls[0].options.body);
  assert.equal(exchange.get('code_verifier'), 'verifier-1');
  assert.equal(exchange.get('redirect_uri'), 'https://timetree-mcp.example.workers.dev/callback');

  t.mock.restoreAll();
  const other = fakeOAuth();
  stubGithub(t, { login: 'intruder', id: 7 });
  const refused = await handler.fetch(new Request(callbackUrl), authEnv(other.helpers));
  assert.equal(refused.status, 403);
  assert.equal(other.completed.length, 0);
});

test('a GitHub error at the callback goes back to the client as access_denied', async () => {
  const handler = createAuthHandler(lib);
  const oauth = fakeOAuth();
  const response = await handler.fetch(new Request('https://w.example/callback?error=access_denied&state=s1'), authEnv(oauth.helpers));
  assert.equal(response.status, 302);
  assert.equal(response.headers.get('location'), 'https://claude.ai/api/mcp/auth_callback?error=access_denied&state=st');
  assert.equal(oauth.completed.length, 0);
});

test('sign-in pages refuse to run without the GitHub secrets', async () => {
  const handler = createAuthHandler(lib);
  const response = await handler.fetch(new Request('https://w.example/authorize'), { OAUTH_PROVIDER: {} });
  assert.equal(response.status, 500);
  assert.equal(response.headers.get('x-frame-options'), 'DENY');
});

test('actual body size is enforced without Content-Length and mismatches fail closed', async (t) => {
  const calls = stubTimeTree(t);
  const kv = fakeKv();
  const oversized = new Request('https://timetree-mcp.example.workers.dev/mcp', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: new ReadableStream({ start(c) { c.enqueue(new Uint8Array(1024 * 1024 + 1)); c.close(); } }),
    duplex: 'half',
  });
  assert.equal(oversized.headers.get('content-length'), null);
  assert.equal((await handleMcpRequest(oversized, baseEnv(kv))).status, 413);
  assert.equal((await handleMcpRequest(mcpRequest('tools/list', {}, { 'content-length': '1' }), baseEnv(kv))).status, 400);
  assert.equal(calls.length, 0);
  assert.equal(kv.puts.length, 0);
  const ok = await handleMcpRequest(mcpRequest('tools/list'), baseEnv(kv));
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get('cache-control'), 'no-store');
});

test('previously issued grants must still match current allowed identity', () => {
  const grant = { githubLogin: 'example-owner', githubId: 123 };
  assert.equal(isAllowedGrant('123', grant), true);
  assert.equal(isAllowedGrant('EXAMPLE-OWNER', grant), true);
  assert.equal(isAllowedGrant('other', grant), false);
  assert.equal(isAllowedGrant(undefined, grant), false);
  assert.equal(isAllowedGrant('example-owner', undefined), false);
  assert.equal(isAllowedGrant('example-owner', { githubLogin: 'example-owner' }), false);
});

test('denying consent preserves the redirect and never completes authorization', async () => {
  const handler = createAuthHandler(lib);
  const oauth = fakeOAuth();
  oauth.helpers.denyConsent = async () => ({
    redirectTo: 'https://client.example/callback?error=access_denied',
    headers: new Headers(),
  });
  const request = new Request('https://w.example/authorize', {
    method: 'POST', body: new URLSearchParams({ handle: 'test', decision: 'deny' }),
  });
  const response = await handler.fetch(request, authEnv(oauth.helpers));
  assert.equal(response.status, 302);
  assert.equal(response.headers.get('location'), 'https://client.example/callback?error=access_denied');
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(oauth.completed.length, 0);
});
