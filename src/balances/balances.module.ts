import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { BalancesController } from './balances.controller.js';
import { BalancesService } from './balances.service.js';

@Module({
  imports: [PrismaModule],
  controllers: [BalancesController],
  providers: [BalancesService],
})
export class BalancesModule {}
