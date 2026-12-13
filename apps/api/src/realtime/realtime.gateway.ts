import { Logger, type OnModuleDestroy } from '@nestjs/common';
import { type OnGatewayConnection, type OnGatewayDisconnect, type OnGatewayInit, WebSocketGateway } from '@nestjs/websockets';
import { SOCKET_PATH } from '@kitchenflow/shared';
import type { Server } from 'socket.io';
import { DemoService } from '../demo/demo.service.js';
import { RealtimeService } from './realtime.service.js';

/** Com alguém conectado, a demo anda sozinha neste intervalo (sem precisar de consultas do app). */
export const DEMO_TICK_MS = 5_000;

/** Mesma regra de CORS da API HTTP (veja app.factory.ts). */
function corsOrigin(): true | string[] {
  const origin = process.env.CORS_ORIGIN?.trim();
  return !origin || origin === '*' ? true : origin.split(',').map((o) => o.trim());
}

/**
 * Servidor Socket.IO. Só é registrado quando a API roda como processo contínuo (Docker, local);
 * na Vercel ele fica de fora e o app usa a consulta periódica.
 */
@WebSocketGateway({ path: SOCKET_PATH, cors: { origin: corsOrigin() }, transports: ['websocket'] })
export class RealtimeGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect, OnModuleDestroy {
  private readonly logger = new Logger(RealtimeGateway.name);
  private ticker: ReturnType<typeof setInterval> | null = null;

  constructor(
    private readonly realtime: RealtimeService,
    private readonly demo: DemoService,
  ) {}

  afterInit(server: Server): void {
    this.realtime.attach(server);
    this.logger.log(`Tempo real ativo em ${SOCKET_PATH}`);
  }

  handleConnection(): void {
    // A demo só precisa andar enquanto alguém está olhando.
    if (!this.ticker) {
      this.ticker = setInterval(() => {
        this.demo.tick().catch((err: unknown) => this.logger.error(`Falha ao atualizar a demo: ${String(err)}`));
      }, DEMO_TICK_MS);
    }
  }

  handleDisconnect(): void {
    if (this.realtime.connectedClients === 0) this.stopTicker();
  }

  onModuleDestroy(): void {
    this.stopTicker();
  }

  private stopTicker(): void {
    if (this.ticker) clearInterval(this.ticker);
    this.ticker = null;
  }
}
