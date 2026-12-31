import { ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service.js';
import { SmsService } from '../sms/sms.service.js';
import { GroupsService } from './groups.service.js';
import { InvitesService } from './invites.service.js';

describe('InvitesService SMS invites', () => {
  const invite = {
    id: 'invite-id',
    groupId: 'group-id',
    createdById: 'creator-id',
    expiresAt: null,
    revokedAt: null,
    createdAt: new Date('2026-01-01T00:00:00Z'),
  };

  function createService(
    send = vi.fn().mockResolvedValue(undefined),
    config = new ConfigService({
      EXPO_DEV_SERVER_URL: 'exp://192.168.1.10:8081',
    }),
  ) {
    const createInvite = vi.fn().mockResolvedValue(invite);
    const revokeInvite = vi.fn().mockResolvedValue({ count: 1 });
    const findGroup = vi.fn().mockResolvedValue({ name: 'Weekend trip' });
    const prisma = {
      group: { findUnique: findGroup },
      groupInvite: { create: createInvite, updateMany: revokeInvite },
    } as unknown as PrismaService;
    const groups = {
      requireCreator: vi.fn().mockResolvedValue(undefined),
    } as unknown as GroupsService;
    const sms = {
      assertConfigured: vi.fn(),
      send,
    } as unknown as SmsService;
    return {
      service: new InvitesService(prisma, groups, sms, config),
      createInvite,
      revokeInvite,
      send,
      sms,
    };
  }

  it('normalizes and deduplicates selected contacts before sending', async () => {
    const { service, createInvite, send } = createService();

    const result = await service.sendSmsInvites('group-id', 'creator-id', {
      countryCode: 'IN',
      phoneNumbers: ['9876543210', '+919876543210'],
    });

    expect(createInvite).toHaveBeenCalledOnce();
    expect(send).toHaveBeenCalledWith(
      '+919876543210',
      expect.stringMatching(
        /exp:\/\/192\.168\.1\.10:8081\/--\/register-user\?groupId=group-id&token=[A-Za-z0-9_-]+/,
      ),
      'invite-id',
    );
    expect(result).toEqual({
      acceptedCount: 1,
      failedCount: 0,
      results: [
        {
          phoneNumber: '+919876543210',
          inviteId: 'invite-id',
          status: 'accepted',
        },
      ],
    });
  });

  it('revokes an invite when Twilio rejects its message', async () => {
    const { service, revokeInvite } = createService(
      vi
        .fn()
        .mockRejectedValue(
          new ServiceUnavailableException('Twilio request failed'),
        ),
    );

    const result = await service.sendSmsInvites('group-id', 'creator-id', {
      countryCode: 'IN',
      phoneNumbers: ['9876543210'],
    });

    expect(revokeInvite).toHaveBeenCalledWith({
      where: { id: 'invite-id', groupId: 'group-id', revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
    expect(result.failedCount).toBe(1);
    expect(result.results[0]).toMatchObject({
      phoneNumber: '+919876543210',
      status: 'failed',
      reason: 'Twilio request failed',
    });
  });

  it('rejects invalid numbers before creating invites', async () => {
    const { service, createInvite } = createService();

    await expect(
      service.sendSmsInvites('group-id', 'creator-id', {
        countryCode: 'IN',
        phoneNumbers: ['not a phone number'],
      }),
    ).rejects.toThrow('Invalid mobile number');
    expect(createInvite).not.toHaveBeenCalled();
  });

  it('requires an Expo development server URL before creating invites', async () => {
    const { service, createInvite, send } = createService(
      undefined,
      new ConfigService({}),
    );

    await expect(
      service.sendSmsInvites('group-id', 'creator-id', {
        countryCode: 'IN',
        phoneNumbers: ['9876543210'],
      }),
    ).rejects.toThrow('set EXPO_DEV_SERVER_URL');
    expect(createInvite).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });
});
