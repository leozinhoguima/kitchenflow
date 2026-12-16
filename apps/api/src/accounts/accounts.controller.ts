import { BadRequestException, Body, Controller, Get, HttpCode, Param, ParseIntPipe, ParseUUIDPipe, Post, UseInterceptors } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { TABLE_COUNT, type AccountDto, type AccountsResponse, type TableAccountResponse, type TablesResponse } from '@kitchenflow/shared';
import { DemoTickInterceptor } from '../demo/demo-tick.interceptor.js';
import { AccountsService } from './accounts.service.js';
import { PayAccountDto } from './dto.js';

const checkTable = (n: number) => {
  if (n < 1 || n > TABLE_COUNT) throw new BadRequestException(`A mesa deve ser um número de 1 a ${TABLE_COUNT}`);
  return n;
};

@ApiTags('Mesas e contas')
@Controller()
@UseInterceptors(DemoTickInterceptor)
export class AccountsController {
  constructor(private readonly accounts: AccountsService) {}

  @Get('tables')
  @ApiOperation({
    summary: 'Mapa das mesas',
    description:
      `As ${TABLE_COUNT} mesas com o status (livre, ocupada, fechando) e um resumo da conta ativa: ` +
      'horário de abertura, consumo (sem cancelados) e itens ainda na cozinha.',
  })
  @ApiOkResponse({ description: '{ serverNow, tables[] }' })
  tables(): Promise<TablesResponse> {
    return this.accounts.tables();
  }

  @Get('tables/:number/account')
  @ApiOperation({
    summary: 'Conta ativa da mesa',
    description: 'A conta aberta ou fechando da mesa, com todos os pedidos. `account` é null se a mesa está livre.',
  })
  @ApiOkResponse({ description: '{ serverNow, account }' })
  tableAccount(@Param('number', ParseIntPipe) number: number): Promise<TableAccountResponse> {
    return this.accounts.tableAccount(checkTable(number));
  }

  @Get('accounts')
  @ApiOperation({ summary: 'Contas pagas', description: 'As 50 contas pagas mais recentes, da mais nova para a mais antiga.' })
  @ApiOkResponse({ description: '{ serverNow, accounts[] }' })
  list(): Promise<AccountsResponse> {
    return this.accounts.listPaid();
  }

  @Get('accounts/:id')
  @ApiOperation({ summary: 'Detalhe de uma conta', description: 'Pedidos, itens, valores (subtotal, desconto, serviço, total) e pagamentos.' })
  @ApiNotFoundResponse({ description: 'Conta não encontrada' })
  get(@Param('id', ParseUUIDPipe) id: string): Promise<AccountDto> {
    return this.accounts.get(id);
  }

  @Post('accounts/:id/request-bill')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Pede a conta (mesa fechando)',
    description: 'A conta passa de "aberta" para "fechando". Nesse estado a mesa não aceita pedidos novos até ser reaberta.',
  })
  @ApiConflictResponse({ description: 'A conta já está fechando ou já foi paga' })
  @ApiNotFoundResponse({ description: 'Conta não encontrada' })
  requestBill(@Param('id', ParseUUIDPipe) id: string): Promise<AccountDto> {
    return this.accounts.requestBill(id);
  }

  @Post('accounts/:id/reopen')
  @HttpCode(200)
  @ApiOperation({ summary: 'Reabre a mesa', description: 'A conta volta de "fechando" para "aberta" e a mesa aceita pedidos de novo.' })
  @ApiConflictResponse({ description: 'A conta não está fechando' })
  @ApiNotFoundResponse({ description: 'Conta não encontrada' })
  reopen(@Param('id', ParseUUIDPipe) id: string): Promise<AccountDto> {
    return this.accounts.reopen(id);
  }

  @Post('accounts/:id/pay')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Paga a conta e libera a mesa',
    description:
      'O consumo é recalculado no servidor (pedidos cancelados não entram). O desconto (em centavos ou %) exige motivo ' +
      'e não passa do consumo; o serviço de 10% é calculado sobre o consumo já com desconto. ' +
      'A soma dos pagamentos precisa cobrir o total; no dinheiro, informe o valor recebido para calcular o troco.',
  })
  @ApiOkResponse({ description: 'Conta paga' })
  @ApiBadRequestResponse({ description: 'Dados inválidos, desconto sem motivo ou pagamento que não cobre o total' })
  @ApiConflictResponse({ description: 'A conta já foi paga' })
  @ApiNotFoundResponse({ description: 'Conta não encontrada' })
  pay(@Param('id', ParseUUIDPipe) id: string, @Body() dto: PayAccountDto): Promise<AccountDto> {
    return this.accounts.pay(id, dto);
  }
}
