import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { publicUserSelect } from '../auth/auth.service.js';
import type { CreateGroupInput, UpdateGroupInput } from './groups.schemas.js';

@Injectable()
export class GroupsService {
  constructor(private readonly prisma: PrismaService) {}

  async requireMember(groupId: string, userId: string) {
    const member = await this.prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId, userId } },
      select: { groupId: true },
    });
    if (!member) throw new NotFoundException('Group not found');
  }

  async requireCreator(groupId: string, userId: string) {
    const group = await this.prisma.group.findFirst({
      where: { id: groupId, members: { some: { userId } } },
      select: { createdById: true },
    });
    if (!group) throw new NotFoundException('Group not found');
    if (group.createdById !== userId) throw new ForbiddenException();
  }

  create(userId: string, input: CreateGroupInput) {
    return this.prisma.group.create({
      data: {
        ...input,
        createdById: userId,
        members: { create: { userId } },
        activities: { create: { actorId: userId, type: 'MEMBER_JOINED' } },
      },
    });
  }

  list(userId: string) {
    return this.prisma.group.findMany({
      where: {
        members: { some: { userId } },
      },
      orderBy: { id: 'asc' },
      take: 100,
    });
  }

  async get(groupId: string, userId: string) {
    const group = await this.prisma.group.findFirst({
      where: { id: groupId, members: { some: { userId } } },
    });
    if (!group) throw new NotFoundException('Group not found');
    return group;
  }

  async update(groupId: string, userId: string, input: UpdateGroupInput) {
    await this.requireCreator(groupId, userId);
    return this.prisma.group.update({
      where: { id: groupId, createdById: userId },
      data: input,
    });
  }

  async remove(groupId: string, userId: string) {
    await this.requireCreator(groupId, userId);
    await this.prisma.group.delete({
      where: { id: groupId, createdById: userId },
    });
  }

  async members(groupId: string, userId: string) {
    await this.requireMember(groupId, userId);
    return this.prisma.groupMember.findMany({
      where: {
        groupId,
        group: { members: { some: { userId } } },
      },
      select: { user: { select: publicUserSelect }, joinedAt: true },
      orderBy: { userId: 'asc' },
      take: 100,
    });
  }

  async addMember(groupId: string, actorId: string, userId: string) {
    await this.requireCreator(groupId, actorId);
    return this.prisma.$transaction(async (tx) => {
      const member = await tx.groupMember.create({
        data: { groupId, userId },
        select: { user: { select: publicUserSelect }, joinedAt: true },
      });
      await tx.activity.create({
        data: { groupId, actorId, type: 'MEMBER_JOINED' },
      });
      return member;
    });
  }

  async removeMember(groupId: string, actorId: string, userId: string) {
    await this.requireCreator(groupId, actorId);
    if (actorId === userId) {
      throw new BadRequestException('The group creator cannot be removed');
    }
    await this.prisma.groupMember.delete({
      where: { groupId_userId: { groupId, userId } },
    });
  }
}
