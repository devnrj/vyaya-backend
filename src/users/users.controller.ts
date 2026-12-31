import { Body, Controller, Get, Patch } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { z } from 'zod';
import type { AuthUser } from '../auth/auth.types.js';
import { UsersService } from './users.service.js';

const updateUserSchema = z
  .strictObject({
    name: z.string().trim().min(1).max(200).optional(),
    avatarUrl: z.url().max(2048).nullable().optional(),
  })
  .refine(
    (value) => Object.keys(value).length > 0,
    'At least one field is required',
  );
type UpdateUser = z.infer<typeof updateUserSchema>;

@Can.Anyone()
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return user;
  }

  @Patch('me')
  update(
    @CurrentUser() user: AuthUser,
    @Body({ schema: updateUserSchema }) input: UpdateUser,
  ) {
    return this.users.update(user.id, input);
  }
}
