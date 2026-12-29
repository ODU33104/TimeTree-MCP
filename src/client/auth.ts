/**
 * TimeTree Authentication Manager
 * Handles login and session management for TimeTree API.
 */

import { randomUUID } from 'crypto';
import { TIMETREE_CONFIG } from '../config/config.js';
import { HttpClient } from '../utils/http-client.js';
import { logger } from '../utils/logger.js';
import type { AuthRequest } from '../types/timetree.js';

export class AuthenticationError extends Error {
  constructor(message: string, public statusCode?: number) {
    super(message);
    this.name = 'AuthenticationError';
  }
}

export interface AuthConfig {
  /** Email/password sign-in. Omit both when a saved session cookie is used. */
  email?: string;
  password?: string;
  /** Session cookie saved by the `login` command; used when no password is configured. */
  sessionCookie?: string;
  /** Called with the fresh session cookie after a password sign-in (explicit opt-in persistence). */
  onSessionCookie?: (sessionCookie: string) => Promise<void>;
}

export class TimeTreeAuthManager {
  private httpClient: HttpClient;
  private email?: string;
  private password?: string;
  private savedSessionCookie?: string;
  private onSessionCookie?: (sessionCookie: string) => Promise<void>;
  private authenticated: boolean = false;
  private csrfToken?: string;

  constructor(config: AuthConfig) {
    this.email = config.email;
    this.password = config.password;
    this.savedSessionCookie = config.sessionCookie;
    this.onSessionCookie = config.onSessionCookie;
    this.httpClient = new HttpClient({
      timeout: TIMETREE_CONFIG.RATE_LIMIT.TIMEOUT_MS,
    });
  }

  /**
   * Generate UUID without hyphens (as required by TimeTree API)
   */
  private generateUUID(): string {
    return randomUUID().replace(/-/g, '');
  }

  /**
   * Extract CSRF token from TimeTree web page HTML
   * The token is embedded in a meta tag: <meta name="csrf-token" content="...">
   */
  private async extractCsrfToken(): Promise<void> {
    try {
      logger.debug('Fetching CSRF token from TimeTree web page');

      // Fetch the main TimeTree web page to get CSRF token
      const html = await this.httpClient.get<string>('https://timetreeapp.com/');

      // Extract CSRF token from meta tag using regex
      const csrfMatch = html.match(/<meta\s+name="csrf-token"\s+content="([^"]+)"/i);

      if (csrfMatch && csrfMatch[1]) {
        this.csrfToken = csrfMatch[1];
        this.httpClient.setCsrfToken(csrfMatch[1]);
        logger.debug('CSRF token extracted successfully');
      } else {
        logger.warn('CSRF token not found in HTML - write operations may fail');
      }
    } catch (error) {
      logger.warn('Failed to extract CSRF token');
      // Don't throw - allow read-only operations to continue
    }
  }

  /**
   * Authenticate with TimeTree and obtain session cookie
   */
  /**
   * Reuse the session cookie saved by the `login` command. The session is
   * verified against the current-user endpoint so an expired session fails
   * here with a clear message instead of on the first calendar request.
   */
  private async authenticateWithSavedSession(): Promise<void> {
    logger.info('Authenticating with saved TimeTree session');
    this.httpClient.setSessionCookie(this.savedSessionCookie!);
    try {
      const url = `${TIMETREE_CONFIG.BASE_URL}${TIMETREE_CONFIG.ENDPOINTS.CURRENT_USER}`;
      await this.httpClient.get(url);
    } catch (error) {
      this.authenticated = false;
      this.httpClient.clearSessionCookie();
      if ((error as any).statusCode === 401 || (error as any).statusCode === 403) {
        throw new AuthenticationError(
          'Saved TimeTree session has expired. Run `node dist/index.js login` again to sign in.',
          (error as any).statusCode
        );
      }
      throw new AuthenticationError('Authentication failed; check the saved session and connection');
    }
    await this.extractCsrfToken();
    this.authenticated = true;
    logger.info('Authentication successful (saved session)');
  }

  async authenticate(): Promise<void> {
    if (!this.email || !this.password) {
      if (this.savedSessionCookie) {
        return this.authenticateWithSavedSession();
      }
      throw new AuthenticationError(
        'No TimeTree credentials configured. Run `node dist/index.js login` once, ' +
        'or set TIMETREE_EMAIL and TIMETREE_PASSWORD in the MCP server configuration.'
      );
    }
    logger.info('Authenticating with TimeTree');

    const uuid = this.generateUUID();
    const authRequest: AuthRequest = {
      uid: this.email,
      password: this.password,
      uuid,
    };

    try {
      const url = `${TIMETREE_CONFIG.BASE_URL}${TIMETREE_CONFIG.ENDPOINTS.AUTH}`;

      // Make authentication request
      await this.httpClient.put(url, authRequest);

      // Check if we got a session cookie
      const sessionCookie = this.httpClient.getSessionCookie();
      if (!sessionCookie) {
        throw new AuthenticationError('No session cookie received from server');
      }

      // Extract CSRF token from HTML meta tag
      await this.extractCsrfToken();

      this.authenticated = true;
      logger.info('Authentication successful');

      // Persist only when the caller opted in (the `login` command); the
      // password itself is never stored.
      if (this.onSessionCookie) {
        const fresh = this.httpClient.getSessionCookie();
        if (fresh) {
          this.savedSessionCookie = fresh;
          await this.onSessionCookie(fresh);
        }
      }
    } catch (error) {
      this.authenticated = false;

      if ((error as any).statusCode === 401) {
        throw new AuthenticationError(
          'Invalid email or password',
          401
        );
      }

      if ((error as any).statusCode === 403) {
        throw new AuthenticationError(
          'Account access forbidden',
          403
        );
      }

      throw new AuthenticationError(
        'Authentication failed; check credentials and connection'
      );
    }
  }

  /**
   * Get the current session cookie
   */
  getSessionCookie(): string {
    const cookie = this.httpClient.getSessionCookie();
    if (!cookie) {
      throw new AuthenticationError('Not authenticated - no session cookie');
    }
    return cookie;
  }

  /**
   * Get the CSRF token for write operations
   */
  getCsrfToken(): string {
    if (!this.csrfToken) {
      throw new AuthenticationError('No CSRF token available - re-authentication may be required');
    }
    return this.csrfToken;
  }

  /**
   * Check if currently authenticated
   */
  isAuthenticated(): boolean {
    return this.authenticated && !!this.httpClient.getSessionCookie();
  }

  /**
   * Get the HTTP client (for use by API client)
   */
  getHttpClient(): HttpClient {
    return this.httpClient;
  }

  /**
   * Clear authentication state
   */
  logout(): void {
    this.httpClient.clearSessionCookie();
    this.httpClient.clearCsrfToken();
    this.csrfToken = undefined;
    this.authenticated = false;
    logger.info('Logged out');
  }
}
