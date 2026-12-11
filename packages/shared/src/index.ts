/** Tipos e constantes compartilhados entre a API e a web. */

export const TIMEZONE = 'America/Sao_Paulo';

export const ORDER_STATUSES = ['novo', 'preparando', 'pronto', 'entregue'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  novo: 'Novo',
  preparando: 'Preparando',
  pronto: 'Pronto',
  entregue: 'Entregue',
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
 * ou até ficar pronto (depois de pronto o cronômetro para).
 */
export function elapsedSecondsFor(
  order: { createdAt: string | Date; readyAt: string | Date | null },
  now: Date,
): number {
  const start = new Date(order.createdAt).getTime();
  const end = order.readyAt ? new Date(order.readyAt).getTime() : now.getTime();
  return Math.max(0, Math.floor((end - start) / 1000));
}

/** Próximo status permitido a partir de cada status (o fluxo só anda para frente). */
export const NEXT_STATUS: Record<OrderStatus, OrderStatus | null> = {
  novo: 'preparando',
  preparando: 'pronto',
  pronto: 'entregue',
  entregue: null,
};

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
  /** Calculado no servidor no momento da resposta. */
  elapsedSeconds: number;
  timing: Timing;
  stations: Station[];
  items: OrderItemDto[];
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
  totals: { orders: number; finished: number; late: number; onTimeRate: number; active: number };
  /** Média, em minutos, da entrada do pedido até ficar pronto. */
  avgTotalMinutes: number | null;
  /** Média, em minutos, do início do preparo até ficar pronto. */
  avgCookMinutes: number | null;
  delaysByStation: { station: Station; finished: number; late: number; lateRate: number }[];
  topItems: { menuItemId: string; name: string; station: Station; quantity: number }[];
  ordersPerHour: { hour: string; orders: number }[];
}
