import { pino, type DestinationStream, type Logger as PinoLogger } from 'pino';
import { redactText, sanitizeRecord } from './redaction.js';
import { currentTraceFields } from './tracing.js';

export type LogContext = Record<string, unknown>;

export interface AppLogger {
  debug(message: string, context?: LogContext): void;
  info(message: string, context?: LogContext): void;
  warn(message: string, context?: LogContext): void;
  error(message: string, context?: LogContext): void;
  child(bindings: LogContext): AppLogger;
}

export interface LoggerOptions {
  service: string;
  environment: string;
  level?: string;
  /** Injected writable destination for tests. */
  destination?: DestinationStream;
}

function wrap(logger: PinoLogger): AppLogger {
  const write =
    (level: 'debug' | 'info' | 'warn' | 'error') =>
    (message: string, context: LogContext = {}): void => {
      logger[level](sanitizeRecord(context), redactText(message));
    };

  return {
    debug: write('debug'),
    info: write('info'),
    warn: write('warn'),
    error: write('error'),
    child: (bindings) => wrap(logger.child(sanitizeRecord(bindings))),
  };
}

/**
 * Pino logger with a central redaction formatter and active-trace correlation.
 * Callers pass structured context; message strings are still scanned because a
 * developer can accidentally interpolate a phone number or document id.
 */
export function createLogger(options: LoggerOptions): AppLogger {
  const logger = pino(
    {
      level: options.level ?? 'info',
      base: {
        service: options.service,
        environment: options.environment,
      },
      timestamp: pino.stdTimeFunctions.isoTime,
      formatters: {
        log: (object) => sanitizeRecord(object),
        bindings: (bindings) => sanitizeRecord(bindings),
      },
      mixin: () => currentTraceFields(),
    },
    options.destination,
  );

  return wrap(logger);
}
