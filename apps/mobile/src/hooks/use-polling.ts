import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

interface PollingState<T> {
  data: T | null;
  /** Mensagem do último erro (os dados anteriores continuam na tela). */
  error: string | null;
  /** Só é true na primeira carga, quando ainda não há nada para mostrar. */
  loading: boolean;
  refresh: () => Promise<void>;
}

/**
 * Busca dados e repete a cada `intervalMs` enquanto a tela está aberta e o app em primeiro plano.
 * Em background ou em outra aba, para de consultar (economiza bateria e chamadas).
 * Quando `key` muda (ex.: filtro de estação), refaz a busca na hora.
 */
export function usePolling<T>(fetcher: () => Promise<T>, intervalMs: number, key = ''): PollingState<T> {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const fetcherRef = useRef(fetcher);
  useEffect(() => {
    fetcherRef.current = fetcher;
  }, [fetcher]);
  const requestId = useRef(0);
  const keyRef = useRef(key);

  const refresh = useCallback(async () => {
    const id = ++requestId.current;
    try {
      const result = await fetcherRef.current();
      if (id !== requestId.current) return; // resposta antiga (o filtro mudou no meio do caminho)
      setData(result);
      setError(null);
    } catch (e) {
      if (id !== requestId.current) return;
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, []);

  // Mudou o filtro: mostra a carga de novo e busca imediatamente.
  useEffect(() => {
    if (keyRef.current !== key) {
      keyRef.current = key;
      setLoading(true);
      setData(null);
      void refresh();
    }
  }, [key, refresh]);

  useFocusEffect(
    useCallback(() => {
      let timer: ReturnType<typeof setInterval> | null = null;
      const start = () => {
        if (timer) return;
        void refresh();
        timer = setInterval(() => void refresh(), intervalMs);
      };
      const stop = () => {
        if (timer) clearInterval(timer);
        timer = null;
      };
      if (AppState.currentState === 'active') start();
      const sub = AppState.addEventListener('change', (state) => (state === 'active' ? start() : stop()));
      return () => {
        stop();
        sub.remove();
      };
    }, [intervalMs, refresh]),
  );

  return { data, error, loading, refresh };
}
