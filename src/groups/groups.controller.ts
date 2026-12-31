import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import type { AuthUser } from '../auth/auth.types.js';
import { GroupsService } from './groups.service.js';
import {
  addMemberSchema,
  createGroupSchema,
  cursorSchema,
  idSchema,
  updateGroupSchema,
  type AddMemberInput,
  type CreateGroupInput,
  type UpdateGroupInput,
} from './groups.schemas.js';

@Can.Anyone()
@Controller('groups')
export class GroupsController {
  constructor(private readonly groups: GroupsService) {}

  @Post()
  create(
    @CurrentUser() user: AuthUser,
    @Body({ schema: createGroupSchema }) input: CreateGroupInput,
  ) {
    return this.groups.create(user.id, input);
  }

  @Get()
  list(
    @CurrentUser() user: AuthUser
  ) {
    return this.groups.list(user.id);
  }

  @Get(':groupId')
  get(
    @Param('groupId', { schema: idSchema }) groupId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.groups.get(groupId, user.id);
  }

  @Patch(':groupId')
  update(
    @Param('groupId', { schema: idSchema }) groupId: string,
    @CurrentUser() user: AuthUser,
    @Body({ schema: updateGroupSchema }) input: UpdateGroupInput,
  ) {
    return this.groups.update(groupId, user.id, input);
  }

  @Delete(':groupId')
  @HttpCode(204)
  remove(
    @Param('groupId', { schema: idSchema }) groupId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.groups.remove(groupId, user.id);
  }

  @Get(':groupId/members')
  members(
    @Param('groupId', { schema: idSchema }) groupId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.groups.members(groupId, user.id);
  }

  @Post(':groupId/members')
  addMember(
    @Param('groupId', { schema: idSchema }) groupId: string,
    @CurrentUser() user: AuthUser,
    @Body({ schema: addMemberSchema }) input: AddMemberInput,
  ) {
    return this.groups.addMember(groupId, user.id, input.userId);
  }

  @Delete(':groupId/members/:userId')
  @HttpCode(204)
  removeMember(
    @Param('groupId', { schema: idSchema }) groupId: string,
    @Param('userId', { schema: idSchema }) userId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.groups.removeMember(groupId, user.id, userId);
  }
}
