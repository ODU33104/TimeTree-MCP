# Remote MCP server on Cloudflare Workers

This is an **unofficial TimeTree fork**, not affiliated with TimeTree, Inc. Retain upstream MIT attribution.

The Worker in `src/remote/worker.ts` serves the TimeTree tools over MCP Streamable HTTP, so Claude on the web and on phones can use them as a custom connector. It is for **one person**: one TimeTree account, and one GitHub account allowed to sign in.

## How it works

- `/mcp` is the MCP endpoint (stateless, JSON responses). Every request needs an OAuth access token.
- The Worker is its own OAuth server (`@cloudflare/workers-oauth-provider`). Clients register themselves (dynamic client registration or a client ID metadata document) and sign in through `/authorize`.
- `/authorize` shows a consent page, then sends you to GitHub. `/callback` checks that the GitHub account is the one in `ALLOWED_GITHUB_LOGIN`. Anyone else gets a 403 and no token.
- The Worker signs in to TimeTree with `TIMETREE_EMAIL` and `TIMETREE_PASSWORD` from Worker secrets. The session cookie is cached in KV for 6 hours, and the client signs in again when TimeTree rejects it.
- Read-only by default. Write tools are listed and callable only when `TIMETREE_ALLOW_WRITES` is `"true"`.
- Not served remotely: `check_connection`, the Calendar Bridge preview and ICS tools, and the Google Calendar tools. They need a local process or files.
- Browser requests from origins other than `ALLOWED_ORIGINS` (default `https://claude.ai`, `https://chatgpt.com`; ChatGPT end-to-end compatibility is not yet verified) are refused, and so are bodies over 1 MiB.

## Deploy

You need Node.js 22+, a Cloudflare account (the free plan is enough) and a GitHub account.

1. Get the code and sign in to Cloudflare:

   ```sh
   git clone https://github.com/ODU33104/TimeTree-MCP.git
   cd TimeTree-MCP
   git switch feat/remote-worker  # until the remote implementation is merged into main
   npm ci
   npx wrangler@4 login
   ```

2. Deploy once to get your URL. Wrangler creates the KV namespace for `OAUTH_KV` and prints `https://timetree-mcp.<your-subdomain>.workers.dev`:

   ```sh
   npm run deploy:worker
   ```

3. Create a GitHub OAuth App at <https://github.com/settings/applications/new>:
   - Homepage URL: `https://timetree-mcp.<your-subdomain>.workers.dev`
   - Authorization callback URL: `https://timetree-mcp.<your-subdomain>.workers.dev/callback`
   - Then generate a client secret.

4. Set the runtime secrets directly in the Cloudflare dashboard (Workers & Pages → your Worker → Settings → Variables and Secrets → Add → Secret). Add the four credential values below. `ALLOWED_GITHUB_LOGIN` is a non-secret account identifier and can be set as Text in the dashboard, or as a secret using the CLI. If it is already set correctly, leave it unchanged. Do not add duplicate bindings. Never paste credentials into a chat. Alternatively, use these interactive terminal commands:

   ```sh
   npx wrangler@4 secret put TIMETREE_EMAIL
   npx wrangler@4 secret put TIMETREE_PASSWORD
   npx wrangler@4 secret put GITHUB_CLIENT_ID
   npx wrangler@4 secret put GITHUB_CLIENT_SECRET
   npx wrangler@4 secret put ALLOWED_GITHUB_LOGIN   # your GitHub login, or your numeric GitHub user ID
   ```

5. In Claude, add a custom connector with the URL `https://timetree-mcp.<your-subdomain>.workers.dev/mcp`. Connect, approve the consent page, then sign in with GitHub.

6. Ask Claude to list your TimeTree calendars.

To allow writes later, set `TIMETREE_ALLOW_WRITES = "true"` under `[vars]` in `wrangler.toml` and deploy again. To see logs, run `npx wrangler@4 tail`.

## If TimeTree refuses Cloudflare

TimeTree may block sign-ins from data-center addresses. Then `list_calendars` fails with `[AUTH_FAILED]` or `[NETWORK]`, and `wrangler tail` shows the TimeTree response status. If that happens:

- Keep using the local server (the Claude Desktop extension or Claude Code), which signs in from your own connection.
- Or run the same Worker on a computer at home with `npm run dev:worker -- --ip 0.0.0.0` behind a Cloudflare Tunnel. This is untested, and `wrangler dev` is not built for long-running use.

## Security notes

- Never put TimeTree credentials or the GitHub client secret in source control, chat or tool arguments. Use `wrangler secret put` or the Cloudflare dashboard.
- One deployment serves one TimeTree account. Set `ALLOWED_GITHUB_LOGIN` only to your own account, and do not treat the URL as multi-user.
- To revoke access, remove the connector in Claude and rotate `GITHUB_CLIENT_SECRET`. Changing `ALLOWED_GITHUB_LOGIN` blocks new sign-ins and requests with previously issued grants for the old account. To invalidate grants for the same account, revoke them through the OAuth provider; clearing the dedicated `OAUTH_KV` namespace also removes stored OAuth data and the cached TimeTree session.
- `src/remote/security.ts` (the earlier bearer-token policy) is not used by the Worker.

## Local development

Put the same five values in a git-ignored `.dev.vars` file (one `NAME=value` per line), then run `npm run dev:worker`. `tests/remote-worker.test.mjs` covers the MCP endpoint (with TimeTree stubbed) and the GitHub callback without any network access.

## Release gate (not yet verified)

Run `npm run typecheck`, `npm test`, `npm run build:mcpb` and `npx wrangler@4 deploy --dry-run` before merging or deploying. Verify OAuth discovery, unauthenticated 401, consent denial, allowed and refused identities, initialization, tools/list and a read-only calendar call on a test deployment. ChatGPT and other clients have not been verified. Never enable writes solely to test connectivity.
