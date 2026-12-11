import { Controller, Get, UseInterceptors } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { DemoTickInterceptor } from './demo-tick.interceptor.js';
import { DemoService, type DemoStatus } from './demo.service.js';

@ApiTags('Demonstração')
@Controller('demo')
@UseInterceptors(DemoTickInterceptor)
export class DemoController {
  constructor(private readonly demo: DemoService) {}

  @Get()
  @ApiOperation({ summary: 'Situação da demo: dia do último reset e horário do próximo pedido automático' })
  @ApiOkResponse({ description: 'serverNow, seedDate e nextOrderAt' })
  status(): Promise<DemoStatus> {
    return this.demo.status();
  }
}
