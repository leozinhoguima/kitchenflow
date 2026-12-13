import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query, UseInterceptors } from '@nestjs/common';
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
import { ORDER_STATUSES, STATIONS, type OrderDto, type OrderHistoryResponse, type OrderStatus, type OrdersResponse, type Station } from '@kitchenflow/shared';
import { DemoTickInterceptor } from '../demo/demo-tick.interceptor.js';
import { CancelOrderDto, CreateOrderDto, UpdateStatusDto } from './dto.js';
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
      'Use status=pronto para o painel de retirada. Entregues e cancelados (status=entregue,cancelado) ' +
      'vêm limitados aos 30 mais recentes.',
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

  @Get(':id/history')
  @ApiOperation({
    summary: 'Histórico do pedido',
    description:
      'Todas as mudanças de status, da criação até a etapa atual, em ordem cronológica. ' +
      'Cada evento traz o status anterior, o novo, o horário e quem fez a mudança (app ou cozinha virtual da demo).',
  })
  @ApiOkResponse({ description: '{ orderId, number, tableNumber, status, events[] }' })
  @ApiNotFoundResponse({ description: 'Pedido não encontrado' })
  history(@Param('id', ParseUUIDPipe) id: string): Promise<OrderHistoryResponse> {
    return this.orders.history(id);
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

  @Post(':id/cancel')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Cancela o pedido',
    description:
      'Só pedidos "novo" ou "preparando" podem ser cancelados (depois de pronto, a comida já foi feita). ' +
      'A justificativa é obrigatória e fica no pedido e no histórico.',
  })
  @ApiOkResponse({ description: 'Pedido cancelado' })
  @ApiBadRequestResponse({ description: 'Justificativa ausente, curta ou longa demais' })
  @ApiConflictResponse({ description: 'Pedido já pronto, entregue ou cancelado, ou alterado por outra pessoa' })
  @ApiNotFoundResponse({ description: 'Pedido não encontrado' })
  cancel(@Param('id', ParseUUIDPipe) id: string, @Body() dto: CancelOrderDto): Promise<OrderDto> {
    return this.orders.cancel(id, dto.reason);
  }
}
