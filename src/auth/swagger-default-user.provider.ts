import { InternalServerErrorException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AuthenticationProvider,
  AuthenticationRegistry,
  type AuthenticationResult,
} from '@nestjs/authentication';
import { PrismaService } from '../prisma/prisma.service.js';
import { publicUserSelect } from './auth.service.js';
import type { AuthUser } from './auth.types.js';

@Injectable()
export class SwaggerDefaultUserProvider extends AuthenticationProvider<AuthUser> {
  private readonly defaultUserEmail?: string;

  constructor(
    config: ConfigService,
    private readonly prisma: PrismaService,
    registry: AuthenticationRegistry,
  ) {
    super();
    const email = config.get<string>('SWAGGER_DEFAULT_USER_EMAIL')?.trim();
    const environment = config.get<string>('NODE_ENV');

    if (email && environment !== 'development' && environment !== 'test') {
      throw new Error(
        'SWAGGER_DEFAULT_USER_EMAIL is only supported in development or test',
      );
    }

    this.defaultUserEmail = email || undefined;
    registry.registerProvider(this, { order: 1 });
  }

  async authenticate(context: Parameters<
    AuthenticationProvider<AuthUser>['authenticate']
  >[0]): Promise<AuthenticationResult<AuthUser> | null> {
    if (
      context.getType() !== 'http' ||
      !this.defaultUserEmail ||
      this.header(context, 'authorization')
    ) {
      return null;
    }

    const user = await this.prisma.user.findUnique({
      where: { email: this.defaultUserEmail },
      select: publicUserSelect,
    });
    if (!user) {
      throw new InternalServerErrorException(
        'Configured Swagger default user does not exist',
      );
    }

    return { user };
  }
}
