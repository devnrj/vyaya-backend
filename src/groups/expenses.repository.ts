import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { ExpenseInput } from './groups.schemas.js';

@Injectable()
export class ExpensesRepository {
  private readonly logger = new Logger(ExpensesRepository.name);

  constructor(private readonly prisma: PrismaService) {}

  async findGroupMemberIds(groupId: string, userIds: string[]) {
    const members = await this.prisma.groupMember.findMany({
      where: { groupId, userId: { in: userIds } },
      select: { userId: true },
    });
    return members.map(({ userId }) => userId);
  }

  async create(groupId: string, actorId: string, input: ExpenseInput) {
    this.logger.debug('Persisting expense', { groupId, actorId });
    const { shares, ...fields } = input;
    const expense = await this.prisma.$transaction(async (tx) => {
      const created = await tx.expense.create({
        data: {
          ...fields,
          occurredAt: fields.occurredAt
            ? new Date(fields.occurredAt)
            : undefined,
          groupId,
        },
      });
      await tx.expenseShare.createMany({
        data: shares.map((share) => ({
          ...share,
          expenseId: created.id,
          groupId,
        })),
      });
      await tx.activity.create({
        data: {
          groupId,
          actorId,
          type: 'EXPENSE_ADDED',
          expenseId: created.id,
        },
      });
      return {
        ...created,
        shares: await tx.expenseShare.findMany({
          where: { expenseId: created.id, groupId },
        }),
      };
    });

    this.logger.debug('Expense persistence completed', {
      groupId,
      actorId,
      expenseId: expense.id,
    });
    return expense;
  }
}
