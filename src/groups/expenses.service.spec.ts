import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ExpensesRepository } from './expenses.repository.js';
import { ExpensesService } from './expenses.service.js';
import { GroupsService } from './groups.service.js';

describe('ExpensesService', () => {
  it('lists only expenses the user paid or has a share in and returns their balance', async () => {
    const findMany = vi.fn().mockResolvedValue([
      {
        id: 'expense-1',
        paidById: 'user-1',
        amount: new Prisma.Decimal('100.00'),
        shares: [
          { userId: 'user-1', amount: new Prisma.Decimal('40.00') },
          { userId: 'user-2', amount: new Prisma.Decimal('60.00') },
        ],
      },
      {
        id: 'expense-2',
        paidById: 'user-2',
        amount: new Prisma.Decimal('30.00'),
        shares: [{ userId: 'user-1', amount: new Prisma.Decimal('30.00') }],
      },
      {
        id: 'expense-3',
        paidById: 'user-1',
        amount: new Prisma.Decimal('25.00'),
        shares: [{ userId: 'user-1', amount: new Prisma.Decimal('25.00') }],
      },
    ]);
    const prisma = {
      expense: { findMany },
    } as unknown as PrismaService;
    const requireMember = vi.fn().mockResolvedValue(undefined);
    const groups = { requireMember } as unknown as GroupsService;
    const repository = {} as ExpensesRepository;
    const service = new ExpensesService(prisma, groups, repository);

    await expect(service.myExpenses('group-1', 'user-1')).resolves.toEqual([
      expect.objectContaining({
        id: 'expense-1',
        userBalance: { owed: '60.00', owes: '0.00', net: '60.00' },
      }),
      expect.objectContaining({
        id: 'expense-2',
        userBalance: { owed: '0.00', owes: '30.00', net: '-30.00' },
      }),
      expect.objectContaining({
        id: 'expense-3',
        userBalance: { owed: '0.00', owes: '0.00', net: '0.00' },
      }),
    ]);

    expect(requireMember).toHaveBeenCalledWith('group-1', 'user-1');
    expect(findMany).toHaveBeenCalledWith({
      where: {
        groupId: 'group-1',
        OR: [
          { paidById: 'user-1' },
          { shares: { some: { userId: 'user-1' } } },
        ],
      },
      include: { shares: true },
      orderBy: { id: 'asc' },
      take: 100,
    });
  });
});
