import { Global, Module, type Provider } from '@nestjs/common';
import { RealtimeGateway } from './realtime.gateway.js';
import { RealtimeService } from './realtime.service.js';

/** Na Vercel (função serverless) não há conexão contínua: fica só o serviço, que ignora os avisos. */
const providers: Provider[] = process.env.VERCEL ? [RealtimeService] : [RealtimeService, RealtimeGateway];

@Global()
@Module({ providers, exports: [RealtimeService] })
export class RealtimeModule {}
