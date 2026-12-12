/** Bound actual request bytes, including requests with no Content-Length. */
export const MAX_MCP_BODY_BYTES = 1024 * 1024;
export const MAX_CONSENT_BODY_BYTES = 16 * 1024;

export class RequestBodyError extends Error {
  constructor(public readonly status: 400 | 413, message: string) {
    super(message);
  }
}

/** Buffer at most limit bytes before passing a fresh request to the protocol parser. */
export async function boundedRequest(request: Request, limit: number): Promise<Request> {
  const declared = request.headers.get('Content-Length');
  if (declared !== null) {
    if (!/^\d+$/.test(declared) || !Number.isSafeInteger(Number(declared))) {
      throw new RequestBodyError(400, 'Invalid Content-Length');
    }
    if (Number(declared) > limit) {
      throw new RequestBodyError(413, 'Request body too large');
    }
  }
  if (!request.body) return request;

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > limit) {
        void reader.cancel().catch(() => undefined);
        throw new RequestBodyError(413, 'Request body too large');
      }
      chunks.push(value);
    }
  } catch (error) {
    if (error instanceof RequestBodyError) throw error;
    throw new RequestBodyError(400, 'Invalid request body');
  } finally {
    reader.releaseLock();
  }
  if (declared !== null && Number(declared) !== total) {
    throw new RequestBodyError(400, 'Content-Length mismatch');
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  const headers = new Headers(request.headers);
  headers.delete('Content-Length');
  return new Request(request.url, {
    method: request.method,
    headers,
    body: bytes.buffer,
    signal: request.signal,
  });
}

/** Never cache MCP or OAuth responses containing private information. */
export function noStore(response: Response): Response {
  const headers = new Headers(response.headers);
  headers.set('Cache-Control', 'no-store');
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}
