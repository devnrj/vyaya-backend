import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { GroupsController } from './groups.controller.js';
import { GroupsService } from './groups.service.js';
import { ExpensesController } from './expenses.controller.js';
import { ExpensesService } from './expenses.service.js';
import { ExpensesRepository } from './expenses.repository.js';
import { InvitesController } from './invites.controller.js';
import { InvitesService } from './invites.service.js';
import { SmsModule } from '../sms/sms.module.js';

@Module({
  imports: [PrismaModule, SmsModule],
  controllers: [GroupsController, ExpensesController, InvitesController],
  providers: [
    GroupsService,
    ExpensesRepository,
    ExpensesService,
    InvitesService,
  ],
})
export class GroupsModule {}
