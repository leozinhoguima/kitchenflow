import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { InjectDataSource } from '@nestjs/typeorm';
import { TIMEZONE, type HealthResponse } from '@kitchenflow/shared';
import { DataSource } from 'typeorm';

@ApiTags('Saúde')
@Controller('health')
export class HealthController {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  @Get()
  @ApiOperation({ summary: 'Verifica se a API e o banco estão respondendo' })
  @ApiOkResponse({ description: 'Situação da API, do banco e migrations aplicadas' })
  async check(): Promise<HealthResponse> {
    const started = Date.now();
    let database: HealthResponse['database'] = 'ok';
    let migrations: string[] = [];
    try {
      const rows: { name: string }[] = await this.dataSource.query(
        'SELECT name FROM migrations ORDER BY id',
      );
      migrations = rows.map((r) => r.name);
    } catch {
      database = 'erro';
    }
    return {
      status: database === 'ok' ? 'ok' : 'erro',
      database,
      migrations,
      serverTime: new Date().toLocaleString('pt-BR', { timeZone: TIMEZONE }),
      timezone: TIMEZONE,
      durationMs: Date.now() - started,
    };
  }
}
