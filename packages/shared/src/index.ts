/** Tipos e constantes compartilhados entre a API e a web. */

export const TIMEZONE = 'America/Sao_Paulo';

export const ORDER_STATUSES = ['novo', 'preparando', 'pronto', 'entregue', 'cancelado'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  novo: 'Novo',
  preparando: 'Preparando',
  pronto: 'Pronto',
  entregue: 'Entregue',
  cancelado: 'Cancelado',
};

export const STATIONS = ['chapa', 'fritura', 'saladas', 'bebidas', 'sobremesas'] as const;
export type Station = (typeof STATIONS)[number];

export const STATION_LABELS: Record<Station, string> = {
  chapa: 'Chapa',
  fritura: 'Fritura',
  saladas: 'Saladas',
  bebidas: 'Bebidas',
  sobremesas: 'Sobremesas',
};

/** Origem do pedido: lançado por alguém no Salão ou gerado pela demonstração. */
export const ORDER_SOURCES = ['salao', 'demo'] as const;
export type OrderSource = (typeof ORDER_SOURCES)[number];

/** Fração do tempo-alvo a partir da qual o pedido fica amarelo (atenção). */
export const WARNING_RATIO = 0.8;

export interface HealthResponse {
  status: 'ok' | 'erro';
  database: 'ok' | 'erro';
  migrations: string[];
  serverTime: string;
  timezone: string;
  /** Tempo da checagem no servidor, em milissegundos. */
  durationMs: number;
}

/* ---------------------------------------------------------------------------
 * Tempos e situação do pedido
 * ------------------------------------------------------------------------- */

export const TIMINGS = ['no_prazo', 'atencao', 'atrasado'] as const;
export type Timing = (typeof TIMINGS)[number];

export const TIMING_LABELS: Record<Timing, string> = {
  no_prazo: 'No prazo',
  atencao: 'Atenção',
  atrasado: 'Atrasado',
};

/**
 * Situação de um pedido pelo tempo decorrido:
 * verde até 80% do tempo-alvo, amarelo até 100%, vermelho depois disso.
 */
export function computeTiming(elapsedSeconds: number, targetMinutes: number): Timing {
  const target = targetMinutes * 60;
  if (elapsedSeconds > target) return 'atrasado';
  if (elapsedSeconds >= target * WARNING_RATIO) return 'atencao';
  return 'no_prazo';
}

/**
 * Segundos decorridos que contam para o cronômetro: da entrada do pedido até agora,
 * ou até ficar pronto ou ser cancelado (aí o cronômetro para).
 */
export function elapsedSecondsFor(
  order: { createdAt: string | Date; readyAt: string | Date | null; cancelledAt?: string | Date | null },
  now: Date,
): number {
  const start = new Date(order.createdAt).getTime();
  const stoppedAt = order.readyAt ?? order.cancelledAt ?? null;
  const end = stoppedAt ? new Date(stoppedAt).getTime() : now.getTime();
  return Math.max(0, Math.floor((end - start) / 1000));
}

/** Próximo status permitido a partir de cada status (o fluxo só anda para frente). */
export const NEXT_STATUS: Record<OrderStatus, OrderStatus | null> = {
  novo: 'preparando',
  preparando: 'pronto',
  pronto: 'entregue',
  entregue: null,
  cancelado: null,
};

/**
 * Só dá para cancelar antes de o prato ficar pronto.
 * Depois de pronto a comida já foi feita (vira desperdício, não cancelamento) e o pedido segue o fluxo.
 */
export const CANCELLABLE_STATUSES: readonly OrderStatus[] = ['novo', 'preparando'];

export const canCancel = (status: OrderStatus): boolean => CANCELLABLE_STATUSES.includes(status);

/** Limites da justificativa do cancelamento (validados na API e mostrados no app). */
export const CANCEL_REASON_MIN = 5;
export const CANCEL_REASON_MAX = 200;

export const ACTIVE_STATUSES: OrderStatus[] = ['novo', 'preparando', 'pronto'];

/* ---------------------------------------------------------------------------
 * Formatos da API
 * ------------------------------------------------------------------------- */

export interface MenuItemDto {
  id: string;
  name: string;
  description: string | null;
  station: Station;
  targetMinutes: number;
  priceCents: number;
  /** false = esgotado/indisponível agora: continua no cardápio, mas não entra em pedidos novos. */
  available: boolean;
}

export interface OrderItemDto {
  id: string;
  menuItemId: string;
  name: string;
  quantity: number;
  notes: string | null;
  station: Station;
  targetMinutes: number;
  /** Preço unitário copiado do cardápio no momento do pedido, em centavos. */
  unitPriceCents: number;
}

export interface OrderDto {
  id: string;
  number: number;
  tableNumber: number;
  status: OrderStatus;
  notes: string | null;
  source: OrderSource;
  targetMinutes: number;
  createdAt: string;
  startedAt: string | null;
  readyAt: string | null;
  deliveredAt: string | null;
  cancelledAt: string | null;
  /** Justificativa do cancelamento. */
  cancelReason: string | null;
  /** Conta da mesa em que o pedido entrou (null em pedidos antigos, de antes das contas). */
  accountId: string | null;
  /** Calculado no servidor no momento da resposta. */
  elapsedSeconds: number;
  timing: Timing;
  stations: Station[];
  items: OrderItemDto[];
}

/** Quem fez a mudança registrada no histórico: alguém pelo app ou a "cozinha virtual" da demo. */
export const ORDER_EVENT_ORIGINS = ['app', 'demo'] as const;
export type OrderEventOrigin = (typeof ORDER_EVENT_ORIGINS)[number];

export const ORDER_EVENT_ORIGIN_LABELS: Record<OrderEventOrigin, string> = {
  app: 'Pelo app',
  demo: 'Cozinha virtual (demo)',
};

/** Uma etapa do pedido. `fromStatus` é null no evento de criação. */
export interface OrderEventDto {
  id: string;
  fromStatus: OrderStatus | null;
  toStatus: OrderStatus;
  /** Justificativa (usada no cancelamento). */
  reason: string | null;
  origin: OrderEventOrigin;
  createdAt: string;
}

export interface OrderHistoryResponse {
  orderId: string;
  number: number;
  tableNumber: number;
  status: OrderStatus;
  /** Em ordem cronológica, do mais antigo para o mais recente. */
  events: OrderEventDto[];
}

export interface OrdersResponse {
  /** Horário do servidor: o app usa para corrigir a diferença de relógio do aparelho. */
  serverNow: string;
  orders: OrderDto[];
}

export interface ReportsResponse {
  serverNow: string;
  /** Desde quando os dados da demo existem (reset diário). */
  since: string;
  /** `orders` não conta os cancelados; eles aparecem à parte em `cancelled`. */
  totals: { orders: number; finished: number; late: number; onTimeRate: number; active: number; cancelled: number };
  /** Média, em minutos, da entrada do pedido até ficar pronto. */
  avgTotalMinutes: number | null;
  /** Média, em minutos, do início do preparo até ficar pronto. */
  avgCookMinutes: number | null;
  delaysByStation: { station: Station; finished: number; late: number; lateRate: number }[];
  topItems: { menuItemId: string; name: string; station: Station; quantity: number }[];
  ordersPerHour: { hour: string; orders: number }[];
  /** Caixa do dia: só contas pagas. */
  billing: BillingReport;
}

/* ---------------------------------------------------------------------------
 * Mesas e contas
 *
 * A conta (sessão da mesa) abre sozinha no primeiro pedido de uma mesa livre e junta os pedidos
 * seguintes até ser paga. Ciclo da mesa: livre → ocupada → fechando → (paga · aguardando entrega) → livre.
 * A mesa só fica livre quando todos os pedidos da conta foram entregues ou cancelados.
 * Valores sempre em centavos.
 * ------------------------------------------------------------------------- */

export const TABLE_COUNT = 30;

export const TABLE_STATUSES = ['livre', 'ocupada', 'fechando', 'aguardando'] as const;
export type TableStatus = (typeof TABLE_STATUSES)[number];

export const TABLE_STATUS_LABELS: Record<TableStatus, string> = {
  livre: 'Livre',
  ocupada: 'Ocupada',
  fechando: 'Fechando a conta',
  aguardando: 'Paga · aguardando entrega',
};

/**
 * `aberta`, `fechando` e `aguardando` ocupam a mesa.
 * `aguardando`: a conta foi paga, mas ainda há pedido na cozinha ou no balcão (novo, preparando ou pronto);
 * vira `paga` sozinha quando o último pedido é entregue ou cancelado.
 * `paga` vai para o histórico e libera a mesa.
 */
export const ACCOUNT_STATUSES = ['aberta', 'fechando', 'aguardando', 'paga'] as const;
export type AccountStatus = (typeof ACCOUNT_STATUSES)[number];

/** Contas que ocupam a mesa. */
export const ACTIVE_ACCOUNT_STATUSES = ['aberta', 'fechando', 'aguardando'] as const satisfies readonly AccountStatus[];
/** Contas já pagas (entram no caixa), com ou sem pedido ainda por entregar. */
export const PAID_ACCOUNT_STATUSES = ['aguardando', 'paga'] as const satisfies readonly AccountStatus[];

/** Pedidos que ainda seguram a mesa: não foram entregues nem cancelados. */
export const UNDELIVERED_ORDER_STATUSES = ['novo', 'preparando', 'pronto'] as const satisfies readonly OrderStatus[];

export const tableStatusOf = (account: { status: AccountStatus } | null): TableStatus =>
  !account || account.status === 'paga'
    ? 'livre'
    : account.status === 'aberta'
      ? 'ocupada'
      : account.status;

export const PAYMENT_METHODS = ['dinheiro', 'pix', 'debito', 'credito'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  dinheiro: 'Dinheiro',
  pix: 'Pix',
  debito: 'Débito',
  credito: 'Crédito',
};

/** Taxa de serviço (10%), marcada por padrão no fechamento. */
export const SERVICE_FEE_PERCENT = 10;

export const DISCOUNT_TYPES = ['valor', 'percentual'] as const;
export type DiscountType = (typeof DISCOUNT_TYPES)[number];

/** Limites do motivo do desconto (obrigatório). */
export const DISCOUNT_REASON_MIN = 5;
export const DISCOUNT_REASON_MAX = 200;

/** Máximo de pessoas na divisão da conta. */
export const MAX_SPLIT_PEOPLE = 20;

export interface DiscountInput {
  type: DiscountType;
  /** Em centavos (`valor`) ou em porcentagem de 0 a 100 (`percentual`). */
  value: number;
}

/** Consumo da mesa: soma dos itens dos pedidos que não foram cancelados. */
export function billSubtotal(
  orders: readonly { status: OrderStatus; items: readonly { quantity: number; unitPriceCents: number }[] }[],
): number {
  return orders
    .filter((o) => o.status !== 'cancelado')
    .reduce((sum, o) => sum + o.items.reduce((s, i) => s + i.quantity * i.unitPriceCents, 0), 0);
}

export interface BillTotals {
  subtotalCents: number;
  discountCents: number;
  serviceCents: number;
  totalCents: number;
}

/**
 * Fecha a conta: o desconto sai do consumo e o serviço é calculado sobre o consumo já com desconto
 * (cortesia não paga serviço). Total = consumo − desconto + serviço. O desconto nunca passa do consumo.
 */
export function computeBill(input: { subtotalCents: number; serviceFee: boolean; discount?: DiscountInput | null }): BillTotals {
  const subtotalCents = Math.max(0, Math.round(input.subtotalCents));
  const d = input.discount;
  const raw = !d ? 0 : d.type === 'valor' ? Math.round(d.value) : Math.round((subtotalCents * d.value) / 100);
  const discountCents = Math.min(subtotalCents, Math.max(0, raw));
  const base = subtotalCents - discountCents;
  const serviceCents = input.serviceFee ? Math.round((base * SERVICE_FEE_PERCENT) / 100) : 0;
  return { subtotalCents, discountCents, serviceCents, totalCents: base + serviceCents };
}

/**
 * Centavos → "R$ 1.234,56", sem depender do `Intl` (no celular o motor de JavaScript pode ignorar o
 * locale pt-BR e devolver "R$ 1234.56"). Usado no app e nas mensagens da API.
 */
export function formatBRL(cents: number): string {
  const rounded = Math.round(cents);
  const abs = Math.abs(rounded);
  const reais = String(Math.floor(abs / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const centavos = String(abs % 100).padStart(2, '0');
  return `${rounded < 0 ? '-' : ''}R$ ${reais},${centavos}`;
}

/** Divide o total igualmente: os centavos que sobram vão para as primeiras pessoas. */
export function splitEvenly(totalCents: number, people: number): number[] {
  const n = Math.max(1, Math.floor(people));
  const base = Math.floor(totalCents / n);
  const rest = totalCents - base * n;
  return Array.from({ length: n }, (_, i) => base + (i < rest ? 1 : 0));
}

/** Quanto já foi pago e quanto falta (nunca negativo). */
export function paymentProgress(totalCents: number, payments: readonly { amountCents: number }[]): { paidCents: number; remainingCents: number } {
  const paidCents = payments.reduce((sum, p) => sum + p.amountCents, 0);
  return { paidCents, remainingCents: Math.max(0, totalCents - paidCents) };
}

export interface TableDto {
  number: number;
  status: TableStatus;
  accountId: string | null;
  openedAt: string | null;
  /** Consumo da conta aberta (sem cancelados). */
  subtotalCents: number;
  /** Itens de pedidos ainda na cozinha (novo ou preparando). */
  itemsInKitchen: number;
}

export interface TablesResponse {
  serverNow: string;
  tables: TableDto[];
}

export interface AccountPaymentDto {
  id: string;
  method: PaymentMethod;
  /** Quanto este pagamento abateu da conta. */
  amountCents: number;
  /** Só dinheiro: quanto o cliente entregou e o troco. */
  receivedCents: number | null;
  changeCents: number | null;
}

export interface AccountDto extends BillTotals {
  id: string;
  tableNumber: number;
  status: AccountStatus;
  source: OrderSource;
  openedAt: string;
  billRequestedAt: string | null;
  /** Horário do pagamento. */
  closedAt: string | null;
  /** Quando a mesa ficou livre (último pedido entregue ou cancelado); null enquanto a mesa está ocupada. */
  releasedAt: string | null;
  /** Taxa de serviço cobrada (null enquanto a conta não foi paga). */
  serviceFee: boolean | null;
  discountReason: string | null;
  /** Do mais antigo para o mais novo. */
  orders: OrderDto[];
  payments: AccountPaymentDto[];
}

export interface TableAccountResponse {
  serverNow: string;
  account: AccountDto | null;
}

export interface AccountSummaryDto {
  id: string;
  tableNumber: number;
  source: OrderSource;
  openedAt: string;
  closedAt: string;
  totalCents: number;
  discountCents: number;
  methods: PaymentMethod[];
}

export interface AccountsResponse {
  serverNow: string;
  accounts: AccountSummaryDto[];
}

export interface PayAccountBody {
  serviceFee: boolean;
  discount?: (DiscountInput & { reason: string }) | null;
  payments: { method: PaymentMethod; amountCents: number; receivedCents?: number }[];
}

export interface BillingReport {
  /** Soma dos totais das contas pagas. */
  revenueCents: number;
  accounts: number;
  avgTicketCents: number | null;
  serviceCents: number;
  discountCents: number;
  discountedAccounts: number;
  byMethod: { method: PaymentMethod; amountCents: number; payments: number }[];
}

/* ---------------------------------------------------------------------------
 * Tempo real (Socket.IO)
 *
 * Os eventos só avisam O QUE mudou; o app busca o estado atual na API em seguida.
 * Assim, evento repetido, fora de ordem ou perdido numa queda de conexão nunca deixa a tela errada.
 * ------------------------------------------------------------------------- */

/** Caminho do Socket.IO no servidor da API (fora do prefixo /api). */
export const SOCKET_PATH = '/socket.io';

export const REALTIME_EVENTS = {
  /** Pedido lançado pelo app (Salão). */
  orderCreated: 'order.created',
  /** Pedido avançou ou foi cancelado pelo app. */
  orderUpdated: 'order.updated',
  /** A demonstração criou ou avançou pedidos (em lote). */
  ordersChanged: 'orders.changed',
  /** Item do cardápio ficou esgotado ou disponível. */
  menuUpdated: 'menu.updated',
  /** Conta aberta, fechando, reaberta ou paga (pelo app ou pela demonstração). */
  tablesChanged: 'tables.changed',
} as const;
export type RealtimeEventName = (typeof REALTIME_EVENTS)[keyof typeof REALTIME_EVENTS];

export interface OrderCreatedEvent {
  orderId: string;
  number: number;
  tableNumber: number;
  source: OrderSource;
}

export interface OrderUpdatedEvent {
  orderId: string;
  number: number;
  tableNumber: number;
  status: OrderStatus;
}

export interface OrdersChangedEvent {
  /** Pedidos novos criados pela demonstração. */
  created: number;
  /** Mudanças de status feitas pela cozinha virtual. */
  advanced: number;
}

export interface MenuUpdatedEvent {
  itemId: string;
  available: boolean;
}

export interface TablesChangedEvent {
  /** Mesas que mudaram (vazio = várias, pela demonstração). */
  tables: number[];
}

export interface RealtimeEventPayloads {
  'order.created': OrderCreatedEvent;
  'order.updated': OrderUpdatedEvent;
  'orders.changed': OrdersChangedEvent;
  'menu.updated': MenuUpdatedEvent;
  'tables.changed': TablesChangedEvent;
}

/**
 * Pedidos que apareceram na fila desde a última atualização (para avisar a cozinha).
 * `knownIds` null = primeira carga da tela: nada é "novo" ainda.
 * Só conta pedidos com status "novo": um pedido antigo que reaparece (ex.: mudou o filtro) não é novidade.
 */
export function findNewOrders<T extends { id: string; status: OrderStatus }>(knownIds: ReadonlySet<string> | null, orders: readonly T[]): T[] {
  if (!knownIds) return [];
  return orders.filter((o) => o.status === 'novo' && !knownIds.has(o.id));
}
