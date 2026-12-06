import createClient, { type Client } from 'openapi-fetch';
// Live contract and approved-for-review proposals in one set of types: see scripts/join-openapi.mjs.
import type { components, operations, paths } from './schema-all.js';

export type { components, operations, paths };

export type ApiClient = Client<paths>;

export type AccessTokenSource = string | (() => string | Promise<string>);

export interface ApiClientOptions {
  /** Host URL, for example http://localhost:4010. Documented paths carry /v1. */
  baseUrl: string;
  /** A static token or an async provider called for every request. */
  accessToken?: AccessTokenSource;
  /** Injectable fetch for tests and non-browser runtimes. */
  fetch?: typeof globalThis.fetch;
}

/**
 * Creates a typed client over the OpenAPI contract. The client never hard-codes
 * paths or money shapes: regeneration updates both at compile time.
 */
export function createWasslaClient(options: ApiClientOptions): ApiClient {
  const client = createClient<paths>({
    baseUrl: options.baseUrl,
    ...(options.fetch ? { fetch: options.fetch } : {}),
  });

  client.use({
    async onRequest({ request }) {
      request.headers.set('Accept', 'application/json');

      const source = options.accessToken;
      if (source) {
        const token = typeof source === 'function' ? await source() : source;
        if (token) request.headers.set('Authorization', `Bearer ${token}`);
      }

      return request;
    },
  });

  return client;
}

/** True when the API returned the standard Problem shape. */
export function isProblem(value: unknown): value is components['schemas']['Problem'] {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Partial<components['schemas']['Problem']>;
  return (
    typeof candidate.code === 'string' &&
    typeof candidate.message_key === 'string' &&
    typeof candidate.trace_id === 'string' &&
    typeof candidate.status === 'number'
  );
}
