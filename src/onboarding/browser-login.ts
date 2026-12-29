import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { TimeTreeAuthManager } from '../client/auth.js';
import { sessionPath, storeSession } from '../credentials/session-store.js';
import { LOGIN_PAGE_STYLE, loginCardHeader } from './login-page.js';

/**
 * Browser sign-in, modelled on the OAuth loopback flow used by Google
 * Calendar clients: `node dist/index.js login` starts a one-shot HTTP server
 * on 127.0.0.1, the user signs in on the page it serves, and only the
 * resulting TimeTree session cookie is saved (mode 600). The password is
 * sent straight to TimeTree and never stored or logged. Afterwards the MCP
 * server starts with no credentials in its configuration.
 *
 * TimeTree has no official OAuth, so this reuses the web sign-in endpoint;
 * the loopback page is just a safer, easier place to type the password than
 * an MCP client's env settings.
 */

export interface BrowserLoginHandle {
  /** URL to open in a browser; contains the one-time token. */
  url: string;
  /** Resolves with the saved session path once sign-in completes. */
  done: Promise<string>;
  close: () => void;
}

export interface BrowserLoginOptions {
  port?: number;
  timeoutMs?: number;
  sessionFile?: string;
}

function page(title: string, body: string): string {
  return `<!doctype html><html lang="ja"><head><meta charset="utf-8">` +
    `<meta name="viewport" content="width=device-width,initial-scale=1">` +
    `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; form-action 'self'">` +
    `<title>${title}</title><style>${LOGIN_PAGE_STYLE}</style></head><body>${body}</body></html>`;
}

function loginPage(token: string, error?: string): string {
  return page('TimeTree ログイン',
    loginCardHeader('TimeTree ログイン',
      'ログインすると、このPCにセッションだけが保存されます。パスワードは保存されません。') +
    (error ? `<p class="error">${error}</p>` : '') +
    `<form method="post" action="/login?token=${token}">` +
    `<label>メールアドレス<input type="email" name="email" required autocomplete="username" inputmode="email" placeholder="your-email@example.com"></label>` +
    `<label>パスワード<input type="password" name="password" required autocomplete="current-password"></label>` +
    `<button type="submit">ログイン</button></form>` +
    `<p class="note">TimeTree MCP（非公式）</p></main>`);
}

function tokenMatches(candidate: string | null, token: string): boolean {
  if (!candidate || candidate.length !== token.length) return false;
  return timingSafeEqual(Buffer.from(candidate), Buffer.from(token));
}

async function readBody(request: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    size += (chunk as Buffer).length;
    if (size > 16_384) throw new Error('Request body too large');
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks).toString('utf8');
}

export async function startBrowserLogin(options: BrowserLoginOptions = {}): Promise<BrowserLoginHandle> {
  const token = randomBytes(24).toString('hex');
  const timeoutMs = options.timeoutMs ?? 5 * 60_000;
  const sessionFile = options.sessionFile ?? sessionPath();

  let resolveDone!: (path: string) => void;
  let rejectDone!: (error: Error) => void;
  const done = new Promise<string>((resolve, reject) => {
    resolveDone = resolve;
    rejectDone = reject;
  });

  const server = createServer((request, response) => {
    void handle(request, response).catch(() => {
      if (!response.headersSent) response.writeHead(500);
      response.end();
    });
  });

  const timer = setTimeout(() => {
    server.close();
    rejectDone(new Error('Login timed out. Run `node dist/index.js login` again.'));
  }, timeoutMs);
  timer.unref?.();

  function send(response: ServerResponse, status: number, html: string): void {
    response.writeHead(status, {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'no-referrer',
    });
    response.end(html);
  }

  async function handle(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const url = new URL(request.url ?? '/', 'http://127.0.0.1');
    if (!tokenMatches(url.searchParams.get('token'), token)) {
      send(response, 403, page('エラー', loginCardHeader('エラー', '') + '<p class="error">無効なリンクです。</p></main>'));
      return;
    }
    if (request.method === 'GET' && url.pathname === '/') {
      send(response, 200, loginPage(token));
      return;
    }
    if (request.method !== 'POST' || url.pathname !== '/login') {
      send(response, 404, page('エラー', loginCardHeader('エラー', '') + '<p class="error">見つかりません。</p></main>'));
      return;
    }

    const form = new URLSearchParams(await readBody(request));
    const email = (form.get('email') ?? '').trim();
    const password = form.get('password') ?? '';
    if (!email || !password) {
      send(response, 400, loginPage(token, 'メールアドレスとパスワードを入力してください。'));
      return;
    }

    const authManager = new TimeTreeAuthManager({
      email,
      password,
      onSessionCookie: (sessionCookie) => storeSession(sessionCookie, sessionFile),
    });
    try {
      await authManager.authenticate();
    } catch {
      // Do not echo upstream details or the submitted credentials.
      send(response, 401, loginPage(token, 'ログインできませんでした。メールアドレスとパスワードを確認してください。'));
      return;
    }

    send(response, 200, page('完了',
      loginCardHeader('ログイン完了', 'セッションを保存しました。このタブを閉じてください。') + '</main>'));
    clearTimeout(timer);
    server.close();
    resolveDone(sessionFile);
  }

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(options.port ?? 0, '127.0.0.1', resolve);
  });
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : options.port;

  return {
    url: `http://127.0.0.1:${port}/?token=${token}`,
    done,
    close: () => {
      clearTimeout(timer);
      server.close();
    },
  };
}
