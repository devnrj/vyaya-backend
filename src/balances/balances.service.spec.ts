import { NotFoundException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { BalancesService } from './balances.service.js';

function createService() {
  const transaction = {
    group: { findFirst: vi.fn() },
    groupMember: { findMany: vi.fn() },
    expense: { groupBy: vi.fn(), aggregate: vi.fn() },
    expenseShare: { groupBy: vi.fn() },
    settlement: { groupBy: vi.fn() },
  };
  const prisma = {
    $transaction: vi.fn(
      async (callback: (tx: typeof transaction) => Promise<unknown>) =>
        callback(transaction),
    ),
  } as unknown as PrismaService;

  return {
    service: new BalancesService(prisma),
    transaction,
  };
}

describe('BalancesService', () => {
  it('calculates each member net balance including settlements', async () => {
    const { service, transaction } = createService();
    transaction.group.findFirst.mockResolvedValue({
      id: 'group-1',
      name: 'Trip',
      currency: 'USD',
    });
    transaction.groupMember.findMany.mockResolvedValue([
      {
        userId: 'user-1',
        user: { id: 'user-1', name: 'Alex', email: null, avatarUrl: null },
      },
      {
        userId: 'user-2',
        user: { id: 'user-2', name: 'Sam', email: null, avatarUrl: null },
      },
      {
        userId: 'user-3',
        user: { id: 'user-3', name: 'Taylor', email: null, avatarUrl: null },
      },
    ]);
    transaction.expense.groupBy.mockResolvedValue([
      { paidById: 'user-1', _sum: { amount: '100.00' } },
    ]);
    transaction.expenseShare.groupBy.mockResolvedValue([
      { userId: 'user-1', _sum: { amount: '40.00' } },
      { userId: 'user-2', _sum: { amount: '60.00' } },
    ]);
    transaction.settlement.groupBy
      .mockResolvedValueOnce([
        { fromUserId: 'user-2', _sum: { amount: '10.00' } },
      ])
      .mockResolvedValueOnce([
        { toUserId: 'user-1', _sum: { amount: '10.00' } },
      ]);

    await expect(service.groupBalances('group-1', 'user-1')).resolves.toEqual({
      groupId: 'group-1',
      groupName: 'Trip',
      currency: 'USD',
      suggestedSettlements: [
        { fromUserId: 'user-2', toUserId: 'user-1', amount: '70.00' },
      ],
      users: [
        {
          id: 'user-1',
          name: 'Alex',
          email: null,
          avatarUrl: null,
          owed: '70.00',
          owes: '0.00',
          net: '70.00',
        },
        {
          id: 'user-2',
          name: 'Sam',
          email: null,
          avatarUrl: null,
          owed: '0.00',
          owes: '70.00',
          net: '-70.00',
        },
        {
          id: 'user-3',
          name: 'Taylor',
          email: null,
          avatarUrl: null,
          owed: '0.00',
          owes: '0.00',
          net: '0.00',
        },
      ],
    });
  });

  it('nets balances across the group so participants settle indirectly in one transfer', async () => {
    const { service, transaction } = createService();
    transaction.group.findFirst.mockResolvedValue({
      id: 'group-1',
      name: 'Trip',
      currency: 'USD',
    });
    transaction.groupMember.findMany.mockResolvedValue([
      {
        userId: 'user-1',
        user: { id: 'user-1', name: 'Alex', email: null, avatarUrl: null },
      },
      {
        userId: 'user-2',
        user: { id: 'user-2', name: 'Sam', email: null, avatarUrl: null },
      },
      {
        userId: 'user-3',
        user: { id: 'user-3', name: 'Taylor', email: null, avatarUrl: null },
      },
    ]);
    transaction.expense.groupBy.mockResolvedValue([
      { paidById: 'user-1', _sum: { amount: '10.00' } },
      { paidById: 'user-2', _sum: { amount: '10.00' } },
    ]);
    transaction.expenseShare.groupBy.mockResolvedValue([
      { userId: 'user-2', _sum: { amount: '10.00' } },
      { userId: 'user-3', _sum: { amount: '10.00' } },
    ]);
    transaction.settlement.groupBy
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);

    const result = await service.groupBalances('group-1', 'user-1');

    expect(result.suggestedSettlements).toEqual([
      { fromUserId: 'user-3', toUserId: 'user-1', amount: '10.00' },
    ]);
    expect(result.users.map(({ net }) => net)).toEqual([
      '10.00',
      '0.00',
      '-10.00',
    ]);
  });

  it('finds a minimum-transfer plan instead of using a longer greedy plan', async () => {
    const { service, transaction } = createService();
    transaction.group.findFirst.mockResolvedValue({
      id: 'group-1',
      name: 'Trip',
      currency: 'USD',
    });
    transaction.groupMember.findMany.mockResolvedValue(
      ['1', '2', '3', '4', '5'].map((suffix) => ({
        userId: `user-${suffix}`,
        user: {
          id: `user-${suffix}`,
          name: `Member ${suffix}`,
          email: null,
          avatarUrl: null,
        },
      })),
    );
    transaction.expense.groupBy.mockResolvedValue([
      { paidById: 'user-1', _sum: { amount: '1.00' } },
      { paidById: 'user-2', _sum: { amount: '2.00' } },
      { paidById: 'user-3', _sum: { amount: '2.00' } },
    ]);
    transaction.expenseShare.groupBy.mockResolvedValue([
      { userId: 'user-4', _sum: { amount: '2.00' } },
      { userId: 'user-5', _sum: { amount: '3.00' } },
    ]);
    transaction.settlement.groupBy
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);

    const result = await service.groupBalances('group-1', 'user-1');

    expect(result.suggestedSettlements).toHaveLength(3);
    expect(result.suggestedSettlements).toEqual(
      expect.arrayContaining([
        { fromUserId: 'user-5', toUserId: 'user-1', amount: '1.00' },
        { fromUserId: 'user-4', toUserId: 'user-2', amount: '2.00' },
        { fromUserId: 'user-5', toUserId: 'user-3', amount: '2.00' },
      ]),
    );
  });

  it('keeps the signed owed and owing totals separate by currency', async () => {
    const { service, transaction } = createService();
    transaction.groupMember.findMany.mockResolvedValue([
      {
        groupId: 'group-1',
        group: { name: 'Trip', currency: 'USD' },
      },
      {
        groupId: 'group-2',
        group: { name: 'Dinner', currency: 'USD' },
      },
      {
        groupId: 'group-3',
        group: { name: 'Holiday', currency: 'EUR' },
      },
    ]);
    transaction.expenseShare.groupBy
      .mockResolvedValueOnce([
        { groupId: 'group-1', _sum: { amount: '10.00' } },
        { groupId: 'group-2', _sum: { amount: '20.00' } },
      ])
      .mockResolvedValueOnce([
        { groupId: 'group-1', _sum: { amount: '60.00' } },
        { groupId: 'group-3', _sum: { amount: '30.00' } },
      ]);
    transaction.settlement.groupBy
      .mockResolvedValueOnce([
        { groupId: 'group-1', _sum: { amount: '10.00' } },
      ])
      .mockResolvedValueOnce([
        { groupId: 'group-1', _sum: { amount: '5.00' } },
      ]);

    await expect(service.userBalances('user-1')).resolves.toEqual({
      byCurrency: [
        { currency: 'EUR', owed: '30.00', owes: '0.00', net: '30.00' },
        { currency: 'USD', owed: '55.00', owes: '20.00', net: '35.00' },
      ],
      groups: [
        {
          groupId: 'group-1',
          groupName: 'Trip',
          currency: 'USD',
          owed: '55.00',
          owes: '0.00',
          net: '55.00',
        },
        {
          groupId: 'group-2',
          groupName: 'Dinner',
          currency: 'USD',
          owed: '0.00',
          owes: '20.00',
          net: '-20.00',
        },
        {
          groupId: 'group-3',
          groupName: 'Holiday',
          currency: 'EUR',
          owed: '30.00',
          owes: '0.00',
          net: '30.00',
        },
      ],
    });
    expect(transaction.expenseShare.groupBy).toHaveBeenNthCalledWith(1, {
      by: ['groupId'],
      where: {
        groupId: { in: ['group-1', 'group-2', 'group-3'] },
        userId: 'user-1',
        expense: { paidById: { not: 'user-1' } },
      },
      _sum: { amount: true },
    });
    expect(transaction.expenseShare.groupBy).toHaveBeenNthCalledWith(2, {
      by: ['groupId'],
      where: {
        groupId: { in: ['group-1', 'group-2', 'group-3'] },
        userId: { not: 'user-1' },
        expense: { paidById: 'user-1' },
      },
      _sum: { amount: true },
    });
  });

  it('returns total group expenses and an expense count', async () => {
    const { service, transaction } = createService();
    transaction.group.findFirst.mockResolvedValue({
      id: 'group-1',
      name: 'Trip',
      currency: 'USD',
    });
    transaction.expense.aggregate.mockResolvedValue({
      _sum: { amount: new Prisma.Decimal('125.50') },
      _count: { _all: 2 },
    });

    await expect(service.groupSpending('group-1', 'user-1')).resolves.toEqual({
      groupId: 'group-1',
      groupName: 'Trip',
      currency: 'USD',
      totalSpending: '125.50',
      expenseCount: 2,
    });
  });

  it('does not expose balances for a group the caller cannot access', async () => {
    const { service, transaction } = createService();
    transaction.group.findFirst.mockResolvedValue(null);

    await expect(
      service.groupBalances('group-1', 'user-1'),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(transaction.groupMember.findMany).not.toHaveBeenCalled();
  });
});
