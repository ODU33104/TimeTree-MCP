/**
 * The small parts of the Workers runtime the remote code uses, typed here so the project
 * needs no @cloudflare/workers-types dependency and tests can pass plain objects.
 */

export interface KVNamespaceLike {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
  delete(key: string): Promise<void>;
}

export interface WaitUntilContext {
  waitUntil(promise: Promise<unknown>): void;
  /** OAuth provider attaches the authorized grant props for protected requests. */
  props?: unknown;
}
