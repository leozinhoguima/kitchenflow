import type { RealtimeEventName } from '@kitchenflow/shared';
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { getRealtimeStatus, subscribeRealtimeEvent, subscribeRealtimeStatus, type RealtimeStatus } from '@/lib/realtime';
import { usePolling } from './use-polling';

/** Situação da conexão em tempo real (atualiza a tela quando muda). */
export function useRealtimeStatus(): RealtimeStatus {
  return useSyncExternalStore(subscribeRealtimeStatus, getRealtimeStatus, getRealtimeStatus);
}

/** Vários avisos em sequência (ex.: a demo avançou 5 pedidos) viram uma consulta só. */
const DEBOUNCE_MS = 250;

interface Options {
  /** Avisos que fazem a tela buscar os dados de novo. */
  events: RealtimeEventName[];
  /** Intervalo da consulta sem tempo real (polling como reserva). */
  pollMs: number;
  /** Intervalo com tempo real conectado: só uma rede de segurança. */
  livePollMs: number;
  /** Mudou (ex.: filtro de estação)? Busca de novo na hora. */
  key?: string;
}

/**
 * Dados da API que se mantêm atualizados:
 * - com tempo real conectado, cada aviso dispara uma nova consulta (e o polling fica bem espaçado);
 * - sem conexão, ou enquanto reconecta, volta a consultar no intervalo normal;
 * - ao (re)conectar, a troca de intervalo já faz uma consulta imediata, recuperando o que se perdeu na queda.
 *
 * Os avisos não trazem os dados, só disparam a consulta: o que aparece na tela é sempre o estado da API.
 * Respostas antigas que chegam depois de uma mais nova são descartadas pelo usePolling.
 */
export function useLiveData<T>(fetcher: () => Promise<T>, { events, pollMs, livePollMs, key = '' }: Options) {
  const status = useRealtimeStatus();
  const polling = usePolling(fetcher, status === 'live' ? livePollMs : pollMs, key);

  const refreshRef = useRef(polling.refresh);
  useEffect(() => {
    refreshRef.current = polling.refresh;
  }, [polling.refresh]);

  const eventsKey = events.join(',');
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const schedule = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void refreshRef.current(), DEBOUNCE_MS);
    };
    const unsubscribe = eventsKey.split(',').map((e) => subscribeRealtimeEvent(e as RealtimeEventName, schedule));
    return () => {
      if (timer) clearTimeout(timer);
      unsubscribe.forEach((u) => u());
    };
  }, [eventsKey]);

  return { ...polling, realtime: status };
}
