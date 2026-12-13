import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Query, UseInterceptors } from '@nestjs/common';
import { ApiBadRequestResponse, ApiNotFoundResponse, ApiOkResponse, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { STATIONS, type MenuItemDto, type Station } from '@kitchenflow/shared';
import { DemoTickInterceptor } from '../demo/demo-tick.interceptor.js';
import { ParseStationPipe } from '../orders/pipes.js';
import { UpdateAvailabilityDto } from './dto.js';
import { MenuService } from './menu.service.js';

@ApiTags('Cardápio')
@Controller('menu')
@UseInterceptors(DemoTickInterceptor)
export class MenuController {
  constructor(private readonly menu: MenuService) {}

  @Get()
  @ApiOperation({
    summary: 'Itens do cardápio, com estação, tempo-alvo de preparo e disponibilidade',
    description: 'Itens esgotados também vêm na lista, com available = false (o app mostra, mas não deixa pedir).',
  })
  @ApiQuery({ name: 'station', required: false, enum: STATIONS })
  @ApiOkResponse({ description: 'Lista de itens ordenada por estação e nome' })
  list(@Query('station', ParseStationPipe) station?: Station): Promise<MenuItemDto[]> {
    return this.menu.list(station);
  }

  @Patch(':id/availability')
  @ApiOperation({
    summary: 'Marca o item como esgotado ou disponível',
    description: 'Pedidos novos com item esgotado são recusados. Os pedidos que já estão na cozinha não mudam.',
  })
  @ApiOkResponse({ description: 'Item atualizado' })
  @ApiBadRequestResponse({ description: 'available ausente ou diferente de true/false' })
  @ApiNotFoundResponse({ description: 'Item não encontrado no cardápio' })
  setAvailability(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateAvailabilityDto): Promise<MenuItemDto> {
    return this.menu.setAvailability(id, dto.available);
  }
}
