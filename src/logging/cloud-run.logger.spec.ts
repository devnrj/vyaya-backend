import { CloudRunLogger } from './cloud-run.logger.js';

describe('CloudRunLogger', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('writes structured GCP severity and redacts sensitive fields', () => {
    const write = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    const logger = new CloudRunLogger();

    logger.error('Authentication failed', {
      statusCode: 401,
      password: 'secret',
      headers: { authorization: 'Bearer secret' },
    });

    const record = JSON.parse(String(write.mock.calls[0][0]));
    expect(record).toMatchObject({
      severity: 'ERROR',
      message: 'Authentication failed',
      statusCode: 401,
      password: '[REDACTED]',
      headers: { authorization: '[REDACTED]' },
    });
  });
});
