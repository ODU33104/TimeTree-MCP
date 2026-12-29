import { stdin, stdout } from 'node:process';
import { spawn } from 'node:child_process';
import { TimeTreeAuthManager } from '../client/auth.js';
import { sessionPath, storeSession } from '../credentials/session-store.js';
import { startBrowserLogin } from './browser-login.js';
import { completeRemoteLogin, startRemoteLogin } from './remote-login.js';

/**
 * One-time interactive sign-in: `node dist/index.js login`.
 *
 * Prompts for the TimeTree email and password in a local terminal (password
 * input is hidden), signs in, and saves only the resulting session cookie to
 * a mode-0600 file. The password is never stored, and afterwards the MCP
 * server starts without TIMETREE_EMAIL / TIMETREE_PASSWORD. Re-run when the
 * saved session expires. Never expose this command as an MCP tool.
 */
async function promptLine(label: string, hidden: boolean): Promise<string> {
  stdout.write(label);
  const chunks: string[] = [];
  const previous = stdin.isRaw;
  try {
    if (stdin.setRawMode) stdin.setRawMode(true);
    await new Promise<void>((resolve, reject) => {
      const onData = (buffer: Buffer) => {
        for (const c of buffer.toString('utf8')) {
          if (c === '\r' || c === '\n') { cleanup(); resolve(); return; }
          if (c === '\u0003') { cleanup(); reject(new Error('Cancelled')); return; }
          if (c === '\u007f') {
            if (chunks.pop() !== undefined && !hidden) stdout.write('\b \b');
          } else {
            chunks.push(c);
            if (!hidden) stdout.write(c);
          }
        }
      };
      const cleanup = () => stdin.off('data', onData);
      stdin.on('data', onData);
    });
  } finally {
    if (stdin.setRawMode) stdin.setRawMode(Boolean(previous));
    stdout.write('\n');
  }
  const value = chunks.join('');
  chunks.fill('');
  return value;
}

function tryOpenBrowser(url: string): void {
  const command = process.platform === 'darwin' ? 'open'
    : process.platform === 'win32' ? 'start' : 'xdg-open';
  try {
    spawn(command, [url], { stdio: 'ignore', detached: true, shell: process.platform === 'win32' }).unref();
  } catch {
    // The URL is printed either way; opening it manually is fine.
  }
}

/**
 * Default: browser sign-in (OAuth-loopback style). `--terminal` keeps the
 * hidden-input terminal prompt for headless machines.
 */
async function readAllStdin(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of stdin) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks).toString('utf8').trim();
}

export async function loginLocally(args: string[] = []): Promise<void> {
  if (args.includes('--remote-init')) {
    const pageIndex = args.indexOf('--page');
    const pageFile = pageIndex >= 0 ? args[pageIndex + 1] : undefined;
    const init = await startRemoteLogin({ pageFile });
    stdout.write('Remote login page written:\n');
    stdout.write(`  ${init.pageFile}\n`);
    stdout.write('Send or host that single HTML file for the user (it makes no network calls),\n');
    stdout.write('have them enter their TimeTree email and password there, and paste back\n');
    stdout.write(`only the encrypted code it shows (expires ${init.expiresAt}).\n`);
    stdout.write('Then run: node dist/index.js login --remote-complete  (code on stdin)\n');
    return;
  }
  if (args.includes('--remote-complete')) {
    const code = await readAllStdin();
    if (!code) throw new Error('Paste the encrypted login code on stdin');
    const savedTo = await completeRemoteLogin(code);
    stdout.write(`Signed in. Session saved to ${savedTo} (mode 600).\n`);
    stdout.write('The MCP server now starts without TIMETREE_EMAIL / TIMETREE_PASSWORD.\n');
    return;
  }
  if (!args.includes('--terminal')) {
    const handle = await startBrowserLogin();
    stdout.write('Open this URL in your browser and sign in to TimeTree:\n');
    stdout.write(`  ${handle.url}\n`);
    stdout.write('Waiting for sign-in (5 minutes)...\n');
    tryOpenBrowser(handle.url);
    const savedTo = await handle.done;
    stdout.write(`Signed in. Session saved to ${savedTo} (mode 600).\n`);
    stdout.write('The MCP server now starts without TIMETREE_EMAIL / TIMETREE_PASSWORD.\n');
    stdout.write('Re-run this command if the saved session expires.\n');
    return;
  }

  if (!stdin.isTTY || !stdout.isTTY) {
    throw new Error('Interactive terminal required: run `node dist/index.js login --terminal` in a terminal');
  }
  const email = (await promptLine('TimeTree email: ', false)).trim();
  const password = await promptLine('TimeTree password (input hidden): ', true);
  if (!email || !password) throw new Error('Email and password are both required');

  const authManager = new TimeTreeAuthManager({
    email,
    password,
    onSessionCookie: (sessionCookie) => storeSession(sessionCookie),
  });
  await authManager.authenticate();
  stdout.write(`Signed in. Session saved to ${sessionPath()} (mode 600).\n`);
  stdout.write('The MCP server now starts without TIMETREE_EMAIL / TIMETREE_PASSWORD.\n');
  stdout.write('Re-run this command if the saved session expires.\n');
}
