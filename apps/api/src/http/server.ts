import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AppLogger, ErrorTracker, Tracing } from '@wassla/observability';
import { API_ROUTE_ACCESS, type ApiRouteName, type RouteAccess } from './access.js';

export interface ApiRuntimeOptions {
  environment: string;
  simulation: boolean;
  clockMode: 'REAL' | 'ACCELERATED' | 'MANUAL';
  version: string;
  logger: AppLogger;
  tracing: Tracing;
  errorTracker: ErrorTracker;
  /** Enables the telemetry probe route used by the unit test only. */
  enableTestRoutes?: boolean;
}

interface RouteMatch {
  name: ApiRouteName;
  access: RouteAccess;
  handle: () => { status: number; body: Record<string, unknown> };
}

/** Kept in sync with the access manifest; a missing rule fails TypeScript. */
export const API_ROUTE_NAMES = [
  'meta.health',
  'meta.environment',
  'telemetry.error',
] as const satisfies readonly ApiRouteName[];

function sendJson(response: ServerResponse, status: number, body: Record<string, unknown>): void {
  const payload = JSON.stringify(body);
  response.statusCode = status;
  response.setHeader('content-type', 'application/json; charset=utf-8');
  response.setHeader('content-length', Buffer.byteLength(payload));
  response.end(payload);
}

function sendProblem(
  response: ServerResponse,
  status: number,
  traceId: string,
  code: string,
  detail: string,
): void {
  sendJson(response, status, {
    type: `https://errors.wassla.example/${code.replaceAll('_', '-')}`,
    code,
    status,
    message_key: `error.${code}`,
    detail,
    trace_id: traceId,
  });
}

function matchRoute(request: IncomingMessage, options: ApiRuntimeOptions): RouteMatch | undefined {
  if (request.method !== 'GET') return undefined;

  const path = (request.url ?? '/').split('?')[0];

  if (path === '/v1/meta/health') {
    return {
      name: 'meta.health',
      access: API_ROUTE_ACCESS['meta.health'],
      handle: () => ({
        status: 200,
        body: { status: 'ok', version: options.version },
      }),
    };
  }

  if (path === '/v1/meta/environment') {
    return {
      name: 'meta.environment',
      access: API_ROUTE_ACCESS['meta.environment'],
      handle: () => ({
        status: 200,
        body: {
          environment: options.environment,
          simulation: options.simulation,
          clock_mode: options.clockMode,
          api_version: options.version,
        },
      }),
    };
  }

  if (options.enableTestRoutes && path === '/v1/__telemetry/error') {
    return {
      name: 'telemetry.error',
      access: API_ROUTE_ACCESS['telemetry.error'],
      handle: () => {
        throw new Error('telemetry probe for +21620000000 and document 12345678');
      },
    };
  }

  return undefined;
}

/**
 * One request = one active span = one trace id in every log line and in the
 * error report. Bodies, query strings and headers are never logged.
 */
export function createRequestHandler(
  options: ApiRuntimeOptions,
): (request: IncomingMessage, response: ServerResponse) => void {
  return (request, response) => {
    const startedAt = performance.now();
    const method = request.method ?? 'GET';
    const path = (request.url ?? '/').split('?')[0] ?? '/';

    void options.tracing
      .startActiveSpan(
        'http.request',
        async (span) => {
          const traceId = span.spanContext().traceId;
          response.setHeader('x-trace-id', traceId);
          response.setHeader('x-environment', options.environment);
          span.setAttribute('http.request.method', method);
          span.setAttribute('url.path', path);

          const route = matchRoute(request, options);

          try {
            if (!route) {
              sendProblem(
                response,
                404,
                traceId,
                'not_found',
                'The requested resource was not found.',
              );
              options.logger.info('http.request.completed', {
                method,
                route: path,
                status: 404,
                duration_ms: Math.round(performance.now() - startedAt),
              });
              return;
            }

            const result = route.handle();
            sendJson(response, result.status, result.body);
            options.logger.info('http.request.completed', {
              method,
              route: route.name,
              status: result.status,
              duration_ms: Math.round(performance.now() - startedAt),
            });
          } catch (error) {
            options.errorTracker.captureError(error, {
              traceId,
              method,
              route: route?.name ?? path,
              status: 500,
              environment: options.environment,
            });

            options.logger.error('http.request.failed', {
              method,
              route: route?.name ?? path,
              status: 500,
              error_code: 'internal_error',
              error_message: error instanceof Error ? error.message : String(error),
              duration_ms: Math.round(performance.now() - startedAt),
            });

            sendProblem(
              response,
              500,
              traceId,
              'internal_error',
              'Something went wrong. Quote the trace identifier.',
            );
          }
        },
        { 'service.version': options.version },
      )
      .catch((error: unknown) => {
        options.logger.error('http.request.unhandled', {
          error_message: error instanceof Error ? error.message : String(error),
        });
        if (!response.headersSent) {
          sendProblem(
            response,
            500,
            'unknown',
            'internal_error',
            'Something went wrong. Quote the trace identifier.',
          );
        } else {
          response.end();
        }
      });
  };
}

export function createApiServer(options: ApiRuntimeOptions): Server {
  return createServer(createRequestHandler(options));
}
