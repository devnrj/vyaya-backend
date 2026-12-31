import { ConfigService } from '@nestjs/config';
import type { ExecutionContext } from '@nestjs/common';
import { AuthenticationRegistry } from '@nestjs/authentication';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AuthUser } from './auth.types.js';
import { SwaggerDefaultUserProvider } from './swagger-default-user.provider.js';

describe('SwaggerDefaultUserProvider', () => {
  const user: AuthUser = {
    id: 'user-id',
    name: 'Test User',
    email: 'test@example.com',
    avatarUrl: null,
  };

  function makeProvider(
    values: Record<string, string>,
    findUnique = vi.fn().mockResolvedValue(user),
  ) {
    const prisma = {
      user: { findUnique },
    } as unknown as PrismaService;
    const registerProvider = vi.fn();
    const registry = {
      registerProvider,
    } as unknown as AuthenticationRegistry;
    const provider = new SwaggerDefaultUserProvider(
      new ConfigService(values),
      prisma,
      registry,
    );
    return { provider, findUnique, registerProvider };
  }

  function httpContext(authorization?: string) {
    return {
      getType: () => 'http',
      switchToHttp: () => ({
        getRequest: () => ({
          headers: authorization ? { authorization } : {},
        }),
      }),
    } as ExecutionContext;
  }

  it('authenticates unauthenticated development requests as the configured user', async () => {
    const { provider, findUnique, registerProvider } = makeProvider({
      NODE_ENV: 'development',
      SWAGGER_DEFAULT_USER_EMAIL: ' test@example.com ',
    });

    expect(registerProvider).toHaveBeenCalledWith(provider, { order: 1 });
    await expect(provider.authenticate(httpContext())).resolves.toEqual({
      user,
    });
    expect(findUnique).toHaveBeenCalledWith({
      where: { email: 'test@example.com' },
      select: {
        id: true,
        name: true,
        email: true,
        avatarUrl: true,
      },
    });
  });

  it('leaves requests with bearer credentials to normal JWT authentication', async () => {
    const { provider, findUnique } = makeProvider({
      NODE_ENV: 'development',
      SWAGGER_DEFAULT_USER_EMAIL: 'test@example.com',
    });

    await expect(
      provider.authenticate(httpContext('Bearer invalid-token')),
    ).resolves.toBeNull();
    expect(findUnique).not.toHaveBeenCalled();
  });

  it('rejects configuration outside development and test environments', () => {
    expect(
      () =>
        makeProvider({
          NODE_ENV: 'production',
          SWAGGER_DEFAULT_USER_EMAIL: 'test@example.com',
        }),
    ).toThrow('only supported in development or test');
  });

  it('reports a configured user that is missing from the database', async () => {
    const { provider } = makeProvider(
      {
        NODE_ENV: 'development',
        SWAGGER_DEFAULT_USER_EMAIL: 'missing@example.com',
      },
      vi.fn().mockResolvedValue(null),
    );

    await expect(provider.authenticate(httpContext())).rejects.toThrow(
      'Configured Swagger default user does not exist',
    );
  });
});
