import { Controller, Get, Query, UseInterceptors } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { InjectRepository } from '@nestjs/typeorm';
import { STATIONS, type MenuItemDto, type Station } from '@kitchenflow/shared';
import { Repository } from 'typeorm';
import { MenuItem } from '../database/entities/menu-item.entity.js';
import { DemoTickInterceptor } from '../demo/demo-tick.interceptor.js';
import { ParseStationPipe } from '../orders/pipes.js';

export function toMenuItemDto(m: MenuItem): MenuItemDto {
  return {
    id: m.id,
    name: m.name,
    description: m.description,
    station: m.station,
    targetMinutes: m.targetMinutes,
    priceCents: m.priceCents,
  };
}

@ApiTags('Cardápio')
@Controller('menu')
@UseInterceptors(DemoTickInterceptor)
export class MenuController {
  constructor(@InjectRepository(MenuItem) private readonly menu: Repository<MenuItem>) {}

  @Get()
  @ApiOperation({ summary: 'Itens ativos do cardápio, com estação e tempo-alvo de preparo' })
  @ApiQuery({ name: 'station', required: false, enum: STATIONS })
  @ApiOkResponse({ description: 'Lista de itens ordenada por estação e nome' })
  async list(@Query('station', ParseStationPipe) station?: Station): Promise<MenuItemDto[]> {
    const items = await this.menu.find({
      where: { active: true, ...(station ? { station } : {}) },
      order: { station: 'ASC', name: 'ASC' },
    });
    // Ordena pela ordem oficial das estações (chapa, fritura, saladas, bebidas, sobremesas).
    items.sort((a, b) => STATIONS.indexOf(a.station) - STATIONS.indexOf(b.station) || a.name.localeCompare(b.name, 'pt-BR'));
    return items.map(toMenuItemDto);
  }
}
