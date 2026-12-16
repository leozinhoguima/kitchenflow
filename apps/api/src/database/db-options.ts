import type { DataSourceOptions } from 'typeorm';
import { AccountPayment } from './entities/account-payment.entity.js';
import { Account } from './entities/account.entity.js';
import { DemoState } from './entities/demo-state.entity.js';
import { MenuItem } from './entities/menu-item.entity.js';
import { OrderEvent } from './entities/order-event.entity.js';
import { OrderItem } from './entities/order-item.entity.js';
import { Order } from './entities/order.entity.js';
import { Init1765497600000 } from './migrations/1765497600000-Init.js';
import { DemoAutomation1765584000000 } from './migrations/1765584000000-DemoAutomation.js';
import { OrderEvents1765670400000 } from './migrations/1765670400000-OrderEvents.js';
import { CancelOrders1765756800000 } from './migrations/1765756800000-CancelOrders.js';
import { MenuAvailability1765843200000 } from './migrations/1765843200000-MenuAvailability.js';
import { Accounts1765929600000 } from './migrations/1765929600000-Accounts.js';
import { AccountAwaitingDelivery1766016000000 } from './migrations/1766016000000-AccountAwaitingDelivery.js';

/**
 * Configuração única do banco, usada pela aplicação e pela CLI de migrations.
 * Entidades e migrations são importadas explicitamente (sem glob de arquivos),
 * o que funciona igual no Docker e empacotado numa Vercel Function.
 */
export function buildDbOptions(): DataSourceOptions {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error('DATABASE_URL não definida');
  }
  const isServerless = Boolean(process.env.VERCEL);
  return {
    type: 'postgres',
    url,
    entities: [MenuItem, Order, OrderItem, OrderEvent, DemoState, Account, AccountPayment],
    migrations: [Init1765497600000, DemoAutomation1765584000000, OrderEvents1765670400000, CancelOrders1765756800000, MenuAvailability1765843200000, Accounts1765929600000, AccountAwaitingDelivery1766016000000],
    synchronize: false,
    migrationsRun: false,
    logging: ['error'],
    extra: {
      // Em função serverless cada instância usa poucas conexões; o Neon faz o pooling.
      max: isServerless ? 2 : 10,
      idleTimeoutMillis: isServerless ? 5_000 : 30_000,
      connectionTimeoutMillis: 5_000,
    },
  };
}
