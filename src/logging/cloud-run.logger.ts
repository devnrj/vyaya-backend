import type { LoggerService, LogLevel } from '@nestjs/common';

const severityByLevel: Record<LogLevel, string> = {
  log: 'INFO',
  warn: 'WARNING',
  error: 'ERROR',
  fatal: 'CRITICAL',
  debug: 'DEBUG',
  verbose: 'DEBUG',
};

const developmentLogLevels: LogLevel[] = [
  'log',
  'warn',
  'error',
  'fatal',
  'debug',
  'verbose',
];

export class CloudRunLogger implements LoggerService {
  private enabledLevels = new Set<LogLevel>(
    process.env.NODE_ENV === 'production'
      ? ['log', 'warn', 'error', 'fatal']
      : developmentLogLevels,
  );

  log(message: unknown, ...optionalParams: unknown[]) {
    this.write('log', message, optionalParams);
  }

  warn(message: unknown, ...optionalParams: unknown[]) {
    this.write('warn', message, optionalParams);
  }

  error(message: unknown, ...optionalParams: unknown[]) {
    this.write('error', message, optionalParams);
  }

  fatal(message: unknown, ...optionalParams: unknown[]) {
    this.write('fatal', message, optionalParams);
  }

  debug(message: unknown, ...optionalParams: unknown[]) {
    this.write('debug', message, optionalParams);
  }

  verbose(message: unknown, ...optionalParams: unknown[]) {
    this.write('verbose', message, optionalParams);
  }

  setLogLevels(levels: LogLevel[]) {
    this.enabledLevels = new Set(levels);
  }

  private write(
    level: LogLevel,
    message: unknown,
    optionalParams: unknown[],
  ) {
    if (!this.enabledLevels.has(level)) return;

    const params = [...optionalParams];
    const context =
      typeof params.at(-1) === 'string' ? String(params.pop()) : undefined;
    const stack =
      level === 'error' || level === 'fatal'
        ? params.find(
            (param) => typeof param === 'string' && /\n\s+at\s/.test(param),
          )
        : undefined;
    const filteredParams =
      stack === undefined ? params : params.filter((param) => param !== stack);
    const data =
      filteredParams.length === 1
        ? redact(filteredParams[0])
        : filteredParams.length
          ? redact(filteredParams)
          : undefined;
    const metadata =
      typeof data === 'object' && data !== null && !Array.isArray(data)
        ? data
        : data === undefined
          ? {}
          : { params: data };
    const record = {
      ...metadata,
      severity: severityByLevel[level],
      message: formatMessage(message),
      timestamp: new Date().toISOString(),
      ...(context ? { context } : {}),
      ...(stack ? { stack } : {}),
    };

    const output = `${JSON.stringify(record, bigintReplacer)}\n`;
    if (level === 'error' || level === 'fatal') {
      process.stderr.write(output);
    } else {
      process.stdout.write(output);
    }
  }
}

function formatMessage(message: unknown) {
  if (message instanceof Error) return message.message;
  if (typeof message === 'string') return message;
  try {
    return JSON.stringify(message, bigintReplacer) ?? String(message);
  } catch {
    return String(message);
  }
}

function redact(value: unknown, seen = new WeakSet<object>()): unknown {
  if (typeof value === 'bigint') return value.toString();
  if (value === null || typeof value !== 'object') return value;
  if (seen.has(value)) return '[Circular]';
  seen.add(value);

  if (Array.isArray(value)) {
    return value.map((item) => redact(item, seen));
  }

  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [
      key,
      /^(password|authorization)$/i.test(key)
        ? '[REDACTED]'
        : redact(item, seen),
    ]),
  );
}

function bigintReplacer(_key: string, value: unknown) {
  return typeof value === 'bigint' ? value.toString() : value;
}
