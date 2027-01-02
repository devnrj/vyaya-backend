import { BadRequestException, Logger, type ArgumentsHost } from '@nestjs/common';
import { ExpressAdapter } from '@nestjs/platform-express';
import { HttpAdapterHost } from '@nestjs/core';
import { HttpExceptionFilter } from './http-exception.filter.js';
import { CloudRunLogger } from './logging/cloud-run.logger.js';

describe('HttpExceptionFilter', () => {
  afterEach(() => {
    Logger.overrideLogger(false);
    vi.restoreAllMocks();
  });

  it('logs unexpected exceptions with their details and returns a generic 500', () => {
    const write = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    const response = {
      getHeader: vi.fn(),
      status: vi.fn().mockReturnThis(),
      json: vi.fn(),
    };
    const host = createHost(response);
    const filter = new HttpExceptionFilter(createAdapterHost());
    Logger.overrideLogger(new CloudRunLogger());

    filter.catch(new Error('database connection failed'), host);

    const log = JSON.parse(String(write.mock.calls[0][0]));
    expect(log).toMatchObject({
      severity: 'ERROR',
      message: 'database connection failed',
      event: 'http.exception',
      statusCode: 500,
      method: 'POST',
      path: '/auth/login',
    });
    expect(log.stack).toContain('database connection failed');
    expect(response.status).toHaveBeenCalledWith(500);
    expect(response.json).toHaveBeenCalledWith({
      statusCode: 500,
      message: 'Internal server error',
    });
  });

  it('logs client errors as warnings and preserves their response', () => {
    const write = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    const response = {
      getHeader: vi.fn(),
      status: vi.fn().mockReturnThis(),
      json: vi.fn(),
    };
    const filter = new HttpExceptionFilter(createAdapterHost());
    Logger.overrideLogger(new CloudRunLogger());

    filter.catch(new BadRequestException('Invalid input'), createHost(response));

    const log = JSON.parse(String(write.mock.calls[0][0]));
    expect(log).toMatchObject({
      severity: 'WARNING',
      message: 'Invalid input',
      statusCode: 400,
    });
    expect(response.status).toHaveBeenCalledWith(400);
    expect(response.json).toHaveBeenCalledWith({
      message: 'Invalid input',
      error: 'Bad Request',
      statusCode: 400,
    });
  });
});

function createAdapterHost() {
  const adapterHost = new HttpAdapterHost();
  adapterHost.httpAdapter = new ExpressAdapter();
  return adapterHost;
}

function createHost(response: object) {
  const request = { method: 'POST', path: '/auth/login' };
  return {
    switchToHttp: () => ({ getRequest: () => request }),
    getArgByIndex: () => response,
  } as unknown as ArgumentsHost;
}
