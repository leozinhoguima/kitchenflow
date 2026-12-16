import type {
  AccountDto,
  AccountsResponse,
  MenuItemDto,
  OrderDto,
  OrderHistoryResponse,
  OrdersResponse,
  OrderStatus,
  PayAccountBody,
  ReportsResponse,
  Station,
  TableAccountResponse,
  TablesResponse,
} from '@kitchenflow/shared';
import { syncServerClock } from './server-clock';

export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? 'https://kitchenflow-api.vercel.app').replace(/\/$/, '');

/** Erro com a mensagem amigável que a API devolve (já em português). */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}/api${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    });
  } catch {
    throw new ApiError('Sem conexão com o servidor. Verifique a internet.', 0);
  }
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const msg = Array.isArray(body?.message) ? body.message.join('\n') : body?.message;
    throw new ApiError(msg ?? `Erro ${res.status}`, res.status);
  }
  if (body && typeof body.serverNow === 'string') syncServerClock(body.serverNow);
  return body as T;
}

export const api = {
  orders: (params: { status?: OrderStatus[]; station?: Station | null } = {}) => {
    const q = new URLSearchParams();
    if (params.status?.length) q.set('status', params.status.join(','));
    if (params.station) q.set('station', params.station);
    const qs = q.toString();
    return request<OrdersResponse>(`/orders${qs ? `?${qs}` : ''}`);
  },
  orderHistory: (id: string) => request<OrderHistoryResponse>(`/orders/${id}/history`),
  menu: () => request<MenuItemDto[]>('/menu'),
  setAvailability: (id: string, available: boolean) =>
    request<MenuItemDto>(`/menu/${id}/availability`, { method: 'PATCH', body: JSON.stringify({ available }) }),
  reports: () => request<ReportsResponse>('/reports'),
  createOrder: (body: {
    tableNumber: number;
    notes?: string;
    items: { menuItemId: string; quantity: number; notes?: string }[];
  }) => request<OrderDto>('/orders', { method: 'POST', body: JSON.stringify(body) }),
  cancelOrder: (id: string, reason: string) =>
    request<OrderDto>(`/orders/${id}/cancel`, { method: 'POST', body: JSON.stringify({ reason }) }),
  updateStatus: (id: string, status: OrderStatus) =>
    request<OrderDto>(`/orders/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  tables: () => request<TablesResponse>('/tables'),
  tableAccount: (tableNumber: number) => request<TableAccountResponse>(`/tables/${tableNumber}/account`),
  accounts: () => request<AccountsResponse>('/accounts'),
  account: (id: string) => request<AccountDto>(`/accounts/${id}`),
  requestBill: (id: string) => request<AccountDto>(`/accounts/${id}/request-bill`, { method: 'POST' }),
  reopenAccount: (id: string) => request<AccountDto>(`/accounts/${id}/reopen`, { method: 'POST' }),
  payAccount: (id: string, body: PayAccountBody) =>
    request<AccountDto>(`/accounts/${id}/pay`, { method: 'POST', body: JSON.stringify(body) }),
};
