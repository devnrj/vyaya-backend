import { Injectable } from '@nestjs/common';
import { publicUserSelect } from '../auth/auth.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  update(id: string, input: { name?: string; avatarUrl?: string | null }) {
    return this.prisma.user.update({
      where: { id },
      data: input,
      select: publicUserSelect,
    });
  }
}
