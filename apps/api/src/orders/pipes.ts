import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';
import { ORDER_STATUSES, STATIONS, type OrderStatus, type Station } from '@kitchenflow/shared';

@Injectable()
export class ParseStationPipe implements PipeTransform<string | undefined, Station | undefined> {
  transform(value: string | undefined): Station | undefined {
    if (value === undefined || value === '') return undefined;
    if (!(STATIONS as readonly string[]).includes(value)) {
      throw new BadRequestException(`Estação inválida: ${value}. Use: ${STATIONS.join(', ')}`);
    }
    return value as Station;
  }
}

/** Aceita "novo,preparando" ou parâmetros repetidos. */
@Injectable()
export class ParseStatusListPipe implements PipeTransform<string | string[] | undefined, OrderStatus[] | undefined> {
  transform(value: string | string[] | undefined): OrderStatus[] | undefined {
    if (value === undefined || value === '') return undefined;
    const list = (Array.isArray(value) ? value : [value]).flatMap((v) => v.split(',')).map((v) => v.trim()).filter(Boolean);
    for (const s of list) {
      if (!(ORDER_STATUSES as readonly string[]).includes(s)) {
        throw new BadRequestException(`Status inválido: ${s}. Use: ${ORDER_STATUSES.join(', ')}`);
      }
    }
    return list as OrderStatus[];
  }
}
