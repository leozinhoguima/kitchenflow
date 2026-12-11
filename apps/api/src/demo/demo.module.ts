import { Global, Module } from '@nestjs/common';
import { DemoTickInterceptor } from './demo-tick.interceptor.js';
import { DemoController } from './demo.controller.js';
import { DemoService } from './demo.service.js';

@Global()
@Module({
  controllers: [DemoController],
  providers: [DemoService, DemoTickInterceptor],
  exports: [DemoService, DemoTickInterceptor],
})
export class DemoModule {}
