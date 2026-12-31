import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { Throttle } from '@nestjs/throttler';
import type { AuthUser } from '../auth/auth.types.js';
import {
  cursorSchema,
  idSchema,
  inviteSchema,
  redeemInviteSchema,
  smsInviteSchema,
  type InviteInput,
  type RedeemInviteInput,
  type SmsInviteInput,
} from './groups.schemas.js';
import { InvitesService } from './invites.service.js';

@Can.Anyone()
@Controller()
export class InvitesController {
  constructor(private readonly invites: InvitesService) {}

  @Get('groups/:groupId/invites')
  list(
    @Param('groupId', { schema: idSchema }) groupId: string,
    @CurrentUser() user: AuthUser,
    @Query('after', { schema: cursorSchema }) after?: string,
  ) {
    return this.invites.list(groupId, user.id, after);
  }

  @Post('groups/:groupId/invites')
  create(
    @Param('groupId', { schema: idSchema }) groupId: string,
    @CurrentUser() user: AuthUser,
    @Body({ schema: inviteSchema }) input: InviteInput,
  ) {
    return this.invites.create(groupId, user.id, input);
  }

  @Post('groups/:groupId/invites/sms')
  @HttpCode(HttpStatus.MULTI_STATUS)
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  sendSmsInvites(
    @Param('groupId', { schema: idSchema }) groupId: string,
    @CurrentUser() user: AuthUser,
    @Body({ schema: smsInviteSchema }) input: SmsInviteInput,
  ) {
    return this.invites.sendSmsInvites(groupId, user.id, input);
  }

  @Delete('groups/:groupId/invites/:inviteId')
  @HttpCode(204)
  revoke(
    @Param('groupId', { schema: idSchema }) groupId: string,
    @Param('inviteId', { schema: idSchema }) inviteId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.invites.revoke(groupId, inviteId, user.id);
  }

  @Post('invites/redeem')
  @HttpCode(200)
  redeem(
    @CurrentUser() user: AuthUser,
    @Body({ schema: redeemInviteSchema }) input: RedeemInviteInput,
  ) {
    return this.invites.redeem(input.token, user.id);
  }
}
