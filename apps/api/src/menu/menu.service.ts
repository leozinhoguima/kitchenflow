import { Injectable, NotFoundException, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { STATIONS, type MenuItemDto, type Station } from '@kitchenflow/shared';
import { Repository } from 'typeorm';
import { MenuItem } from '../database/entities/menu-item.entity.js';
import { RealtimeService } from '../realtime/realtime.service.js';

export function toMenuItemDto(m: MenuItem): MenuItemDto {
  return {
    id: m.id,
    name: m.name,
    description: m.description,
    station: m.station,
    targetMinutes: m.targetMinutes,
    priceCents: m.priceCents,
    available: m.available,
  };
}

@Injectable()
export class MenuService {
  constructor(
    @InjectRepository(MenuItem) private readonly menu: Repository<MenuItem>,
    @Optional() private readonly realtime?: RealtimeService,
  ) {}

  /** Itens do cardápio (inclusive os esgotados, marcados com available = false). */
  async list(station?: Station): Promise<MenuItemDto[]> {
    const items = await this.menu.find({ where: { active: true, ...(station ? { station } : {}) } });
    // Ordena pela ordem oficial das estações (chapa, fritura, saladas, bebidas, sobremesas).
    items.sort((a, b) => STATIONS.indexOf(a.station) - STATIONS.indexOf(b.station) || a.name.localeCompare(b.name, 'pt-BR'));
    return items.map(toMenuItemDto);
  }

  /** Marca o item como esgotado (false) ou disponível de novo (true). Repetir o mesmo valor não muda nada. */
  async setAvailability(id: string, available: boolean): Promise<MenuItemDto> {
    // UPDATE ... RETURNING: um comando só, sem ler antes (dois aparelhos ao mesmo tempo ficam com o último valor).
    const [rows] = await this.menu.query(
      `UPDATE menu_items SET available = $1 WHERE id = $2 AND active RETURNING id`,
      [available, id],
    );
    if (!rows?.length) throw new NotFoundException('Item não encontrado no cardápio');
    const item = toMenuItemDto(await this.menu.findOneByOrFail({ id }));
    this.realtime?.menuUpdated(item);
    return item;
  }
}
