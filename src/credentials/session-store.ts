import { chmod, lstat, mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { homedir } from 'node:os';
import { randomBytes } from 'node:crypto';

/**
 * Saved TimeTree session cookie, written only by the explicit `login` command.
 * The password is never stored; the session cookie alone is kept in a
 * mode-0600 file so the server can start without TIMETREE_EMAIL /
 * TIMETREE_PASSWORD in the MCP client configuration.
 */
export interface SavedSession {
  sessionCookie: string;
  updatedAt: string;
}

export function sessionPath(): string {
  if (process.env.TIMETREE_SESSION_FILE) return process.env.TIMETREE_SESSION_FILE;
  return join(
    process.env.XDG_CONFIG_HOME || join(homedir(), '.config'),
    'timetree-mcp',
    'session.json'
  );
}

function assertUsableCookie(cookie: string): void {
  if (!cookie || !cookie.trim() || /[\s;]/.test(cookie)) throw new Error('Invalid session cookie');
}

export async function storeSession(sessionCookie: string, path = sessionPath()): Promise<void> {
  assertUsableCookie(sessionCookie);
  await mkdir(dirname(path), { recursive: true, mode: 0o700 });
  await chmod(dirname(path), 0o700);
  const temporary = path + '.' + randomBytes(8).toString('hex') + '.tmp';
  try {
    await writeFile(
      temporary,
      JSON.stringify({ sessionCookie, updatedAt: new Date().toISOString() }),
      { mode: 0o600, flag: 'wx' }
    );
    await chmod(temporary, 0o600);
    await rename(temporary, path);
    await chmod(path, 0o600);
  } catch {
    await unlink(temporary).catch(() => {});
    throw new Error('Session storage failed');
  }
}

/** Returns null when no session file exists; throws on an unsafe or invalid file. */
export async function loadSession(path = sessionPath()): Promise<SavedSession | null> {
  let stat;
  try {
    stat = await lstat(path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
  if (!stat.isFile() || stat.isSymbolicLink() || (stat.mode & 0o077) !== 0) {
    throw new Error(`Unsafe session file permissions: ${path} must be a regular file with mode 600`);
  }
  const data: unknown = JSON.parse(await readFile(path, 'utf8'));
  if (
    !data || typeof data !== 'object' ||
    !('sessionCookie' in data) || typeof data.sessionCookie !== 'string' || !data.sessionCookie
  ) {
    throw new Error('Invalid session file');
  }
  assertUsableCookie(data.sessionCookie);
  return {
    sessionCookie: data.sessionCookie,
    updatedAt: 'updatedAt' in data && typeof data.updatedAt === 'string' ? data.updatedAt : '',
  };
}

export async function clearSession(path = sessionPath()): Promise<void> {
  await unlink(path).catch((error) => {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  });
}
