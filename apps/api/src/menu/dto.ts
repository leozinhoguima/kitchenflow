import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';

export class UpdateAvailabilityDto {
  @ApiProperty({ example: false, description: 'false = esgotado (não entra em pedidos novos); true = disponível de novo' })
  @IsBoolean({ message: 'available deve ser true ou false' })
  available: boolean;
}
