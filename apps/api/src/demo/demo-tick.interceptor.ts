import { CallHandler, ExecutionContext, Injectable, Logger, NestInterceptor } from '@nestjs/common';
import { from, Observable, switchMap } from 'rxjs';
import { DemoService } from './demo.service.js';

/** Antes de responder, deixa a demo em dia (reset diário, pedidos novos e cozinha virtual). */
@Injectable()
export class DemoTickInterceptor implements NestInterceptor {
  private readonly logger = new Logger(DemoTickInterceptor.name);

  constructor(private readonly demo: DemoService) {}

  intercept(_context: ExecutionContext, next: CallHandler): Observable<unknown> {
    return from(
      this.demo.tick().catch((err: unknown) => {
        // Uma falha na demo não deve derrubar a leitura dos pedidos.
        this.logger.error(`Falha ao atualizar a demo: ${err instanceof Error ? err.stack : String(err)}`);
      }),
    ).pipe(switchMap(() => next.handle()));
  }
}
