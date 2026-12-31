import {
  BadRequestException,
  HttpException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ExpensesRepository } from './expenses.repository.js';
import { GroupsService } from './groups.service.js';
import type { ExpenseInput, SettlementInput } from './groups.schemas.js';

@Injectable()
export class ExpensesService {
  private readonly logger = new Logger(ExpensesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly groups: GroupsService,
    private readonly expensesRepository: ExpensesRepository,
  ) {}

  private async validateExpense(groupId: string, input: ExpenseInput) {
    const total = new Prisma.Decimal(input.amount);
    if (total.lte(0)) throw new BadRequestException('Amount must be positive');
    const ids = input.shares.map((share) => share.userId);
    if (new Set(ids).size !== ids.length) {
      throw new BadRequestException('Each member may have only one share');
    }
    const sum = input.shares.reduce(
      (value, share) => value.plus(share.amount),
      new Prisma.Decimal(0),
    );
    if (!sum.equals(total)) {
      throw new BadRequestException('Shares must sum to the expense amount');
    }

    const memberIds = new Set(
      await this.expensesRepository.findGroupMemberIds(groupId, [
        ...new Set([input.paidById, ...ids]),
      ]),
    );
    if (!memberIds.has(input.paidById)) {
      throw new BadRequestException('Payer must be a group member');
    }
    if (ids.some((userId) => !memberIds.has(userId))) {
      throw new BadRequestException(
        'Expense participants must be group members',
      );
    }
  }

  async list(groupId: string, userId: string) {
    await this.groups.requireMember(groupId, userId);
    return this.prisma.expense.findMany({
      where: {
        groupId,
        group: { members: { some: { userId } } },
      },
      include: { shares: true },
      orderBy: { id: 'asc' },
      take: 100,
    });
  }

  async myExpenses(groupId: string, userId: string) {
    await this.groups.requireMember(groupId, userId);
    const expenses = await this.prisma.expense.findMany({
      where: {
        groupId,
        OR: [{ paidById: userId }, { shares: { some: { userId } } }],
      },
      include: { shares: true },
      orderBy: { id: 'asc' },
      take: 100,
    });

    return expenses.map((expense) => {
      const share = expense.shares.find(
        ({ userId: shareUserId }) => shareUserId === userId,
      );
      const net = new Prisma.Decimal(
        expense.paidById === userId ? expense.amount : 0,
      ).minus(share?.amount ?? 0);

      return {
        ...expense,
        userBalance: {
          owed: net.gt(0) ? net.toFixed(2) : '0.00',
          owes: net.lt(0) ? net.neg().toFixed(2) : '0.00',
          net: net.toFixed(2),
        },
      };
    });
  }

  async get(groupId: string, expenseId: string, userId: string) {
    const expense = await this.prisma.expense.findFirst({
      where: {
        id: expenseId,
        groupId,
        group: { members: { some: { userId } } },
      },
      include: { shares: true },
    });
    if (!expense) throw new NotFoundException('Expense not found');
    return expense;
  }

  async create(groupId: string, actorId: string, input: ExpenseInput) {
    const logContext = { groupId, actorId };
    this.logger.debug('Creating expense', logContext);

    try {
      await this.groups.requireCreator(groupId, actorId);
      await this.validateExpense(groupId, input);
      const expense = await this.expensesRepository.create(
        groupId,
        actorId,
        input,
      );
      this.logger.debug('Expense created', {
        ...logContext,
        expenseId: expense.id,
      });
      return expense;
    } catch (error) {
      if (error instanceof HttpException && error.getStatus() < 500) {
        this.logger.debug('Expense creation rejected', {
          ...logContext,
          statusCode: error.getStatus(),
        });
      } else {
        this.logger.error('Expense creation failed', {
          ...logContext,
          error: error instanceof Error ? error.message : String(error),
          stack: error instanceof Error ? error.stack : undefined,
        });
      }
      throw error;
    }
  }

  async update(
    groupId: string,
    expenseId: string,
    actorId: string,
    input: ExpenseInput,
  ) {
    await this.groups.requireCreator(groupId, actorId);
    await this.validateExpense(groupId, input);
    const { shares, ...fields } = input;
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.expense.update({
        where: { id: expenseId, groupId },
        data: {
          ...fields,
          occurredAt: fields.occurredAt
            ? new Date(fields.occurredAt)
            : undefined,
        },
      });
      await tx.expenseShare.deleteMany({ where: { expenseId, groupId } });
      await tx.expenseShare.createMany({
        data: shares.map((share) => ({ ...share, expenseId, groupId })),
      });
      await tx.activity.create({
        data: { groupId, actorId, type: 'EXPENSE_UPDATED', expenseId },
      });
      return {
        ...updated,
        shares: await tx.expenseShare.findMany({
          where: { expenseId, groupId },
        }),
      };
    });
  }

  async remove(groupId: string, expenseId: string, userId: string) {
    await this.groups.requireCreator(groupId, userId);
    await this.prisma.expense.delete({ where: { id: expenseId, groupId } });
  }

  async settlements(groupId: string, userId: string) {
    await this.groups.requireMember(groupId, userId);
    return this.prisma.settlement.findMany({
      where: {
        groupId,
        group: { members: { some: { userId } } },
      },
      orderBy: { id: 'asc' },
      take: 100,
    });
  }

  async createSettlement(
    groupId: string,
    actorId: string,
    input: SettlementInput,
  ) {
    if (input.fromUserId === input.toUserId) {
      throw new BadRequestException('Settlement members must be different');
    }
    if (new Prisma.Decimal(input.amount).lte(0)) {
      throw new BadRequestException('Amount must be positive');
    }
    await this.groups.requireCreator(groupId, actorId);
    return this.prisma.$transaction(async (tx) => {
      const settlement = await tx.settlement.create({
        data: {
          ...input,
          groupId,
          occurredAt: input.occurredAt ? new Date(input.occurredAt) : undefined,
        },
      });
      await tx.activity.create({
        data: {
          groupId,
          actorId,
          type: 'SETTLEMENT_RECORDED',
          settlementId: settlement.id,
        },
      });
      return settlement;
    });
  }

  async removeSettlement(
    groupId: string,
    settlementId: string,
    userId: string,
  ) {
    await this.groups.requireCreator(groupId, userId);
    await this.prisma.settlement.delete({
      where: { id: settlementId, groupId },
    });
  }

  async activities(groupId: string, userId: string) {
    await this.groups.requireMember(groupId, userId);
    return this.prisma.activity.findMany({
      where: {
        groupId,
        group: { members: { some: { userId } } },
      },
      orderBy: { id: 'asc' },
      take: 100,
    });
  }
}
