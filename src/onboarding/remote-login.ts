import { chmod, lstat, mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import {
  createDecipheriv,
  generateKeyPairSync,
  privateDecrypt,
  randomBytes,
  constants,
} from 'node:crypto';
import { TimeTreeAuthManager } from '../client/auth.js';
import { sessionPath, storeSession } from '../credentials/session-store.js';
import { LOGIN_PAGE_STYLE, loginCardHeader } from './login-page.js';

/**
 * Remote sign-in for machines the user cannot open a browser on (a VM, a
 * cloud agent, a headless server). The loopback page from browser-login.ts
 * is unreachable there, so instead:
 *
 *   1. `login --remote-init` generates a one-time RSA key pair, keeps the
 *      private key in a mode-0600 pending file, and writes a self-contained
 *      login page (public key embedded, no network calls) that can be sent
 *      to the user or hosted anywhere static.
 *   2. The user opens the page on their phone/PC, enters their TimeTree
 *      email and password, and the page encrypts them in the browser
 *      (AES-256-GCM, key wrapped with RSA-OAEP) into a short code.
 *   3. The user pastes only that ciphertext code back (chat is fine: it is
 *      useless without the private key on this machine, and it expires).
 *   4. `login --remote-complete` reads the code from stdin, decrypts it,
 *      signs in to TimeTree, saves only the session cookie, and deletes
 *      the pending key and page.
 *
 * The password never travels or rests in plaintext outside the user's own
 * browser tab and this process's memory.
 */

export const REMOTE_LOGIN_TTL_MS = 30 * 60_000;

export interface RemoteLoginInit {
  pageFile: string;
  pendingFile: string;
  expiresAt: string;
}

export interface RemoteLoginOptions {
  sessionFile?: string;
  pageFile?: string;
  now?: () => number;
}

interface PendingRemoteLogin {
  privateKeyPem: string;
  pageFile: string;
  expiresAt: string;
}

function pendingPath(sessionFile: string): string {
  return join(dirname(sessionFile), 'remote-login-pending.json');
}

function defaultPagePath(sessionFile: string): string {
  return join(dirname(sessionFile), 'timetree-login.html');
}

async function writePrivateFile(path: string, contents: string): Promise<void> {
  await mkdir(dirname(path), { recursive: true, mode: 0o700 });
  await chmod(dirname(path), 0o700).catch(() => {});
  const temporary = path + '.' + randomBytes(8).toString('hex') + '.tmp';
  try {
    await writeFile(temporary, contents, { mode: 0o600, flag: 'wx' });
    await chmod(temporary, 0o600);
    await rename(temporary, path);
    await chmod(path, 0o600);
  } catch {
    await unlink(temporary).catch(() => {});
    throw new Error('Remote login setup failed');
  }
}

/** Self-contained page: encrypts credentials locally, makes no network calls. */
export function remoteLoginPage(publicKeySpkiBase64: string, expiresAt: string): string {
  return `<!doctype html><html lang="ja"><head><meta charset="utf-8">` +
    `<meta name="viewport" content="width=device-width,initial-scale=1">` +
    `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'">` +
    `<title>TimeTree ログイン</title><style>${LOGIN_PAGE_STYLE}</style></head><body>` +
    loginCardHeader('TimeTree ログイン',
      '入力内容はこの画面の中で暗号化され、暗号化されたコードだけが表示されます。' +
      'パスワードがそのまま送られることはありません。') +
    `<form id="f"><label>メールアドレス<input type="email" id="email" required autocomplete="username" inputmode="email" placeholder="your-email@example.com"></label>` +
    `<label>パスワード<input type="password" id="password" required autocomplete="current-password"></label>` +
    `<button type="submit">暗号化コードを作成</button></form>` +
    `<p class="error" id="error"></p>` +
    `<div id="out" hidden><p>このコードをコピーして、依頼元に貼り付けてください。</p>` +
    `<textarea id="code" readonly></textarea><button id="copy" type="button">コピー</button></div>` +
    `<p class="note">コードの有効期限: ${expiresAt}<br>TimeTree MCP（非公式）</p></main>` +
    `<script>
const PUBLIC_KEY = "${publicKeySpkiBase64}";
const EXPIRES_AT = "${expiresAt}";
const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\\+/g,'-').replace(/\\//g,'_').replace(/=+$/,'');
document.getElementById('f').addEventListener('submit', async (event) => {
  event.preventDefault();
  const error = document.getElementById('error');
  error.textContent = '';
  try {
    if (!crypto.subtle) throw new Error('このブラウザでは暗号化できません。HTTPSのページか最新のブラウザで開いてください。');
    const spki = Uint8Array.from(atob(PUBLIC_KEY), (c) => c.charCodeAt(0));
    const publicKey = await crypto.subtle.importKey('spki', spki, { name: 'RSA-OAEP', hash: 'SHA-256' }, false, ['encrypt', 'wrapKey']);
    const aesKey = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt']);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const payload = JSON.stringify({
      email: document.getElementById('email').value.trim(),
      password: document.getElementById('password').value,
      exp: Date.parse(EXPIRES_AT),
    });
    const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aesKey, new TextEncoder().encode(payload));
    const wrapped = await crypto.subtle.wrapKey('raw', aesKey, publicKey, { name: 'RSA-OAEP' });
    const code = b64url(new TextEncoder().encode(JSON.stringify({ v: 1, k: b64url(wrapped), iv: b64url(iv), ct: b64url(ciphertext) })));
    document.getElementById('code').value = code;
    document.getElementById('out').hidden = false;
    document.getElementById('password').value = '';
  } catch (e) {
    error.textContent = e.message || '暗号化に失敗しました。';
  }
});
document.getElementById('copy').addEventListener('click', async () => {
  const code = document.getElementById('code');
  code.select();
  try { await navigator.clipboard.writeText(code.value); } catch { document.execCommand('copy'); }
});
</script></body></html>`;
}

export async function startRemoteLogin(options: RemoteLoginOptions = {}): Promise<RemoteLoginInit> {
  const sessionFile = options.sessionFile ?? sessionPath();
  const pageFile = options.pageFile ?? defaultPagePath(sessionFile);
  const now = options.now?.() ?? Date.now();
  const expiresAt = new Date(now + REMOTE_LOGIN_TTL_MS).toISOString();

  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const publicKeySpkiBase64 = publicKey.export({ type: 'spki', format: 'der' }).toString('base64');
  const privateKeyPem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();

  const pendingFile = pendingPath(sessionFile);
  const pending: PendingRemoteLogin = { privateKeyPem, pageFile, expiresAt };
  await writePrivateFile(pendingFile, JSON.stringify(pending));
  await writePrivateFile(pageFile, remoteLoginPage(publicKeySpkiBase64, expiresAt));
  return { pageFile, pendingFile, expiresAt };
}

async function loadPending(path: string): Promise<PendingRemoteLogin> {
  let stat;
  try {
    stat = await lstat(path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      throw new Error('No remote login in progress. Run `node dist/index.js login --remote-init` first.');
    }
    throw error;
  }
  if (!stat.isFile() || stat.isSymbolicLink() || (stat.mode & 0o077) !== 0) {
    throw new Error(`Unsafe pending login file permissions: ${path} must be a regular file with mode 600`);
  }
  const data: unknown = JSON.parse(await readFile(path, 'utf8'));
  if (
    !data || typeof data !== 'object' ||
    !('privateKeyPem' in data) || typeof data.privateKeyPem !== 'string' ||
    !('expiresAt' in data) || typeof data.expiresAt !== 'string'
  ) {
    throw new Error('Invalid pending login file');
  }
  return {
    privateKeyPem: data.privateKeyPem,
    pageFile: 'pageFile' in data && typeof data.pageFile === 'string' ? data.pageFile : '',
    expiresAt: data.expiresAt,
  };
}

function fromBase64Url(value: unknown): Buffer {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]+$/.test(value)) {
    throw new Error('Invalid login code');
  }
  return Buffer.from(value, 'base64url');
}

/** Decrypts a code produced by the remote login page. Exported for tests. */
export function decryptLoginCode(code: string, privateKeyPem: string): { email: string; password: string; exp: number } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(code.trim(), 'base64url').toString('utf8'));
  } catch {
    throw new Error('Invalid login code');
  }
  if (!parsed || typeof parsed !== 'object' || (parsed as { v?: unknown }).v !== 1) {
    throw new Error('Invalid login code');
  }
  const { k, iv, ct } = parsed as { k?: unknown; iv?: unknown; ct?: unknown };
  let aesKey: Buffer;
  try {
    aesKey = privateDecrypt(
      { key: privateKeyPem, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' },
      fromBase64Url(k)
    );
  } catch {
    throw new Error('Invalid login code');
  }
  const ciphertext = fromBase64Url(ct);
  if (ciphertext.length <= 16) throw new Error('Invalid login code');
  const decipher = createDecipheriv('aes-256-gcm', aesKey, fromBase64Url(iv));
  decipher.setAuthTag(ciphertext.subarray(ciphertext.length - 16));
  let plaintext: string;
  try {
    plaintext = Buffer.concat([
      decipher.update(ciphertext.subarray(0, ciphertext.length - 16)),
      decipher.final(),
    ]).toString('utf8');
  } catch {
    throw new Error('Invalid login code');
  }
  const payload: unknown = JSON.parse(plaintext);
  if (
    !payload || typeof payload !== 'object' ||
    typeof (payload as { email?: unknown }).email !== 'string' ||
    typeof (payload as { password?: unknown }).password !== 'string' ||
    typeof (payload as { exp?: unknown }).exp !== 'number'
  ) {
    throw new Error('Invalid login code');
  }
  const { email, password, exp } = payload as { email: string; password: string; exp: number };
  if (!email || !password) throw new Error('Invalid login code');
  return { email, password, exp };
}

export async function completeRemoteLogin(code: string, options: RemoteLoginOptions = {}): Promise<string> {
  const sessionFile = options.sessionFile ?? sessionPath();
  const pendingFile = pendingPath(sessionFile);
  const pending = await loadPending(pendingFile);
  const now = options.now?.() ?? Date.now();
  try {
    if (Date.parse(pending.expiresAt) <= now) {
      throw new Error('Remote login expired. Run `node dist/index.js login --remote-init` again.');
    }
    const { email, password, exp } = decryptLoginCode(code, pending.privateKeyPem);
    if (exp <= now) {
      throw new Error('Remote login expired. Run `node dist/index.js login --remote-init` again.');
    }
    const authManager = new TimeTreeAuthManager({
      email,
      password,
      onSessionCookie: (sessionCookie) => storeSession(sessionCookie, sessionFile),
    });
    await authManager.authenticate();
    return sessionFile;
  } finally {
    // One-time key: always burn it, success or failure.
    await unlink(pendingFile).catch(() => {});
    if (pending.pageFile) await unlink(pending.pageFile).catch(() => {});
  }
}
