import { SOCKET_PATH, type RealtimeEventName, type RealtimeEventPayloads } from '@kitchenflow/shared';
import { AppState } from 'react-native';
import { io, type Socket } from 'socket.io-client';
import { API_URL } from './api';

/**
 * Situação da conexão em tempo real:
 * - connecting: tentando pela primeira vez;
 * - live: conectado, as telas atualizam assim que algo muda;
 * - reconnecting: estava conectado e caiu; as telas voltam a consultar a API com frequência enquanto isso;
 * - unavailable: o servidor não oferece tempo real (ex.: API na Vercel); o app só consulta a API, sem aviso na tela.
 */
export type RealtimeStatus = 'connecting' | 'live' | 'reconnecting' | 'unavailable';

type Handler = (payload: unknown) => void;

let socket: Socket | null = null;
let status: RealtimeStatus = 'connecting';
let everConnected = false;
const statusListeners = new Set<() => void>();
const eventHandlers = new Map<string, Set<Handler>>();

function setStatus(next: RealtimeStatus) {
  if (next === status) return;
  status = next;
  statusListeners.forEach((l) => l());
}

/** Cria a conexão na primeira vez que alguma tela precisa dela (uma só para o app inteiro). */
function ensureSocket(): Socket {
  if (socket) return socket;
  const s = io(API_URL, {
    path: SOCKET_PATH,
    transports: ['websocket'],
    // Tenta para sempre, espaçando as tentativas até 30 s (o polling cobre o intervalo).
    reconnection: true,
    reconnectionDelay: 1_000,
    reconnectionDelayMax: 30_000,
    timeout: 5_000,
  });
  s.on('connect', () => {
    everConnected = true;
    setStatus('live');
  });
  s.on('disconnect', () => setStatus(everConnected ? 'reconnecting' : 'unavailable'));
  s.on('connect_error', () => setStatus(everConnected ? 'reconnecting' : 'unavailable'));
  s.onAny((event: string, payload: unknown) => eventHandlers.get(event)?.forEach((h) => h(payload)));

  // Em segundo plano o sistema derruba a conexão de qualquer jeito: fecha e reabre ao voltar.
  AppState.addEventListener('change', (state) => {
    if (state === 'active') {
      if (!s.connected) {
        if (everConnected) setStatus('reconnecting');
        s.connect();
      }
    } else {
      s.disconnect();
    }
  });

  socket = s;
  return s;
}

export function getRealtimeStatus(): RealtimeStatus {
  return status;
}

export function subscribeRealtimeStatus(listener: () => void): () => void {
  ensureSocket();
  statusListeners.add(listener);
  return () => statusListeners.delete(listener);
}

export function subscribeRealtimeEvent<E extends RealtimeEventName>(
  event: E,
  handler: (payload: RealtimeEventPayloads[E]) => void,
): () => void {
  ensureSocket();
  let set = eventHandlers.get(event);
  if (!set) eventHandlers.set(event, (set = new Set()));
  set.add(handler as Handler);
  return () => set.delete(handler as Handler);
}
