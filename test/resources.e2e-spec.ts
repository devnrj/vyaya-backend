import { INestApplication } from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';

describe.skipIf(!process.env.TEST_DATABASE_URL)(
  'Resource API (PostgreSQL)',
  () => {
    let app: INestApplication;

    beforeAll(async () => {
      vi.stubEnv('DATABASE_URL', process.env.TEST_DATABASE_URL!);
      vi.stubEnv('JWT_SECRET', 'a-test-secret-that-is-at-least-32-bytes');
      const module = await Test.createTestingModule({ imports: [AppModule] })
        .overrideProvider(PasswordHasher)
        .useValue(new PasswordHasher({ logN: 10 }))
        .compile();
      app = module.createNestApplication();
      await app.init();
    });

    afterAll(async () => {
      await app.close();
      vi.unstubAllEnvs();
    });

    it('protects groups and records expenses, settlements and invites', async () => {
      const server = app.getHttpServer();
      const suffix = Date.now().toString();
      const password = 'a-long-test-password';
      const register = async (name: string) => {
        const email = `${name}-${suffix}@example.test`;
        const created = await request(server)
          .post('/auth/register')
          .send({ name, email, password })
          .expect(201);
        expect(created.body.passwordHash).toBeUndefined();
        const login = await request(server)
          .post('/auth/login')
          .send({ email, password })
          .expect(200);
        return {
          id: String(created.body.id),
          token: String(login.body.accessToken),
        };
      };

      await request(server).get('/groups').expect(401);
      const creator = await register('creator');
      const member = await register('member');
      const outsider = await register('outsider');
      const nonParticipant = await register('non-participant');
      await request(server)
        .post('/auth/login')
        .send({
          email: `creator-${suffix}@example.test`,
          password: 'wrong-password',
        })
        .expect(401);

      const group = await request(server)
        .post('/groups')
        .auth(creator.token, { type: 'bearer' })
        .send({ name: 'Trip', currency: 'USD' })
        .expect(201);
      const groupId = String(group.body.id);
      await request(server)
        .post(`/groups/${groupId}/members`)
        .auth(creator.token, { type: 'bearer' })
        .send({ userId: nonParticipant.id })
        .expect(201);
      await request(server)
        .get(`/groups/${groupId}`)
        .auth(outsider.token, { type: 'bearer' })
        .expect(404);
      const laterGroups = await request(server)
        .get(`/groups?after=${groupId}`)
        .auth(creator.token, { type: 'bearer' })
        .expect(200);
      expect(laterGroups.body).toEqual([]);

      const invite = await request(server)
        .post(`/groups/${groupId}/invites`)
        .auth(creator.token, { type: 'bearer' })
        .send({})
        .expect(201);
      expect(invite.body.tokenHash).toBeUndefined();
      await request(server)
        .post('/invites/redeem')
        .auth(member.token, { type: 'bearer' })
        .send({ token: invite.body.token })
        .expect(200);
      await request(server)
        .post('/invites/redeem')
        .auth(outsider.token, { type: 'bearer' })
        .send({ token: invite.body.token })
        .expect(404);
      await request(server)
        .patch(`/groups/${groupId}`)
        .auth(member.token, { type: 'bearer' })
        .send({ name: 'No' })
        .expect(403);

      const expense = {
        name: 'Dinner',
        paidById: creator.id,
        amount: '10.00',
        shares: [
          { userId: creator.id, amount: '4.00' },
          { userId: member.id, amount: '6.00' },
        ],
      };
      await request(server)
        .post(`/groups/${groupId}/expenses`)
        .auth(creator.token, { type: 'bearer' })
        .send({ ...expense, amount: '11.00' })
        .expect(400);
      await request(server)
        .post(`/groups/${groupId}/expenses`)
        .auth(member.token, { type: 'bearer' })
        .send(expense)
        .expect(403);
      const createdExpense = await request(server)
        .post(`/groups/${groupId}/expenses`)
        .auth(creator.token, { type: 'bearer' })
        .send(expense)
        .expect(201);
      expect(createdExpense.body.shares).toHaveLength(2);
      const actualShares = (
        createdExpense.body.shares as {
          userId: string;
          amount: string;
        }[]
      )
        .map(({ userId, amount }) => [userId, Number(amount)] as const)
        .sort(([left], [right]) => left.localeCompare(right));
      expect(actualShares).toEqual([
        [creator.id, 4],
        [member.id, 6],
      ]);
      await request(server)
        .post(`/groups/${groupId}/expenses`)
        .auth(creator.token, { type: 'bearer' })
        .send({
          ...expense,
          shares: [{ userId: outsider.id, amount: '10.00' }],
        })
        .expect(400);
      await request(server)
        .put(`/groups/${groupId}/expenses/${createdExpense.body.id}`)
        .auth(creator.token, { type: 'bearer' })
        .send({
          ...expense,
          shares: [
            { userId: creator.id, amount: '5.00' },
            { userId: member.id, amount: '5.00' },
          ],
        })
        .expect(200);
      await request(server)
        .put(`/groups/${groupId}/expenses/${createdExpense.body.id}`)
        .auth(creator.token, { type: 'bearer' })
        .send({
          ...expense,
          shares: [{ userId: outsider.id, amount: '10.00' }],
        })
        .expect(400);
      const savedExpense = await request(server)
        .get(`/groups/${groupId}/expenses/${createdExpense.body.id}`)
        .auth(member.token, { type: 'bearer' })
        .expect(200);
      expect(savedExpense.body.shares).toHaveLength(2);
      await request(server)
        .delete(`/groups/${groupId}/expenses/${createdExpense.body.id}`)
        .auth(creator.token, { type: 'bearer' })
        .expect(409);
      await request(server)
        .post(`/groups/${groupId}/settlements`)
        .auth(creator.token, { type: 'bearer' })
        .send({ fromUserId: member.id, toUserId: creator.id, amount: '6.00' })
        .expect(201);
      await request(server)
        .get(`/groups/${groupId}/activities`)
        .auth(member.token, { type: 'bearer' })
        .expect(200);
      await request(server)
        .delete(`/groups/${groupId}/members/${member.id}`)
        .auth(creator.token, { type: 'bearer' })
        .expect(409);
      await request(server)
        .delete(`/groups/${groupId}`)
        .auth(creator.token, { type: 'bearer' })
        .expect(409);
    });
  },
);
