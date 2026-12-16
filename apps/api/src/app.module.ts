import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AccountsController } from './accounts/accounts.controller.js';
import { AccountsService } from './accounts/accounts.service.js';
import { buildDbOptions } from './database/db-options.js';
import { MenuItem } from './database/entities/menu-item.entity.js';
import { Order } from './database/entities/order.entity.js';
import { DemoModule } from './demo/demo.module.js';
import { HealthController } from './health/health.controller.js';
import { MenuController } from './menu/menu.controller.js';
import { MenuService } from './menu/menu.service.js';
import { OrdersController } from './orders/orders.controller.js';
import { OrdersService } from './orders/orders.service.js';
import { RealtimeModule } from './realtime/realtime.module.js';
import { ReportsController, ReportsService } from './reports/reports.controller.js';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      useFactory: () => ({
        ...buildDbOptions(),
        // Não insiste em reconectar no boot: em função serverless é melhor falhar rápido.
        retryAttempts: process.env.VERCEL ? 0 : 5,
        retryDelay: 2_000,
      }),
    }),
    TypeOrmModule.forFeature([MenuItem, Order]),
    DemoModule,
    RealtimeModule,
  ],
  controllers: [HealthController, MenuController, OrdersController, ReportsController, AccountsController],
  providers: [MenuService, OrdersService, ReportsService, AccountsService],
})
export class AppModule {}
