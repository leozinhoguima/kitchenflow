import { BadRequestException, ConflictException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import {
  billSubtotal,
  computeBill,
  formatBRL,
  paymentProgress,
  TABLE_COUNT,
  tableStatusOf,
  type AccountDto,
  type AccountsResponse,
  type AccountStatus,
  type PaymentMethod,
  type TableAccountResponse,
  type TablesResponse,
} from '@kitchenflow/shared';
import { DataSource } from 'typeorm';
import { AccountPayment } from '../database/entities/account-payment.entity.js';
import { Account } from '../database/entities/account.entity.js';
import { toOrderDto } from '../orders/orders.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import type { PayAccountDto } from './dto.js';

/** Quantas contas pagas devolver na lista (as mais recentes). */
const PAID_LIMIT = 50;

const money = formatBRL;

/** Consumo de uma conta, sem os pedidos cancelados (mesma regra de `billSubtotal`). */
const SUBTOTAL_SQL = `
  SELECT COALESCE(sum(i.quantity * i.unit_price_cents), 0)::int AS subtotal
    FROM order_items i JOIN orders o ON o.id = i.order_id
   WHERE o.account_id = $1 AND o.status <> 'cancelado'`;

export function toAccountDto(account: Account, now: Date): AccountDto {
  const orders = [...(account.orders ?? [])]
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
    .map((o) => toOrderDto(o, now));
  // Conta paga (mesmo aguardando a entrega): valores gravados no pagamento.
  // Conta ativa: consumo calculado agora, sem serviço nem desconto.
  const totals =
    account.status === 'paga' || account.status === 'aguardando'
      ? {
          subtotalCents: account.subtotalCents!,
          discountCents: account.discountCents,
          serviceCents: account.serviceCents!,
          totalCents: account.totalCents!,
        }
      : computeBill({ subtotalCents: billSubtotal(orders), serviceFee: false });
  return {
    id: account.id,
    tableNumber: account.tableNumber,
    status: account.status,
    source: account.source,
    openedAt: account.openedAt.toISOString(),
    billRequestedAt: account.billRequestedAt?.toISOString() ?? null,
    closedAt: account.closedAt?.toISOString() ?? null,
    releasedAt: account.releasedAt?.toISOString() ?? null,
    serviceFee: account.serviceFee,
    discountReason: account.discountReason,
    ...totals,
    orders,
    payments: [...(account.payments ?? [])]
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id))
      .map((p) => ({
        id: p.id,
        method: p.method,
        amountCents: p.amountCents,
        receivedCents: p.receivedCents,
        changeCents: p.changeCents,
      })),
  };
}

@Injectable()
export class AccountsService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @Optional() private readonly realtime?: RealtimeService,
  ) {}

  /** As 30 mesas, com o status e um resumo da conta ativa. */
  async tables(): Promise<TablesResponse> {
    const rows: { id: string; table_number: number; status: AccountStatus; opened_at: Date; subtotal: number; in_kitchen: number }[] =
      await this.dataSource.query(`
        SELECT a.id, a.table_number, a.status, a.opened_at,
               COALESCE(sum(i.quantity * i.unit_price_cents) FILTER (WHERE o.status <> 'cancelado'), 0)::int AS subtotal,
               COALESCE(sum(i.quantity) FILTER (WHERE o.status IN ('novo','preparando','pronto')), 0)::int AS in_kitchen
          FROM accounts a
          LEFT JOIN orders o ON o.account_id = a.id
          LEFT JOIN order_items i ON i.order_id = o.id
         WHERE a.status IN ('aberta','fechando','aguardando')
         GROUP BY a.id`);
    const byTable = new Map(rows.map((r) => [r.table_number, r]));
    return {
      serverNow: new Date().toISOString(),
      tables: Array.from({ length: TABLE_COUNT }, (_, i) => {
        const r = byTable.get(i + 1);
        return {
          number: i + 1,
          status: tableStatusOf(r ?? null),
          accountId: r?.id ?? null,
          openedAt: r ? new Date(r.opened_at).toISOString() : null,
          subtotalCents: r?.subtotal ?? 0,
          itemsInKitchen: r?.in_kitchen ?? 0,
        };
      }),
    };
  }

  /** Conta ativa da mesa (aberta, fechando ou paga aguardando a entrega), com os pedidos; null se a mesa está livre. */
  async tableAccount(tableNumber: number): Promise<TableAccountResponse> {
    const now = new Date();
    const found = await this.dataSource
      .getRepository(Account)
      .createQueryBuilder('a')
      .select('a.id')
      .where('a.table_number = :tableNumber', { tableNumber })
      .andWhere(`a.status IN ('aberta','fechando','aguardando')`)
      .getOne();
    return { serverNow: now.toISOString(), account: found ? toAccountDto(await this.load(found.id), now) : null };
  }

  async get(id: string): Promise<AccountDto> {
    return toAccountDto(await this.load(id), new Date());
  }

  /** Contas pagas (inclusive as que aguardam a entrega), as mais recentes primeiro. */
  async listPaid(): Promise<AccountsResponse> {
    const rows: {
      id: string;
      table_number: number;
      source: AccountDto['source'];
      opened_at: Date;
      closed_at: Date;
      total_cents: number;
      discount_cents: number;
      methods: PaymentMethod[] | null;
    }[] = await this.dataSource.query(
      `SELECT a.id, a.table_number, a.source, a.opened_at, a.closed_at, a.total_cents, a.discount_cents,
              array_remove(array_agg(DISTINCT p.method), NULL) AS methods
         FROM accounts a
         LEFT JOIN account_payments p ON p.account_id = a.id
        WHERE a.status IN ('aguardando','paga')
        GROUP BY a.id
        ORDER BY a.closed_at DESC, a.id
        LIMIT $1`,
      [PAID_LIMIT],
    );
    return {
      serverNow: new Date().toISOString(),
      accounts: rows.map((r) => ({
        id: r.id,
        tableNumber: r.table_number,
        source: r.source,
        openedAt: new Date(r.opened_at).toISOString(),
        closedAt: new Date(r.closed_at).toISOString(),
        totalCents: r.total_cents,
        discountCents: r.discount_cents,
        methods: r.methods ?? [],
      })),
    };
  }

  /** A mesa pede a conta: aberta → fechando. Não aceita pedidos novos até ser reaberta. */
  async requestBill(id: string): Promise<AccountDto> {
    return this.transition(id, 'aberta', 'fechando', `bill_requested_at = now()`);
  }

  /** Volta a aceitar pedidos: fechando → aberta. */
  async reopen(id: string): Promise<AccountDto> {
    return this.transition(id, 'fechando', 'aberta', `bill_requested_at = NULL`);
  }

  /**
   * Paga a conta: recalcula o consumo no servidor (sem cancelados), aplica desconto e serviço e
   * confere os pagamentos. Tudo na mesma transação, com trava na conta.
   * Sem pedido pendente, a mesa fica livre na hora. Com pedido novo, em preparo ou pronto, a conta fica
   * `aguardando` ("paga · aguardando entrega") e a mesa só é liberada quando o último for entregue ou cancelado.
   */
  async pay(id: string, dto: PayAccountDto): Promise<AccountDto> {
    const table = await this.dataSource.transaction(async (m) => {
      const [account]: { id: string; table_number: number; status: AccountStatus }[] = await m.query(
        `SELECT id, table_number, status FROM accounts WHERE id = $1 FOR UPDATE`,
        [id],
      );
      if (!account) throw new NotFoundException('Conta não encontrada');
      if (account.status === 'paga' || account.status === 'aguardando') throw new ConflictException('Esta conta já foi paga.');

      const [{ subtotal }] = await m.query(SUBTOTAL_SQL, [id]);
      const discount = dto.discount ?? null;
      if (discount?.type === 'percentual' && discount.value > 100) {
        throw new BadRequestException('O desconto em porcentagem vai de 1% a 100%.');
      }
      if (discount?.type === 'valor' && discount.value > subtotal) {
        throw new BadRequestException(`O desconto (${money(discount.value)}) não pode passar do consumo (${money(subtotal)}).`);
      }
      const bill = computeBill({ subtotalCents: subtotal, serviceFee: dto.serviceFee, discount });

      const payments = dto.payments.map((p) => {
        if (p.method !== 'dinheiro') {
          if (p.receivedCents !== undefined) {
            throw new BadRequestException('Valor recebido e troco só existem no pagamento em dinheiro.');
          }
          return { method: p.method, amountCents: p.amountCents, receivedCents: null, changeCents: null };
        }
        const received = p.receivedCents ?? p.amountCents;
        if (received < p.amountCents) {
          throw new BadRequestException(`No dinheiro, o valor recebido (${money(received)}) não cobre ${money(p.amountCents)}.`);
        }
        return { method: p.method, amountCents: p.amountCents, receivedCents: received, changeCents: received - p.amountCents };
      });
      const { remainingCents } = paymentProgress(bill.totalCents, payments);
      if (remainingCents > 0) {
        throw new BadRequestException(`Faltam ${money(remainingCents)} para fechar a conta de ${money(bill.totalCents)}.`);
      }

      const closedAt = new Date();
      const [{ pending }]: { pending: number }[] = await m.query(
        `SELECT count(*)::int AS pending FROM orders WHERE account_id = $1 AND status IN ('novo','preparando','pronto')`,
        [id],
      );
      await m.getRepository(Account).update(
        { id },
        {
          status: pending > 0 ? 'aguardando' : 'paga',
          closedAt,
          releasedAt: pending > 0 ? null : closedAt,
          serviceFee: dto.serviceFee,
          subtotalCents: bill.subtotalCents,
          discountCents: bill.discountCents,
          discountReason: discount ? discount.reason : null,
          serviceCents: bill.serviceCents,
          totalCents: bill.totalCents,
          autoBillAt: null,
          autoCloseAt: null,
        },
      );
      if (payments.length) {
        await m.getRepository(AccountPayment).insert(payments.map((p) => ({ ...p, accountId: id, createdAt: closedAt })));
      }
      return account.table_number;
    });
    this.realtime?.tablesChanged([table]);
    return this.get(id);
  }

  /** Muda o status da conta se ele ainda for `from` (dois aparelhos ao mesmo tempo: só um consegue). */
  private async transition(id: string, from: AccountStatus, to: AccountStatus, extraSet: string): Promise<AccountDto> {
    // Quem mexe pelo app assume a conta: a demonstração não a fecha mais sozinha.
    const [rows]: [{ table_number: number }[]] = await this.dataSource.query(
      `UPDATE accounts SET status = $2, source = 'salao', auto_bill_at = NULL, auto_close_at = NULL, ${extraSet}
        WHERE id = $1 AND status = $3 RETURNING table_number`,
      [id, to, from],
    );
    if (!rows.length) {
      const current = await this.dataSource.getRepository(Account).findOne({ where: { id }, select: { id: true, status: true } });
      if (!current) throw new NotFoundException('Conta não encontrada');
      throw new ConflictException(
        current.status === 'paga' || current.status === 'aguardando'
          ? 'Esta conta já foi paga.'
          : current.status === 'fechando'
            ? 'A mesa já está fechando a conta.'
            : 'A mesa já está aberta.',
      );
    }
    this.realtime?.tablesChanged([rows[0].table_number]);
    return this.get(id);
  }

  private async load(id: string): Promise<Account> {
    const account = await this.dataSource
      .getRepository(Account)
      .createQueryBuilder('a')
      .leftJoinAndSelect('a.orders', 'o')
      .leftJoinAndSelect('o.items', 'i')
      .leftJoinAndSelect('i.menuItem', 'm')
      .leftJoinAndSelect('a.payments', 'p')
      .where('a.id = :id', { id })
      .getOne();
    if (!account) throw new NotFoundException('Conta não encontrada');
    return account;
  }
}
