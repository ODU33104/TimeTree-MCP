/**
 * Sign-in for the remote Worker's OAuth server: a consent page per MCP client, then GitHub,
 * and only the one GitHub account named in ALLOWED_GITHUB_LOGIN is let through.
 *
 * The OAuth helpers come from @cloudflare/workers-oauth-provider through env.OAUTH_PROVIDER.
 * They are passed in rather than imported so tests can run this file under Node.
 */

import { logger } from '../utils/logger.js';
import { boundedRequest, MAX_CONSENT_BODY_BYTES, RequestBodyError } from './request-boundary.js';

const GITHUB_AUTHORIZE_URL = 'https://github.com/login/oauth/authorize';
const GITHUB_TOKEN_URL = 'https://github.com/login/oauth/access_token';
const GITHUB_USER_URL = 'https://api.github.com/user';

/** The parts of the library's OAuthHelpers this handler calls. */
export interface OAuthHelpersLike {
  parseAuthRequest(request: Request): Promise<AuthRequestLike>;
  describeConsent(authRequest: AuthRequestLike): Promise<ConsentDescriptionLike>;
  beginConsent(authRequest: AuthRequestLike): Promise<{ handle: string; headers: Headers }>;
  approveConsent(request: Request, handle: string): Promise<{ request: AuthRequestLike; headers: Headers }>;
  denyConsent(request: Request, handle: string): Promise<{ redirectTo: string; headers: Headers }>;
  beginUpstream(authRequest: AuthRequestLike, options: { data: unknown; headers?: Headers }): Promise<{ state: string; headers: Headers }>;
  finishUpstream<Data>(request: Request): Promise<{ request: AuthRequestLike; data: Data; headers: Headers }>;
  completeAuthorization(options: {
    request: AuthRequestLike;
    userId: string;
    metadata: unknown;
    scope: string[];
    props: unknown;
  }): Promise<{ redirectTo: string }>;
}

export interface AuthRequestLike {
  redirectUri: string;
  state?: string;
  scope: string[];
  [key: string]: unknown;
}

export interface ConsentDescriptionLike {
  clientName: string;
  clientDomain?: string;
  redirectHost: string;
  redirectIsLoopback: boolean;
}

export interface AuthEnv {
  OAUTH_PROVIDER: OAuthHelpersLike;
  GITHUB_CLIENT_ID?: string;
  GITHUB_CLIENT_SECRET?: string;
  /** The one GitHub account allowed to connect: its login, or its numeric user ID. */
  ALLOWED_GITHUB_LOGIN?: string;
}

export interface AuthLibrary {
  AuthorizationError: new (...args: any[]) => Error & { description: string; redirectTo?: string };
  CimdFetchError: new (...args: any[]) => Error;
  authorizationErrorRedirect(request: AuthRequestLike, code: 'access_denied', description?: string): string;
}

/** Props stored in the access token; the MCP handler receives them as ctx.props. */
export interface GrantProps {
  githubLogin: string;
  githubId: number;
}

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

function page(status: number, title: string, body: string, headers = new Headers()): Response {
  headers.set('Content-Type', 'text/html; charset=utf-8');
  headers.set('Cache-Control', 'no-store');
  headers.set('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'");
  headers.set('X-Frame-Options', 'DENY');
  const html = `<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>body{font-family:system-ui,sans-serif;max-width:32rem;margin:3rem auto;padding:0 1rem;line-height:1.6}button{font-size:1rem;padding:.5rem 1.2rem;margin-right:.5rem}.warn{color:#b45309}</style>
<h1>${escapeHtml(title)}</h1>${body}</html>`;
  return new Response(html, { status, headers });
}

function redirect(location: string, headers = new Headers()): Response {
  headers.set('Location', location);
  headers.set('Cache-Control', 'no-store');
  return new Response(null, { status: 302, headers });
}

async function s256(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  let binary = '';
  for (const byte of new Uint8Array(digest)) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function randomVerifier(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function isAllowedGithubUser(allowed: string | undefined, user: { login?: unknown; id?: unknown }): boolean {
  const expected = (allowed ?? '').trim();
  if (!expected) return false;
  if (/^\d+$/.test(expected)) return typeof user.id === 'number' && String(user.id) === expected;
  return typeof user.login === 'string' && user.login.toLowerCase() === expected.toLowerCase();
}

/** Recheck the identity embedded in an already-issued grant against current policy. */
export function isAllowedGrant(allowed: string | undefined, props: unknown): boolean {
  if (!props || typeof props !== 'object') return false;
  const grant = props as Partial<GrantProps>;
  return typeof grant.githubLogin === 'string' && typeof grant.githubId === 'number'
    && Number.isSafeInteger(grant.githubId) && grant.githubId > 0
    && isAllowedGithubUser(allowed, { login: grant.githubLogin, id: grant.githubId });
}

function consentPage(details: ConsentDescriptionLike, handle: string): string {
  const name = escapeHtml(details.clientName);
  const origin = details.clientDomain
    ? `<p>発行元: <strong>${escapeHtml(details.clientDomain)}</strong></p>`
    : '<p>このアプリは自己登録で、名前は確認されていません。</p>';
  const loopback = details.redirectIsLoopback
    ? '<p class="warn"><strong>このパソコン上のアプリにアクセス権を渡します。</strong>自分で接続を始めた場合だけ続けてください。</p>'
    : '';
  return `<p><strong>${name}</strong> に TimeTree カレンダーへのアクセスを許可しますか？</p>
${origin}<p>アクセス権の送り先: <strong>${escapeHtml(details.redirectHost)}</strong></p>${loopback}
<p>許可すると GitHub でサインインします。許可されたアカウント以外は接続できません。</p>
<form method="post" action="/authorize">
<input type="hidden" name="handle" value="${escapeHtml(handle)}">
<button name="decision" value="approve">許可する</button><button name="decision" value="deny">拒否する</button>
</form>`;
}

export function createAuthHandler(lib: AuthLibrary) {
  const handler = {
    async fetch(request: Request, env: AuthEnv): Promise<Response> {
      const url = new URL(request.url);
      try {
        if (url.pathname === '/') {
          return new Response(`TimeTree MCP (unofficial). MCP endpoint: ${url.origin}/mcp\n`, {
            headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
          });
        }
        if (url.pathname === '/authorize' || url.pathname === '/callback') {
          if (!env.GITHUB_CLIENT_ID || !env.GITHUB_CLIENT_SECRET || !(env.ALLOWED_GITHUB_LOGIN ?? '').trim()) {
            return page(500, '設定が足りません', '<p>GITHUB_CLIENT_ID、GITHUB_CLIENT_SECRET、ALLOWED_GITHUB_LOGIN のシークレットを設定してください。</p>');
          }
        }
        if (url.pathname === '/authorize' && request.method === 'GET') {
          const oauth = env.OAUTH_PROVIDER;
          const authRequest = await oauth.parseAuthRequest(request);
          const details = await oauth.describeConsent(authRequest);
          const consent = await oauth.beginConsent(authRequest);
          return page(200, 'TimeTree MCP への接続', consentPage(details, consent.handle), consent.headers);
        }
        if (url.pathname === '/authorize' && request.method === 'POST') {
          const oauth = env.OAUTH_PROVIDER;
          try {
            request = await boundedRequest(request, MAX_CONSENT_BODY_BYTES);
          } catch (error) {
            if (error instanceof RequestBodyError) return page(error.status, 'Invalid request', '<p>Request body rejected.</p>');
            throw error;
          }
          const form = await request.formData();
          const handle = String(form.get('handle') ?? '');
          if (form.get('decision') !== 'approve') {
            const denied = await oauth.denyConsent(request, handle);
            return redirect(denied.redirectTo, denied.headers);
          }
          const approved = await oauth.approveConsent(request, handle);
          const verifier = randomVerifier();
          const upstream = await oauth.beginUpstream(approved.request, { data: { verifier }, headers: approved.headers });
          const github = new URL(GITHUB_AUTHORIZE_URL);
          github.searchParams.set('client_id', env.GITHUB_CLIENT_ID!);
          github.searchParams.set('redirect_uri', `${url.origin}/callback`);
          github.searchParams.set('scope', 'read:user');
          github.searchParams.set('state', upstream.state);
          github.searchParams.set('code_challenge', await s256(verifier));
          github.searchParams.set('code_challenge_method', 'S256');
          github.searchParams.set('allow_signup', 'false');
          return redirect(github.href, upstream.headers);
        }
        if (url.pathname === '/callback' && request.method === 'GET') {
          return await callback(request, env, url);
        }
        return new Response('Not found', { status: 404 });
      } catch (error) {
        if (error instanceof lib.AuthorizationError) {
          if (error.redirectTo) return redirect(error.redirectTo);
          return page(400, '接続できませんでした', `<p>${escapeHtml(error.description)}</p><p>Claude からもう一度接続してください。</p>`);
        }
        if (error instanceof lib.CimdFetchError) {
          return page(400, '接続できませんでした', '<p>このアプリを確認できませんでした。</p>');
        }
        throw error;
      }
    },
  };
  return handler;

  async function callback(request: Request, env: AuthEnv, url: URL): Promise<Response> {
    const oauth = env.OAUTH_PROVIDER;
    const resumed = await oauth.finishUpstream<{ verifier: string }>(request);
    const code = url.searchParams.get('code');
    if (url.searchParams.get('error') || !code) {
      return redirect(lib.authorizationErrorRedirect(resumed.request, 'access_denied'), resumed.headers);
    }

    const tokenResponse = await fetch(GITHUB_TOKEN_URL, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: env.GITHUB_CLIENT_ID!,
        client_secret: env.GITHUB_CLIENT_SECRET!,
        code,
        redirect_uri: `${url.origin}/callback`,
        code_verifier: resumed.data.verifier,
      }),
      redirect: 'manual',
    });
    const token = (await tokenResponse.json().catch(() => ({}))) as { access_token?: unknown };
    if (!tokenResponse.ok || typeof token.access_token !== 'string') {
      logger.warn('GitHub code exchange failed', { status: tokenResponse.status });
      return page(502, 'GitHub でサインインできませんでした', '<p>Claude からもう一度接続してください。</p>', resumed.headers);
    }

    const userResponse = await fetch(GITHUB_USER_URL, {
      headers: {
        Authorization: `Bearer ${token.access_token}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'timetree-mcp-remote',
      },
      redirect: 'manual',
    });
    const user = (await userResponse.json().catch(() => ({}))) as { login?: unknown; id?: unknown };
    if (!userResponse.ok || typeof user.id !== 'number' || typeof user.login !== 'string') {
      logger.warn('GitHub user lookup failed', { status: userResponse.status });
      return page(502, 'GitHub でサインインできませんでした', '<p>Claude からもう一度接続してください。</p>', resumed.headers);
    }

    if (!isAllowedGithubUser(env.ALLOWED_GITHUB_LOGIN, user)) {
      logger.warn('GitHub account not allowed');
      return page(403, 'このアカウントは使えません', '<p>この TimeTree MCP に接続できるのは、設定された GitHub アカウントだけです。</p>', resumed.headers);
    }

    const props: GrantProps = { githubLogin: user.login, githubId: user.id };
    const { redirectTo } = await oauth.completeAuthorization({
      request: resumed.request,
      userId: String(user.id),
      metadata: { githubLogin: user.login },
      scope: resumed.request.scope,
      props,
    });
    return redirect(redirectTo, resumed.headers);
  }
}
