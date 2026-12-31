import {
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { publicUserSelect } from '../auth/auth.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

const zero = () => new Prisma.Decimal(0);

function balanceAmounts(balance: Prisma.Decimal) {
  return {
    owed: balance.gt(0) ? balance.toFixed(2) : '0.00',
    owes: balance.lt(0) ? balance.neg().toFixed(2) : '0.00',
    net: balance.toFixed(2),
  };
}

function addAmount(
  balances: Map<string, Prisma.Decimal>,
  key: string,
  amount: Prisma.Decimal | null,
  multiplier: 1 | -1,
) {
  balances.set(
    key,
    (balances.get(key) ?? zero()).plus(
      new Prisma.Decimal(amount ?? 0).mul(multiplier),
    ),
  );
}

function suggestedSettlements(balances: Map<string, Prisma.Decimal>) {
  const total = [...balances.values()].reduce(
    (sum, balance) => sum.plus(balance),
    zero(),
  );
  if (!total.isZero()) {
    throw new InternalServerErrorException('Group balances do not reconcile');
  }

  const members = [...balances]
    .filter(([, balance]) => !balance.isZero())
    .map(([userId, balance]) => ({
      userId,
      cents: BigInt(balance.mul(100).toFixed(0)),
    }));
  const remaining = members.map(({ cents }) => cents);
  const path: { fromUserId: string; toUserId: string; cents: bigint }[] = [];
  let best:
    | { fromUserId: string; toUserId: string; cents: bigint }[]
    | undefined;
  const visited = new Map<string, number>();

  const search = () => {
    const debtors = remaining.filter((amount) => amount < 0n).length;
    const creditors = remaining.filter((amount) => amount > 0n).length;
    if (debtors === 0 && creditors === 0) {
      if (!best || path.length < best.length) best = [...path];
      return;
    }
    if (best && path.length + Math.max(debtors, creditors) >= best.length) {
      return;
    }

    const state = remaining.join(',');
    const previousDepth = visited.get(state);
    if (previousDepth !== undefined && previousDepth <= path.length) return;
    visited.set(state, path.length);

    const first = remaining.findIndex((amount) => amount !== 0n);
    const firstAmount = remaining[first];
    const candidates = new Set<bigint>();
    for (let index = first + 1; index < remaining.length; index++) {
      const otherAmount = remaining[index];
      if (firstAmount * otherAmount >= 0n || candidates.has(otherAmount)) {
        continue;
      }
      candidates.add(otherAmount);

      const firstAbs = firstAmount < 0n ? -firstAmount : firstAmount;
      const otherAbs = otherAmount < 0n ? -otherAmount : otherAmount;
      const cents = firstAbs < otherAbs ? firstAbs : otherAbs;
      const fromIndex = firstAmount < 0n ? first : index;
      const toIndex = firstAmount < 0n ? index : first;
      const firstBefore = remaining[first];
      const otherBefore = remaining[index];

      remaining[fromIndex] += cents;
      remaining[toIndex] -= cents;
      path.push({
        fromUserId: members[fromIndex].userId,
        toUserId: members[toIndex].userId,
        cents,
      });
      search();
      path.pop();
      remaining[first] = firstBefore;
      remaining[index] = otherBefore;
    }
  };

  search();
  if (!best) {
    throw new InternalServerErrorException('Unable to calculate settlements');
  }

  return best.map(({ fromUserId, toUserId, cents }) => ({
    fromUserId,
    toUserId,
    amount: `${cents / 100n}.${(cents % 100n).toString().padStart(2, '0')}`,
  }));
}

@Injectable()
export class BalancesService {
  constructor(private readonly prisma: PrismaService) {}

  async groupBalances(groupId: string, userId: string) {
    return this.prisma.$transaction(
      async (tx) => {
        const group = await tx.group.findFirst({
          where: { id: groupId, members: { some: { userId } } },
          select: { id: true, name: true, currency: true },
        });
        if (!group) throw new NotFoundException('Group not found');

        const [members, paid, shares, sent, received] = await Promise.all([
          tx.groupMember.findMany({
            where: { groupId },
            select: {
              userId: true,
              user: { select: publicUserSelect },
            },
            orderBy: { userId: 'asc' },
          }),
          tx.expense.groupBy({
            by: ['paidById'],
            where: { groupId },
            _sum: { amount: true },
          }),
          tx.expenseShare.groupBy({
            by: ['userId'],
            where: { groupId },
            _sum: { amount: true },
          }),
          tx.settlement.groupBy({
            by: ['fromUserId'],
            where: { groupId },
            _sum: { amount: true },
          }),
          tx.settlement.groupBy({
            by: ['toUserId'],
            where: { groupId },
            _sum: { amount: true },
          }),
        ]);

        const balances = new Map(
          members.map(({ userId: memberId }) => [memberId, zero()]),
        );
        for (const row of paid) {
          addAmount(balances, row.paidById, row._sum.amount, 1);
        }
        for (const row of shares) {
          addAmount(balances, row.userId, row._sum.amount, -1);
        }
        for (const row of sent) {
          addAmount(balances, row.fromUserId, row._sum.amount, -1);
        }
        for (const row of received) {
          addAmount(balances, row.toUserId, row._sum.amount, 1);
        }

        return {
          groupId: group.id,
          groupName: group.name,
          currency: group.currency,
          suggestedSettlements: suggestedSettlements(balances),
          users: members.map(({ userId: memberId, user }) => {
            const amounts = balanceAmounts(balances.get(memberId) ?? zero());
            return { ...user, ...amounts };
          }),
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  async userBalances(userId: string) {
    return this.prisma.$transaction(
      async (tx) => {
        const memberships = await tx.groupMember.findMany({
          where: { userId },
          select: {
            groupId: true,
            group: { select: { name: true, currency: true } },
          },
          orderBy: { groupId: 'asc' },
        });
        const groupIds = memberships.map(({ groupId }) => groupId);
        const [owes, owed, sent, received] = await Promise.all([
          tx.expenseShare.groupBy({
            by: ['groupId'],
            where: {
              groupId: { in: groupIds },
              userId,
              expense: { paidById: { not: userId } },
            },
            _sum: { amount: true },
          }),
          tx.expenseShare.groupBy({
            by: ['groupId'],
            where: {
              groupId: { in: groupIds },
              userId: { not: userId },
              expense: { paidById: userId },
            },
            _sum: { amount: true },
          }),
          tx.settlement.groupBy({
            by: ['groupId'],
            where: { groupId: { in: groupIds }, fromUserId: userId },
            _sum: { amount: true },
          }),
          tx.settlement.groupBy({
            by: ['groupId'],
            where: { groupId: { in: groupIds }, toUserId: userId },
            _sum: { amount: true },
          }),
        ]);

        const owedAmounts = new Map(
          memberships.map(({ groupId }) => [groupId, zero()]),
        );
        const owesAmounts = new Map(
          memberships.map(({ groupId }) => [groupId, zero()]),
        );
        const sentAmounts = new Map(
          memberships.map(({ groupId }) => [groupId, zero()]),
        );
        const receivedAmounts = new Map(
          memberships.map(({ groupId }) => [groupId, zero()]),
        );
        for (const row of owed) {
          addAmount(owedAmounts, row.groupId, row._sum.amount, 1);
        }
        for (const row of owes) {
          addAmount(owesAmounts, row.groupId, row._sum.amount, 1);
        }
        for (const row of sent) {
          addAmount(sentAmounts, row.groupId, row._sum.amount, 1);
        }
        for (const row of received) {
          addAmount(receivedAmounts, row.groupId, row._sum.amount, 1);
        }

        const balances = new Map(
          memberships.map(({ groupId }) => [
            groupId,
            (owedAmounts.get(groupId) ?? zero())
              .minus(owesAmounts.get(groupId) ?? zero())
              .plus(sentAmounts.get(groupId) ?? zero())
              .minus(receivedAmounts.get(groupId) ?? zero()),
          ]),
        );

        const groups = memberships.map(({ groupId, group }) => ({
          groupId,
          groupName: group.name,
          currency: group.currency,
          ...balanceAmounts(balances.get(groupId) ?? zero()),
        }));
        const totals = new Map<
          string,
          { owed: Prisma.Decimal; owes: Prisma.Decimal; net: Prisma.Decimal }
        >();
        for (const group of groups) {
          const balance = balances.get(group.groupId) ?? zero();
          const total = totals.get(group.currency) ?? {
            owed: zero(),
            owes: zero(),
            net: zero(),
          };
          if (balance.gt(0)) total.owed = total.owed.plus(balance);
          if (balance.lt(0)) total.owes = total.owes.plus(balance.neg());
          total.net = total.net.plus(balance);
          totals.set(group.currency, total);
        }

        return {
          byCurrency: [...totals.entries()]
            .sort(([currencyA], [currencyB]) =>
              currencyA.localeCompare(currencyB),
            )
            .map(([currency, total]) => ({
              currency,
              owed: total.owed.toFixed(2),
              owes: total.owes.toFixed(2),
              net: total.net.toFixed(2),
            })),
          groups,
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  async groupSpending(groupId: string, userId: string) {
    return this.prisma.$transaction(
      async (tx) => {
        const group = await tx.group.findFirst({
          where: { id: groupId, members: { some: { userId } } },
          select: { id: true, name: true, currency: true },
        });
        if (!group) throw new NotFoundException('Group not found');

        const spending = await tx.expense.aggregate({
          where: { groupId },
          _sum: { amount: true },
          _count: { _all: true },
        });
        return {
          groupId: group.id,
          groupName: group.name,
          currency: group.currency,
          totalSpending: spending._sum.amount?.toFixed(2) ?? '0.00',
          expenseCount: spending._count._all,
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }
}
