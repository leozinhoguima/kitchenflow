import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  DISCOUNT_REASON_MAX,
  DISCOUNT_REASON_MIN,
  DISCOUNT_TYPES,
  PAYMENT_METHODS,
  type DiscountType,
  type PaymentMethod,
} from '@kitchenflow/shared';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class DiscountDto {
  @ApiProperty({ enum: DISCOUNT_TYPES, description: '`valor` em centavos ou `percentual` (1 a 100)' })
  @IsIn(DISCOUNT_TYPES, { message: `O tipo do desconto deve ser: ${DISCOUNT_TYPES.join(' ou ')}` })
  type: DiscountType;

  @ApiProperty({ example: 1000, description: 'Centavos (valor) ou porcentagem (percentual)' })
  @Type(() => Number)
  @IsInt({ message: 'O desconto deve ser um número inteiro (centavos ou porcentagem)' })
  @Min(1, { message: 'O desconto deve ser maior que zero' })
  value: number;

  @ApiProperty({ minLength: DISCOUNT_REASON_MIN, maxLength: DISCOUNT_REASON_MAX, example: 'Cortesia da casa: aniversário' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'O motivo do desconto deve ser um texto' })
  @MinLength(DISCOUNT_REASON_MIN, { message: `Explique o motivo do desconto (mínimo de ${DISCOUNT_REASON_MIN} caracteres)` })
  @MaxLength(DISCOUNT_REASON_MAX, { message: `O motivo do desconto pode ter no máximo ${DISCOUNT_REASON_MAX} caracteres` })
  reason: string;
}

export class PaymentDto {
  @ApiProperty({ enum: PAYMENT_METHODS })
  @IsIn(PAYMENT_METHODS, { message: `A forma de pagamento deve ser: ${PAYMENT_METHODS.join(', ')}` })
  method: PaymentMethod;

  @ApiProperty({ example: 2500, description: 'Quanto este pagamento abate da conta, em centavos' })
  @Type(() => Number)
  @IsInt({ message: 'O valor do pagamento deve ser em centavos (número inteiro)' })
  @Min(1, { message: 'O valor do pagamento deve ser maior que zero' })
  @Max(10_000_000, { message: 'Valor de pagamento alto demais' })
  amountCents: number;

  @ApiPropertyOptional({ example: 5000, description: 'Só dinheiro: valor entregue pelo cliente (o troco é a diferença)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'O valor recebido deve ser em centavos (número inteiro)' })
  @Max(10_000_000, { message: 'Valor recebido alto demais' })
  receivedCents?: number;
}

export class PayAccountDto {
  @ApiProperty({ example: true, description: 'Cobrar a taxa de serviço de 10%' })
  @IsBoolean({ message: 'serviceFee deve ser verdadeiro ou falso' })
  serviceFee: boolean;

  @ApiPropertyOptional({ type: DiscountDto, nullable: true })
  @IsOptional()
  @ValidateNested()
  @Type(() => DiscountDto)
  discount?: DiscountDto | null;

  @ApiProperty({ type: [PaymentDto] })
  @ValidateNested({ each: true })
  @Type(() => PaymentDto)
  @ArrayMaxSize(20, { message: 'No máximo 20 pagamentos por conta' })
  payments: PaymentDto[];
}
