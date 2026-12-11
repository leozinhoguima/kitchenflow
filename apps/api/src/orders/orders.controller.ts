import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseInterceptors } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { ORDER_STATUSES, STATIONS, type OrderDto, type OrderStatus, type OrdersResponse, type Station } from '@kitchenflow/shared';
import { DemoTickInterceptor } from '../demo/demo-tick.interceptor.js';
import { CreateOrderDto, UpdateStatusDto } from './dto.js';
import { OrdersService } from './orders.service.js';
import { ParseStationPipe, ParseStatusListPipe } from './pipes.js';

@ApiTags('Pedidos')
@Controller('orders')
@UseInterceptors(DemoTickInterceptor)
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Get()
  @ApiOperation({
    summary: 'Fila de pedidos',
    description:
      'Sem filtro, devolve os pedidos ativos (novo, preparando, pronto) do mais antigo para o mais novo. ' +
      'Cada pedido traz o tempo decorrido e a situação (no_prazo, atencao, atrasado) calculados no servidor. ' +
      'Use status=pronto para o painel de retirada.',
  })
  @ApiQuery({ name: 'status', required: false, description: `Lista separada por vírgula: ${ORDER_STATUSES.join(', ')}` })
  @ApiQuery({ name: 'station', required: false, enum: STATIONS, description: 'Só pedidos com algum item desta estação' })
  @ApiOkResponse({ description: '{ serverNow, orders[] }' })
  list(
    @Query('status', ParseStatusListPipe) status?: OrderStatus[],
    @Query('station', ParseStationPipe) station?: Station,
  ): Promise<OrdersResponse> {
    return this.orders.list(status, station);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Detalhe de um pedido' })
  @ApiNotFoundResponse({ description: 'Pedido não encontrado' })
  get(@Param('id', ParseUUIDPipe) id: string): Promise<OrderDto> {
    return this.orders.get(id);
  }

  @Post()
  @ApiOperation({ summary: 'Lança um pedido (tela do Salão)' })
  @ApiCreatedResponse({ description: 'Pedido criado com status "novo"' })
  @ApiBadRequestResponse({ description: 'Dados inválidos ou item fora do cardápio' })
  create(@Body() dto: CreateOrderDto): Promise<OrderDto> {
    return this.orders.create(dto);
  }

  @Patch(':id/status')
  @ApiOperation({ summary: 'Avança o status do pedido (novo → preparando → pronto → entregue)' })
  @ApiOkResponse({ description: 'Pedido atualizado' })
  @ApiConflictResponse({ description: 'Passo fora de ordem ou pedido alterado por outra pessoa' })
  @ApiNotFoundResponse({ description: 'Pedido não encontrado' })
  updateStatus(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateStatusDto): Promise<OrderDto> {
    return this.orders.updateStatus(id, dto.status);
  }
}
