/**
 * Cloudflare Worker entry: a remote MCP server for one person's TimeTree account, for
 * clients such as Claude's custom connectors. Deploy with `npm run deploy:worker`;
 * setup is in docs/remote-deployment.md.
 *
 * - /mcp: Streamable HTTP MCP, behind OAuth 2.1 (src/remote/mcp-handler.ts).
 * - /authorize, /callback: consent page, then GitHub sign-in limited to ALLOWED_GITHUB_LOGIN.
 * - /token, /register and the .well-known metadata: served by the OAuth library.
 */

import {
  OAuthProvider,
  AuthorizationError,
  CimdFetchError,
  authorizationErrorRedirect,
} from '@cloudflare/workers-oauth-provider';
import { handleMcpRequest, type McpEnv } from './mcp-handler.js';
import { createAuthHandler, isAllowedGrant, type AuthEnv } from './github-auth.js';
import { noStore } from './request-boundary.js';
import type { WaitUntilContext } from './types.js';

type Env = McpEnv & Omit<AuthEnv, 'OAUTH_PROVIDER'>;

const authHandler = createAuthHandler({ AuthorizationError, CimdFetchError, authorizationErrorRedirect } as any);

const apiHandler = {
  fetch(request: Request, env: Env, ctx: WaitUntilContext) {
    if (!isAllowedGrant(env.ALLOWED_GITHUB_LOGIN, ctx.props)) {
      return new Response('Access denied', { status: 403, headers: { 'Cache-Control': 'no-store' } });
    }
    return handleMcpRequest(request, env, ctx);
  },
};

/**
 * The OAuth resource must name the Worker's own HTTPS URL, which is only known from the
 * request (workers.dev subdomain or a custom domain), so one provider is built per origin.
 */
const providers = new Map<string, OAuthProvider<any>>();

function providerFor(origin: string): OAuthProvider<any> {
  let provider = providers.get(origin);
  if (!provider) {
    provider = new OAuthProvider<any>({
      apiRoute: '/mcp',
      apiHandler: apiHandler as any,
      defaultHandler: authHandler as any,
      authorizeEndpoint: '/authorize',
      tokenEndpoint: '/token',
      clientRegistrationEndpoint: '/register',
      clientIdMetadataDocumentEnabled: true,
      resourceMetadata: {
        resource: `${origin}/mcp`,
        authorization_servers: [origin],
      },
    } as any);
    providers.set(origin, provider);
  }
  return provider;
}

export default {
  fetch(request: Request, env: Env, ctx: WaitUntilContext): Promise<Response> {
    const url = new URL(request.url);
    if (url.protocol !== 'https:' && url.hostname !== 'localhost' && url.hostname !== '127.0.0.1') {
      return Promise.resolve(new Response('HTTPS required', { status: 400 }));
    }
    return providerFor(url.origin).fetch(request, env as any, ctx as any).then(noStore);
  },
};
