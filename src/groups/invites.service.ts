import {
  BadRequestException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, randomBytes } from 'node:crypto';
import {
  getCountries,
  parsePhoneNumberFromString,
  type CountryCode,
} from 'libphonenumber-js';
import { PrismaService } from '../prisma/prisma.service.js';
import { SmsService } from '../sms/sms.service.js';
import { GroupsService } from './groups.service.js';
import type { InviteInput, SmsInviteInput } from './groups.schemas.js';

const supportedCountryCodes = new Set<string>(getCountries());

const inviteSelect = {
  id: true,
  groupId: true,
  createdById: true,
  expiresAt: true,
  revokedAt: true,
  createdAt: true,
} as const;

@Injectable()
export class InvitesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly groups: GroupsService,
    private readonly sms: SmsService,
    private readonly config: ConfigService,
  ) {}

  async list(groupId: string, userId: string, after?: string) {
    await this.groups.requireCreator(groupId, userId);
    return this.prisma.groupInvite.findMany({
      where: {
        groupId,
        id: after ? { gt: after } : undefined,
        group: { createdById: userId },
      },
      select: inviteSelect,
      orderBy: { id: 'asc' },
      take: 100,
    });
  }

  async create(groupId: string, userId: string, input: InviteInput) {
    const expiresAt = this.getExpiry(input.expiresAt);
    await this.groups.requireCreator(groupId, userId);
    return this.createInvite(groupId, userId, expiresAt);
  }

  async sendSmsInvites(
    groupId: string,
    userId: string,
    input: SmsInviteInput,
  ) {
    const expiresAt = this.getExpiry(input.expiresAt);
    await this.groups.requireCreator(groupId, userId);
    const group = await this.prisma.group.findUnique({
      where: { id: groupId },
      select: { name: true },
    });
    if (!group) throw new NotFoundException('Group not found');

    const countryCode = this.getCountryCode(input.countryCode);
    const phoneNumbers = [
      ...new Set(
        input.phoneNumbers.map((phoneNumber) =>
          this.normalizePhoneNumber(phoneNumber, countryCode),
        ),
      ),
    ];
    const inviteLinkBaseUrl = this.getInviteLinkBaseUrl();
    this.sms.assertConfigured();

    const results: Array<{
      phoneNumber: string;
      inviteId: string;
      status: 'accepted' | 'failed';
      reason?: string;
    }> = [];
    for (const phoneNumber of phoneNumbers) {
      const invite = await this.createInvite(groupId, userId, expiresAt);
      const inviteUrl = new URL('/--/register-user', inviteLinkBaseUrl);
      inviteUrl.searchParams.set('groupId', groupId);
      inviteUrl.searchParams.set('token', invite.token);
      const message = `You've been invited to join ${group.name} on Vyaya. Tap to register and join group ${groupId}: ${inviteUrl.toString()}`;
      try {
        await this.sms.send(phoneNumber, message, invite.id);
        results.push({
          phoneNumber,
          inviteId: invite.id,
          status: 'accepted',
        });
      } catch (error) {
        if (!(error instanceof ServiceUnavailableException)) throw error;
        await this.prisma.groupInvite.updateMany({
          where: { id: invite.id, groupId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        results.push({
          phoneNumber,
          inviteId: invite.id,
          status: 'failed',
          reason: error.message,
        });
      }
    }

    return {
      acceptedCount: results.filter(({ status }) => status === 'accepted')
        .length,
      failedCount: results.filter(({ status }) => status === 'failed').length,
      results,
    };
  }

  async revoke(groupId: string, inviteId: string, userId: string) {
    await this.groups.requireCreator(groupId, userId);
    const result = await this.prisma.groupInvite.updateMany({
      where: { id: inviteId, groupId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (!result.count) throw new NotFoundException('Active invite not found');
  }

  async redeem(token: string, userId: string) {
    const tokenHash = createHash('sha256').update(token).digest('hex');
    return this.prisma.$transaction(async (tx) => {
      const now = new Date();
      const updated = await tx.groupInvite.updateMany({
        where: {
          tokenHash,
          revokedAt: null,
          OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
        },
        data: { revokedAt: now },
      });
      if (!updated.count)
        throw new NotFoundException('Invite is invalid or expired');
      const invite = await tx.groupInvite.findUniqueOrThrow({
        where: { tokenHash },
      });
      await tx.groupMember.create({
        data: { groupId: invite.groupId, userId },
      });
      await tx.activity.create({
        data: {
          groupId: invite.groupId,
          actorId: userId,
          type: 'MEMBER_JOINED',
        },
      });
      return { groupId: invite.groupId };
    });
  }

  private getExpiry(value?: string) {
    const expiresAt = value ? new Date(value) : null;
    if (expiresAt && expiresAt <= new Date()) {
      throw new BadRequestException('Expiry must be in the future');
    }
    return expiresAt;
  }

  private getInviteLinkBaseUrl() {
    const value = this.config.get<string>('EXPO_DEV_SERVER_URL')?.trim();
    if (!value) {
      throw new ServiceUnavailableException(
        'Expo invite links are not configured; set EXPO_DEV_SERVER_URL',
      );
    }

    let url: URL;
    try {
      url = new URL(value);
    } catch (error) {
      throw new ServiceUnavailableException(
        'EXPO_DEV_SERVER_URL must be an Expo URL like exp://host:port',
        { cause: error },
      );
    }

    if (
      url.protocol !== 'exp:' ||
      !url.hostname ||
      !url.port ||
      url.username ||
      url.password ||
      (url.pathname !== '' && url.pathname !== '/') ||
      url.search ||
      url.hash
    ) {
      throw new ServiceUnavailableException(
        'EXPO_DEV_SERVER_URL must be an Expo URL like exp://host:port',
      );
    }
    return url;
  }

  private async createInvite(
    groupId: string,
    userId: string,
    expiresAt: Date | null,
  ) {
    const token = randomBytes(32).toString('base64url');
    const tokenHash = createHash('sha256').update(token).digest('hex');
    const invite = await this.prisma.groupInvite.create({
      data: { groupId, createdById: userId, tokenHash, expiresAt },
      select: inviteSelect,
    });
    return { ...invite, token };
  }

  private getCountryCode(value: string): CountryCode {
    if (!supportedCountryCodes.has(value)) {
      throw new BadRequestException('Unsupported ISO 3166-1 alpha-2 country');
    }
    return value as CountryCode;
  }

  private normalizePhoneNumber(phoneNumber: string, countryCode: CountryCode) {
    const parsed = parsePhoneNumberFromString(phoneNumber, countryCode);
    if (!parsed?.isValid() || parsed.ext) {
      throw new BadRequestException(
        `Invalid mobile number for country ${countryCode}`,
      );
    }
    return parsed.number;
  }
}
