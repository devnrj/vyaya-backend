import { Controller, Get, Param } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import type { AuthUser } from '../auth/auth.types.js';
import { idSchema } from '../groups/groups.schemas.js';
import { BalancesService } from './balances.service.js';

@Can.Anyone()
@Controller()
export class BalancesController {
  constructor(private readonly balances: BalancesService) {}

  @Get('users/me/balances')
  userBalances(@CurrentUser() user: AuthUser) {
    return this.balances.userBalances(user.id);
  }

  @Get('groups/:groupId/balances')
  groupBalances(
    @Param('groupId', { schema: idSchema }) groupId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.balances.groupBalances(groupId, user.id);
  }

  @Get('groups/:groupId/spending')
  groupSpending(
    @Param('groupId', { schema: idSchema }) groupId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.balances.groupSpending(groupId, user.id);
  }
}
