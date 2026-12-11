import type { OrdersResponse, ReportsResponse } from '@kitchenflow/shared';

export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? 'https://kitchenflow-api.vercel.app').replace(/\/$/, '');

let clockOffsetMs = 0;
/** Horário do servidor (corrige relógio errado do computador/TV). */
export const serverNow = () => new Date(Date.now() + clockOffsetMs);

async function get<T>(path: string): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}/api${path}`, { cache: 'no-store' });
  } catch {
    throw new Error('Sem conexão com o servidor.');
  }
  if (!res.ok) throw new Error(`Erro ${res.status} ao buscar dados.`);
  const body = await res.json();
  if (typeof body?.serverNow === 'string') clockOffsetMs = Date.parse(body.serverNow) - Date.now();
  return body as T;
}

export const api = {
  ready: () => get<OrdersResponse>('/orders?status=pronto'),
  active: () => get<OrdersResponse>('/orders'),
  reports: () => get<ReportsResponse>('/reports'),
};
