import { Injectable } from '@nestjs/common';
import {
  AuthenticationRegistry,
  JwtBearerProvider,
  type JwtClaims,
} from '@nestjs/authentication';
import { PrismaService } from '../prisma/prisma.service.js';
import { publicUserSelect } from './auth.service.js';
import type { AuthUser } from './auth.types.js';

@Injectable()
export class JwtAuthProvider extends JwtBearerProvider<AuthUser> {
  constructor(
    private readonly prisma: PrismaService,
    registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerProvider(this);
  }

  async validate({ sub }: JwtClaims) {
    if (!sub) return null;
    return this.prisma.user.findUnique({
      where: { id: sub },
      select: publicUserSelect,
    });
  }
}
