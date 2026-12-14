/**
 * The remote Worker's MCP endpoint, after OAuth has accepted the request.
 *
 * Stateless Streamable HTTP: every request gets its own server and transport, and the
 * TimeTree session cookie and CSRF token are kept in KV between requests so a tool call
 * does not sign in to TimeTree each time. Kept free of Cloudflare-only imports so tests
 * can run it under Node.
 */

import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { TimeTreeAuthManager, type PersistedSession } from '../client/auth.js';
import { TimeTreeAPIClient } from '../client/api.js';
import { createServer } from '../server.js';
import { isToolAllowed } from '../utils/tool-access.js';
import { logger } from '../utils/logger.js';
import { registerRemoteTools } from './tools.js';
import type { KVNamespaceLike, WaitUntilContext } from './types.js';
import { boundedRequest, MAX_MCP_BODY_BYTES, RequestBodyError, noStore } from './request-boundary.js';

export const SESSION_KEY = 'timetree:session';
/** TimeTree keeps a web session for longer; a stale one only costs a sign-in. */
const SESSION_TTL_SECONDS = 6 * 60 * 60;
const DEFAULT_ALLOWED_ORIGINS = ['https://claude.ai', 'https://chatgpt.com'];

export interface McpEnv {
  OAUTH_KV: KVNamespaceLike;
  TIMETREE_EMAIL?: string;
  TIMETREE_PASSWORD?: string;
  /** "true" lists and runs the write tools. Anything else: read-only. */
  TIMETREE_ALLOW_WRITES?: string;
  /** Comma-separated HTTPS origins allowed to call from a browser. Default: https://claude.ai, https://chatgpt.com */
  ALLOWED_ORIGINS?: string;
}

function json(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers },
  });
}

function jsonRpcError(status: number, message: string): Response {
  return json(status, { jsonrpc: '2.0', error: { code: -32000, message }, id: null });
}

export function allowedOrigins(env: McpEnv): Set<string> {
  const configured = (env.ALLOWED_ORIGINS ?? '').split(',').map((value) => value.trim()).filter(Boolean);
  return new Set(configured.length > 0 ? configured : DEFAULT_ALLOWED_ORIGINS);
}

export function writesAllowed(env: McpEnv): boolean {
  return env.TIMETREE_ALLOW_WRITES === 'true';
}

async function loadSession(kv: KVNamespaceLike): Promise<PersistedSession | undefined> {
  try {
    const raw = await kv.get(SESSION_KEY);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as PersistedSession;
    return typeof parsed?.cookie === 'string' ? parsed : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Handle one MCP request. OAuth has already authenticated the caller; this applies the
 * remaining boundary (browser origin, body size, read-only) and runs the tools.
 */
export async function handleMcpRequest(request: Request, env: McpEnv, ctx?: WaitUntilContext): Promise<Response> {
  const origin = request.headers.get('Origin');
  if (origin !== null && !allowedOrigins(env).has(origin)) {
    return jsonRpcError(403, 'Origin not allowed');
  }

  try {
    request = await boundedRequest(request, MAX_MCP_BODY_BYTES);
  } catch (error) {
    if (error instanceof RequestBodyError) return jsonRpcError(error.status, error.message);
    throw error;
  }

  if (!env.TIMETREE_EMAIL || !env.TIMETREE_PASSWORD) {
    logger.error('TIMETREE_EMAIL or TIMETREE_PASSWORD secret is not set');
    return jsonRpcError(500, 'Server is not configured: set the TIMETREE_EMAIL and TIMETREE_PASSWORD secrets.');
  }

  const authManager = new TimeTreeAuthManager({ email: env.TIMETREE_EMAIL, password: env.TIMETREE_PASSWORD });
  const saved = await loadSession(env.OAUTH_KV);
  if (saved) authManager.restoreSession(saved);

  const apiClient = new TimeTreeAPIClient(authManager);
  const readOnly = !writesAllowed(env);
  const server = createServer({
    tools: registerRemoteTools(apiClient),
    isAllowed: (name) => isToolAllowed(name, readOnly),
    refusedMessage: 'Tool unavailable: this server is read-only. Set TIMETREE_ALLOW_WRITES=true to allow changes.',
  });
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  await server.connect(transport);

  try {
    const response = await transport.handleRequest(request);
    const current = authManager.exportSession();
    if (current && (current.cookie !== saved?.cookie || current.csrfToken !== saved?.csrfToken)) {
      const write = env.OAUTH_KV.put(SESSION_KEY, JSON.stringify(current), { expirationTtl: SESSION_TTL_SECONDS })
        .catch(() => logger.warn('Could not save the TimeTree session'));
      if (ctx) ctx.waitUntil(write); else await write;
    }
    return noStore(response);
  } finally {
    void server.close().catch(() => undefined);
  }
}
