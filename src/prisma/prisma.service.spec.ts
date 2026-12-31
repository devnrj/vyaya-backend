import { ConfigService } from '@nestjs/config';
import { PrismaService } from './prisma.service.js';

describe('PrismaService', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('requires a non-empty DATABASE_URL', () => {
    expect(() => new PrismaService(new ConfigService({}))).toThrow(
      'DATABASE_URL',
    );
    expect(
      () => new PrismaService(new ConfigService({ DATABASE_URL: ' ' })),
    ).toThrow('DATABASE_URL');
  });

  it('connects on startup and disconnects on shutdown', async () => {
    const service = new PrismaService(
      new ConfigService({
        DATABASE_URL: 'postgresql://user:password@localhost:5432/test',
      }),
    );
    const connect = vi.spyOn(service, '$connect').mockResolvedValue();
    const query = vi
      .spyOn(service, '$queryRaw')
      .mockResolvedValue([{ '?column?': 1 }]);
    const disconnect = vi.spyOn(service, '$disconnect').mockResolvedValue();

    await service.onModuleInit();
    await service.onModuleDestroy();

    expect(connect).toHaveBeenCalledOnce();
    expect(query).toHaveBeenCalledOnce();
    expect(disconnect).toHaveBeenCalledOnce();
  });

  it('propagates connection failures', async () => {
    const service = new PrismaService(
      new ConfigService({
        DATABASE_URL: 'postgresql://user:password@localhost:5432/test',
      }),
    );
    const error = new Error('database unavailable');
    vi.spyOn(service, '$connect').mockRejectedValue(error);

    await expect(service.onModuleInit()).rejects.toBe(error);
  });

  it('propagates connectivity check failures', async () => {
    const service = new PrismaService(
      new ConfigService({
        DATABASE_URL: 'postgresql://user:password@localhost:5432/test',
      }),
    );
    vi.spyOn(service, '$connect').mockResolvedValue();
    const error = new Error('database unavailable');
    vi.spyOn(service, '$queryRaw').mockRejectedValue(error);

    await expect(service.onModuleInit()).rejects.toBe(error);
  });
});
