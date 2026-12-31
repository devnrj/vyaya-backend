import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Logger,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import type { AuthUser } from '../auth/auth.types.js';
import { ExpensesService } from './expenses.service.js';
import {
  cursorSchema,
  expenseSchema,
  idSchema,
  settlementSchema,
  type ExpenseInput,
  type SettlementInput,
} from './groups.schemas.js';

@Can.Anyone()
@Controller('groups/:groupId')
export class ExpensesController {
  private readonly logger = new Logger(ExpensesController.name);

  constructor(private readonly expenses: ExpensesService) {}

  @Get('expenses')
  list(
    @Param('groupId', { schema: idSchema }) groupId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.expenses.list(groupId, user.id);
  }

  @Get('expenses/mine')
  myExpenses(
    @Param('groupId', { schema: idSchema }) groupId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.expenses.myExpenses(groupId, user.id);
  }

  @Get('expenses/:expenseId')
  get(
    @Param('groupId', { schema: idSchema }) groupId: string,
    @Param('expenseId', { schema: idSchema }) expenseId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.expenses.get(groupId, expenseId, user.id);
  }

  @Post('expenses')
  create(
    @Param('groupId', { schema: idSchema }) groupId: string,
    @CurrentUser() user: AuthUser,
    @Body({ schema: expenseSchema }) input: ExpenseInput,
  ) {
    this.logger.debug('Expense creation requested', {
      groupId,
      actorId: user.id,
    });
    return this.expenses.create(groupId, user.id, input);
  }

  @Put('expenses/:expenseId')
  update(
    @Param('groupId', { schema: idSchema }) groupId: string,
    @Param('expenseId', { schema: idSchema }) expenseId: string,
    @CurrentUser() user: AuthUser,
    @Body({ schema: expenseSchema }) input: ExpenseInput,
  ) {
    return this.expenses.update(groupId, expenseId, user.id, input);
  }

  @Delete('expenses/:expenseId')
  @HttpCode(204)
  remove(
    @Param('groupId', { schema: idSchema }) groupId: string,
    @Param('expenseId', { schema: idSchema }) expenseId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.expenses.remove(groupId, expenseId, user.id);
  }

  @Get('settlements')
  settlements(
    @Param('groupId', { schema: idSchema }) groupId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.expenses.settlements(groupId, user.id);
  }

  @Post('settlements')
  createSettlement(
    @Param('groupId', { schema: idSchema }) groupId: string,
    @CurrentUser() user: AuthUser,
    @Body({ schema: settlementSchema }) input: SettlementInput,
  ) {
    return this.expenses.createSettlement(groupId, user.id, input);
  }

  @Delete('settlements/:settlementId')
  @HttpCode(204)
  removeSettlement(
    @Param('groupId', { schema: idSchema }) groupId: string,
    @Param('settlementId', { schema: idSchema }) settlementId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.expenses.removeSettlement(groupId, settlementId, user.id);
  }

  @Get('activities')
  activities(
    @Param('groupId', { schema: idSchema }) groupId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.expenses.activities(groupId, user.id);
  }
}
