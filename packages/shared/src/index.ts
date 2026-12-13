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

export interface RealtimeEventPayloads {
  'order.created': OrderCreatedEvent;
  'order.updated': OrderUpdatedEvent;
  'orders.changed': OrdersChangedEvent;
  'menu.updated': MenuUpdatedEvent;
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
