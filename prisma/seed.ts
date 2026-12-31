import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';

const connectionString = process.env.DATABASE_URL;
if (!connectionString?.trim()) {
  throw new Error('DATABASE_URL must be set to seed the database');
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }),
});

const demoUsers = [
  { name: 'Alex Morgan', email: 'alex@vyaya.test' },
  { name: 'Sam Taylor', email: 'sam@vyaya.test' },
  { name: 'Jordan Lee', email: 'jordan@vyaya.test' },
  { name: 'Casey Patel', email: 'casey@vyaya.test' },
  { name: 'Riley Chen', email: 'riley@vyaya.test' },
];
const demoGroupId = '00000000-0000-4000-8000-000000000001';

try {
  await prisma.$transaction(async (tx) => {
    const users: { id: string }[] = [];
    for (const user of demoUsers) {
      users.push(
        await tx.user.upsert({
          where: { email: user.email },
          create: user,
          update: { name: user.name },
        }),
      );
    }

    await tx.group.upsert({
      where: { id: demoGroupId },
      create: {
        id: demoGroupId,
        name: 'Vyaya Demo Group',
        currency: 'USD',
        createdById: users[0].id,
      },
      update: {
        name: 'Vyaya Demo Group',
        currency: 'USD',
        createdById: users[0].id,
      },
    });

    for (const user of users) {
      await tx.groupMember.upsert({
        where: {
          groupId_userId: { groupId: demoGroupId, userId: user.id },
        },
        create: { groupId: demoGroupId, userId: user.id },
        update: {},
      });
    }
  });

  console.log(`Seeded ${demoUsers.length} users into Vyaya Demo Group.`);
} finally {
  await prisma.$disconnect();
}
