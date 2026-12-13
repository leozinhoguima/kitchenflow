import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CANCEL_REASON_MAX, CANCEL_REASON_MIN, ORDER_STATUSES, type OrderStatus } from '@kitchenflow/shared';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

/** Status que dá para alcançar avançando o pedido (cancelar tem rota própria, com justificativa). */
const ADVANCE_STATUSES = ORDER_STATUSES.filter((s) => s !== 'cancelado');

export class CreateOrderItemDto {
  @ApiProperty({ format: 'uuid', description: 'ID do item do cardápio' })
  @IsUUID('all', { message: 'menuItemId deve ser um ID válido do cardápio' })
  menuItemId: string;

  @ApiProperty({ minimum: 1, maximum: 20, default: 1 })
  @Type(() => Number)
  @IsInt({ message: 'A quantidade deve ser um número inteiro' })
  @Min(1, { message: 'A quantidade mínima é 1' })
  @Max(20, { message: 'A quantidade máxima por item é 20' })
  quantity: number;

  @ApiPropertyOptional({ maxLength: 120, example: 'sem cebola' })
  @IsOptional()
  @IsString({ message: 'A observação do item deve ser um texto' })
  @MaxLength(120, { message: 'A observação do item pode ter no máximo 120 caracteres' })
  notes?: string;
}

export class CreateOrderDto {
  @ApiProperty({ minimum: 1, maximum: 99, example: 12, description: 'Número da mesa' })
  @Type(() => Number)
  @IsInt({ message: 'A mesa deve ser um número inteiro' })
  @Min(1, { message: 'A mesa deve ser um número de 1 a 99' })
  @Max(99, { message: 'A mesa deve ser um número de 1 a 99' })
  tableNumber: number;

  @ApiPropertyOptional({ maxLength: 200, example: 'Cliente com pressa' })
  @IsOptional()
  @IsString({ message: 'A observação do pedido deve ser um texto' })
  @MaxLength(200, { message: 'A observação do pedido pode ter no máximo 200 caracteres' })
  notes?: string;

  @ApiProperty({ type: [CreateOrderItemDto] })
  @ValidateNested({ each: true })
  @Type(() => CreateOrderItemDto)
  @ArrayMinSize(1, { message: 'O pedido precisa ter pelo menos 1 item' })
  @ArrayMaxSize(20, { message: 'O pedido pode ter no máximo 20 itens diferentes' })
  items: CreateOrderItemDto[];
}

export class UpdateStatusDto {
  @ApiProperty({
    enum: ADVANCE_STATUSES,
    description: 'Novo status. O fluxo só anda para frente: novo → preparando → pronto → entregue. Para cancelar, use POST /orders/:id/cancel.',
  })
  @IsIn(ADVANCE_STATUSES, { message: `O status deve ser um destes: ${ADVANCE_STATUSES.join(', ')}` })
  status: OrderStatus;
}

export class CancelOrderDto {
  @ApiProperty({
    minLength: CANCEL_REASON_MIN,
    maxLength: CANCEL_REASON_MAX,
    example: 'Cliente desistiu antes do preparo',
    description: 'Justificativa do cancelamento (obrigatória). Espaços nas pontas são ignorados.',
  })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'A justificativa deve ser um texto' })
  @MinLength(CANCEL_REASON_MIN, { message: `Explique o motivo do cancelamento (mínimo de ${CANCEL_REASON_MIN} caracteres)` })
  @MaxLength(CANCEL_REASON_MAX, { message: `A justificativa pode ter no máximo ${CANCEL_REASON_MAX} caracteres` })
  reason: string;
}
